import { readTabs, describeError } from "./chrome";
import { readSpaces } from "./ego-spaces";
import { discoverProfiles } from "./profiles";
import { browserDefinition, browserIds } from "./registry";
import { readBookmarks } from "./bookmarks";
import { readHistory } from "./history";
import { SearchIndex } from "../search/engine";
import type { StartupPreviewCache } from "./preview-cache";
import {
  browserEntryId,
  isScope,
  normalizeBrowserOptions,
  defaultBrowserOptions,
  type BrowserOptions,
  type DataSnapshot,
  type ResultRef,
  type SearchPage,
  type SearchRequest,
} from "./service-types";
import type {
  BrowserEntry,
  BrowserId,
  Profile,
  SearchResult,
  Source,
} from "../types";

const readers = {
  readTabs,
  readSpaces,
  discoverProfiles,
  readBookmarks,
  readHistory,
};
type Readers = Omit<typeof readers, "readSpaces"> & {
  readSpaces?: typeof readSpaces;
};
const files = ["bookmark", "history"] as const;
type FileSource = (typeof files)[number];
type TabSource = "tab" | "space";
const emptyStates = (): DataSnapshot["states"] => ({
  tab: { loading: false, warnings: [], count: 0 },
  bookmark: { loading: false, warnings: [], count: 0 },
  history: { loading: false, warnings: [], count: 0 },
});

interface Slot {
  entries: BrowserEntry[];
  loading: boolean;
  warnings: string[];
  cached?: boolean;
}
type Browser = Record<Source | "space", Slot> & {
  id: BrowserId;
  profiles: Profile[];
  tabProfileIds?: Set<string>;
};
const emptySlot = (): Slot => ({ entries: [], loading: false, warnings: [] });
const browserState = (id: BrowserId): Browser => ({
  id,
  profiles: [],
  tab: emptySlot(),
  space: emptySlot(),
  bookmark: emptySlot(),
  history: emptySlot(),
});

function scopedEntry(
  entry: BrowserEntry,
  browserId: BrowserId,
  profile?: Profile,
): BrowserEntry {
  return {
    ...entry,
    browserId,
    id: browserEntryId(browserId, entry.id),
    ...(profile && { profile }),
  };
}

function scopedTabs(
  browser: Browser,
  tabs: BrowserEntry[],
  includeIncognito: boolean,
) {
  const { id, profiles, tabProfileIds } = browser;
  const sole =
    id === "chrome" && profiles.length === 1
      ? { ...profiles[0], browserId: id }
      : undefined;
  const entries: BrowserEntry[] = [];
  for (const tab of tabs) {
    if (tab.incognito && !includeIncognito) continue;
    const profile = tab.profile
      ? { ...tab.profile, browserId: id }
      : tab.incognito
        ? undefined
        : sole;
    // 只有普通窗口的已确认归属才参与过滤。ego lite 的 Profile 选择只作用于文件。
    if (
      !tab.incognito &&
      profile &&
      tabProfileIds &&
      !tabProfileIds.has(profile.id)
    )
      continue;
    entries.push(scopedEntry(tab, id, profile));
  }
  return entries;
}

function recent(entries: BrowserEntry[], limit: number) {
  entries.sort((a, b) => (b.visitedAt ?? 0) - (a.visitedAt ?? 0));
  if (entries.length > limit) entries.length = limit;
  return entries;
}

/** 单一索引保留来源身份；generation 隔离加载，version 和查询序号隔离动作。 */
export class BrowserService {
  private options = defaultBrowserOptions;
  private browsers: Browser[] = [];
  private profileId = "";
  private entries: Record<Source, BrowserEntry[]> = {
    tab: [],
    bookmark: [],
    history: [],
  };
  private states = emptyStates();
  private index = new SearchIndex([]);
  private version = 0;
  private generation = 0;
  private latestRequest = 0;
  private dataEpoch = 0;
  private searchToken = 0;
  private cache?: { key: string; results: SearchResult[]; requestId: number };
  private pending = new Set<Source>();
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private publish: (state: DataSnapshot) => void,
    private io: Readers = readers,
    private previews?: StartupPreviewCache,
  ) {}

  snapshot(): DataSnapshot {
    const tabWarnings: DataSnapshot["tabWarnings"] = {};
    for (const browser of this.browsers) {
      const warnings = [...browser.tab.warnings, ...browser.space.warnings];
      if (warnings.length) tabWarnings[browser.id] = warnings;
    }
    return {
      version: this.version,
      dataEpoch: this.dataEpoch,
      profiles: this.browsers.flatMap(({ id: browserId, profiles }) =>
        profiles.map(({ id, name }) => ({ id, name, browserId })),
      ),
      profileId: this.profileId,
      tabWarnings,
      states: structuredClone(this.states),
    };
  }

  private changed() {
    this.version++;
    this.searchToken++;
    this.cache = undefined;
    this.publish(this.snapshot());
  }

  // 首条结果立即发布。Ego lite 模式下合并随后密集到达的来源，结束时立即冲刷。
  private updated(source: Source) {
    this.pending.add(source);
    if (
      !this.options.browsers?.egolite ||
      !Object.values(this.entries).some((rows) => rows.length)
    ) {
      this.flush();
    } else {
      this.timer ??= setTimeout(() => this.flush(), 60);
    }
  }

  private flush() {
    if (!this.pending.size) return;
    let indexChanged = false;
    for (const source of this.pending) {
      const slots = this.browsers.flatMap((browser) =>
        source === "tab" && browser.id === "egolite"
          ? [browser.tab, browser.space]
          : [browser[source]],
      );
      const groups = slots
        .map((slot) => slot.entries)
        .filter((rows) => rows.length);
      const entries = groups.length > 1 ? groups.flat() : (groups[0] ?? []);
      if (source === "history" && groups.length > 1)
        recent(entries, this.options.historyLimit);
      this.states[source] = {
        loading: slots.some((slot) => slot.loading),
        cached: slots.some((slot) => slot.cached),
        warnings: slots.flatMap((slot) => slot.warnings),
        count: entries.length,
      };
      // 空间列表仅返回告警时，保留正在输入的查询及当前可操作的结果。
      const previous = this.entries[source];
      if (
        this.options.browsers?.egolite &&
        entries.length === previous.length &&
        entries.every((row, i) => previous[i] === row)
      )
        continue;
      this.entries[source] = entries;
      this.index.replaceSource(source, entries);
      indexChanged = true;
    }
    this.discardPending();
    if (indexChanged) this.changed();
    else this.publish(this.snapshot());
  }

  private discardPending() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.pending.clear();
  }

  async configure(options: BrowserOptions, profileId?: string) {
    const normalized = normalizeBrowserOptions(options);
    const previous = this.options;
    const profileChanged =
      !normalized.browsers &&
      profileId !== undefined &&
      profileId !== this.profileId;
    const changed =
      JSON.stringify(previous) !== JSON.stringify(normalized) || profileChanged;
    const selectionChanged =
      JSON.stringify(previous.browsers) !== JSON.stringify(normalized.browsers);
    const dataChanged =
      !this.browsers.length ||
      Object.values(this.states).some((state) => state.loading) ||
      profileChanged ||
      selectionChanged ||
      previous.scope !== normalized.scope ||
      previous.historyLimit !== normalized.historyLimit ||
      previous.historyDays !== normalized.historyDays ||
      previous.includeIncognito !== normalized.includeIncognito ||
      previous.startupPreview !== normalized.startupPreview;
    this.options = normalized;
    if (selectionChanged) this.profileId = "";
    if (profileId !== undefined && !normalized.browsers)
      this.profileId = profileId;
    if (dataChanged) {
      this.discardPending();
      const ids = normalized.browsers
        ? browserIds.filter((id) => normalized.browsers?.[id] !== undefined)
        : ["chrome" as const];
      this.browsers = ids.map(browserState);
      this.entries = { tab: [], bookmark: [], history: [] };
      this.states = emptyStates();
      if (!normalized.startupPreview) this.previews?.clear();
    }
    if (changed || dataChanged) {
      this.dataEpoch++;
      this.index = new SearchIndex(
        [
          ...this.entries.tab,
          ...this.entries.history,
          ...this.entries.bookmark,
        ],
        this.options.searchStrategy,
        this.options,
      );
      this.changed();
    }
    if (dataChanged) await this.load(true);
  }

  refresh() {
    this.dataEpoch++;
    return this.load();
  }

  /** 仅重试失败的浏览器和标签来源。显式传入 browserId 时按指定浏览器刷新。 */
  async recheckTabs(browserId?: BrowserId) {
    if (this.options.scope !== "all" && this.options.scope !== "tab") return;
    const generation = this.generation;
    const targets = this.browsers.filter(
      (browser) => !browserId || browser.id === browserId,
    );
    const failed = targets.some(
      (browser) => browser.tab.warnings.length || browser.space.warnings.length,
    );
    const reads = [];
    for (const browser of targets) {
      for (const source of ["tab", "space"] as const) {
        if (
          source === "space" &&
          (browser.id !== "egolite" || !this.io.readSpaces)
        )
          continue;
        if (failed && !browser[source].warnings.length) continue;
        reads.push(this.loadTabSource(browser, source));
      }
    }
    if (!reads.length) return;
    this.states.tab.loading = true;
    this.publish(this.snapshot());
    await Promise.all(reads);
    if (generation === this.generation) this.flush();
  }

  clearPreviewCache() {
    this.dataEpoch++;
    const cleared = this.previews?.clear() ?? true;
    for (const browser of this.browsers) {
      for (const source of files) {
        const slot = browser[source];
        if (!slot.cached) continue;
        slot.entries = [];
        slot.cached = false;
        this.pending.add(source);
      }
    }
    if (this.pending.size) this.flush();
    else this.publish(this.snapshot());
    return cleared;
  }

  pause() {
    this.generation++;
    this.searchToken++;
    this.cache = undefined;
    this.discardPending();
  }

  cancel(requestId: number) {
    if (!Number.isSafeInteger(requestId) || requestId < this.latestRequest)
      return;
    this.latestRequest = requestId;
    this.searchToken++;
    this.cache = undefined;
  }

  private warnings(id: BrowserId, messages: string[]) {
    if (!this.options.browsers) return messages;
    return messages.map(
      (message) => `${browserDefinition(id).name}: ${message}`,
    );
  }

  private async load(preview = false) {
    const generation = ++this.generation;
    const { scope } = this.options;
    this.discardPending();
    const wanted = files.filter(
      (source) => scope === "all" || scope === source,
    );
    const tabs = scope === "all" || scope === "tab";
    for (const browser of this.browsers) {
      for (const source of wanted) {
        browser[source].loading = true;
        browser[source].warnings = [];
        this.states[source].loading = true;
        this.states[source].warnings = [];
      }
      if (tabs) {
        browser.tab = { ...browser.tab, loading: true, warnings: [] };
        this.states.tab.loading = true;
        this.states.tab.warnings = [];
        if (browser.id === "egolite" && this.io.readSpaces)
          browser.space = { ...browser.space, loading: true, warnings: [] };
      }
    }
    this.publish(this.snapshot());
    await Promise.all(
      this.browsers.map(async (browser) => {
        const spaces = browser.space.loading
          ? this.loadTabSource(browser, "space")
          : undefined;
        const dataEpoch = this.dataEpoch;
        const discovered =
          wanted.length || this.options.browsers
            ? this.discover(browser, wanted)
            : undefined;
        const liveTabs = tabs
          ? this.loadTabSource(browser, "tab", discovered)
          : undefined;
        const selected = await discovered;
        if (generation !== this.generation) return;
        const fileReads = selected
          ? wanted.map((source) =>
              this.loadFileSource(
                browser,
                source,
                selected,
                preview,
                dataEpoch,
                wanted.length,
              ),
            )
          : [];
        await Promise.all([spaces, liveTabs, ...fileReads]);
      }),
    );
    if (generation === this.generation) this.flush();
  }

  private async discover(browser: Browser, wanted: FileSource[]) {
    const generation = this.generation;
    const { id } = browser;
    try {
      const { profiles, defaultId } = await this.io.discoverProfiles(
        browserDefinition(id).root,
      );
      if (generation !== this.generation) return;
      const choice = this.options.browsers?.[id];
      browser.profiles = choice
        ? profiles.map((profile) => ({ ...profile, browserId: id }))
        : profiles;
      const legacy =
        this.profileId === "all" ||
        profiles.some((p) => p.id === this.profileId)
          ? this.profileId
          : defaultId;
      const selection = choice === "recent" ? defaultId : (choice ?? legacy);
      if (id === "chrome" || !this.options.browsers?.chrome) {
        this.profileId = Array.isArray(selection)
          ? selection.length === 1
            ? selection[0]
            : "all"
          : selection;
      }
      const selected = profiles
        .filter(
          (p) =>
            selection === "all" ||
            (Array.isArray(selection)
              ? selection.includes(p.id)
              : selection === p.id),
        )
        .map((profile) => ({ ...profile, browserId: id }));
      browser.tabProfileIds =
        id === "chrome" && choice && choice !== "all" && profiles.length
          ? new Set(selected.map((profile) => profile.id))
          : undefined;
      return selected;
    } catch (error) {
      if (generation !== this.generation) return;
      browser.profiles = [];
      browser.tabProfileIds = undefined;
      for (const source of wanted) {
        browser[source] = {
          ...emptySlot(),
          warnings: this.warnings(id, [describeError(error, id)]),
        };
        this.updated(source);
      }
    }
  }

  private async loadTabSource(
    browser: Browser,
    source: TabSource,
    discovery?: Promise<Profile[] | undefined>,
  ) {
    const generation = this.generation;
    const { id } = browser;
    // 重试不推进全局 generation。以槽位身份阻止同一浏览器旧请求覆盖重试结果。
    const slot: Slot = { ...browser[source], loading: true, warnings: [] };
    browser[source] = slot;
    const live = () =>
      generation === this.generation && browser[source] === slot;
    try {
      if (source === "space") {
        const { entries, warnings } = await this.io.readSpaces!();
        if (!live()) return;
        slot.entries = entries.map((entry) => scopedEntry(entry, id));
        slot.warnings = this.warnings(id, warnings);
      } else {
        if (discovery) await discovery;
        if (!live()) return;
        const known = browser.profiles;
        const result = await this.io.readTabs(
          this.options.includeIncognito,
          discovery || known.length ? known : undefined,
          id,
        );
        if (!live()) return;
        slot.entries = scopedTabs(
          browser,
          result.tabs,
          this.options.includeIncognito,
        );
        slot.warnings = this.warnings(
          id,
          result.running
            ? (result.warnings ?? [])
            : [
                this.options.browsers
                  ? "The browser is not running. Start it and reopen the command to load tabs."
                  : "Chrome is not running. Start it and reopen the command to load tabs.",
              ],
        );
      }
    } catch (error) {
      if (!live()) return;
      slot.entries = [];
      slot.warnings = this.warnings(id, [describeError(error, id)]);
    }
    slot.loading = false;
    this.updated("tab");
  }

  private async loadFileSource(
    browser: Browser,
    source: FileSource,
    selected: Profile[],
    preview: boolean,
    epoch: number,
    sourceCount: number,
  ) {
    const { id } = browser;
    const generation = this.generation;
    const options = this.options;
    const slot = browser[source];
    const cacheEnabled = () =>
      options.startupPreview && epoch === this.dataEpoch;
    if (preview && cacheEnabled() && this.previews && !slot.entries.length) {
      let rows = selected.flatMap(
        (profile) =>
          this.previews!.read(
            source,
            profile,
            source === "history" ? options.historyLimit : 100,
          ) ?? [],
      );
      if (source === "history") {
        const days = options.historyDays ?? 14;
        if (days > 0) {
          const since = Date.now() - days * 86_400_000;
          rows = rows.filter((entry) => (entry.visitedAt ?? 0) >= since);
        }
        recent(rows, options.historyLimit);
      }
      if (rows.length) {
        slot.entries = rows;
        slot.cached = true;
        this.updated(source);
      }
    }
    const warnings: string[] = [];
    const choice = options.browsers?.[id];
    if (!selected.length)
      warnings.push(
        options.browsers
          ? "No matching profile was found. Check Browsers and Profiles."
          : "No Chrome profile was found. Start Google Chrome and reopen the command.",
      );
    else if (Array.isArray(choice) && choice.length > selected.length)
      warnings.push(
        "Some selected profiles are unavailable. Check Browsers and Profiles.",
      );
    const entries: BrowserEntry[] = [];
    const budget = Math.floor(
      (512 * 1024) /
        this.browsers.length /
        sourceCount /
        Math.max(1, selected.length),
    );
    for (const profile of selected) {
      if (generation !== this.generation) return;
      try {
        const result =
          source === "bookmark"
            ? await this.io.readBookmarks(profile)
            : {
                entries: await this.io.readHistory(
                  profile,
                  options.historyLimit,
                  options.historyDays,
                ),
                warnings: [],
              };
        if (generation !== this.generation) return;
        const rows = result.entries.map((entry) =>
          scopedEntry(entry, id, profile),
        );
        for (const row of rows) entries.push(row);
        if (source === "history") recent(entries, options.historyLimit);
        if (
          options.browsers &&
          !slot.entries.length &&
          entries.length &&
          profile !== selected.at(-1)
        ) {
          // 多 Profile 顺序读取，首批可用数据无需等待最后一个数据库。
          slot.entries = entries.slice();
          this.updated(source);
        }
        warnings.push(
          ...result.warnings.map((message) => `${profile.name}: ${message}`),
        );
        if (cacheEnabled()) {
          if (result.warnings.length) this.previews?.remove(source, profile);
          else this.previews?.write(source, profile, rows, budget);
        }
      } catch (error) {
        if (generation !== this.generation) return;
        if (cacheEnabled()) this.previews?.remove(source, profile);
        warnings.push(`${profile.name}: ${describeError(error, id)}`);
      }
    }
    browser[source] = {
      entries,
      loading: false,
      cached: false,
      warnings: this.warnings(id, warnings),
    };
    this.updated(source);
  }

  async search(request: SearchRequest): Promise<SearchPage> {
    if (
      !request ||
      !Number.isSafeInteger(request.requestId) ||
      request.requestId < this.latestRequest ||
      request.version !== this.version ||
      (request.scope !== "space" && !isScope(request.scope)) ||
      typeof request.query !== "string" ||
      !Number.isSafeInteger(request.offset) ||
      request.offset < 0
    )
      throw new Error("STALE_RESULT");
    this.latestRequest = request.requestId;
    const token = ++this.searchToken;
    const scope =
      this.options.scope === "all" ? request.scope : this.options.scope;
    // 仅单 Chrome 保留首次空搜索的标签优先行为。
    const searchScope =
      !this.options.browsers?.egolite &&
      scope === "all" &&
      !request.query.trim() &&
      this.states.tab.loading &&
      this.entries.tab.length === 0
        ? "tab"
        : scope;
    const key = JSON.stringify([
      this.version,
      this.options.searchStrategy,
      searchScope,
      request.query,
    ]);
    const results =
      this.cache?.key === key
        ? this.cache.results
        : await this.index.search(
            request.query,
            searchScope,
            () => token !== this.searchToken,
          );
    if (token !== this.searchToken || request.version !== this.version)
      throw new Error("STALE_RESULT");
    this.cache = { key, results, requestId: request.requestId };
    return {
      requestId: request.requestId,
      version: this.version,
      total: results.length,
      offset: request.offset,
      results: results.slice(request.offset, request.offset + 50),
    };
  }

  entry(ref: ResultRef): BrowserEntry {
    if (
      !ref ||
      ref.version !== this.version ||
      ref.requestId !== this.latestRequest ||
      ref.requestId !== this.cache?.requestId
    )
      throw new Error("Results changed. Select a result again.");
    const entry = this.cache.results.find(
      (result) => result.entry.id === ref.id,
    )?.entry;
    if (!entry) throw new Error("Results changed. Select a result again.");
    return entry;
  }
}
