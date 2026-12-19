import {
  Action,
  ActionPanel,
  BrowserExtension,
  Color,
  Icon,
  List,
  LocalStorage,
  Toast,
  environment,
  getPreferenceValues,
  showToast,
} from "@raycast/api";
import { useEffect, useMemo, useState } from "react";
import { captureChromeContext } from "../browser/chrome";
import {
  browserDefinition,
  browserIds,
  browserSettingsKey,
} from "../browser/registry";
import { readBrowserSelection } from "../browser/selection";
import { BrowserSettings } from "./browser-settings";
import { BrowserActions } from "./browser-actions";
import { useShortcuts } from "../hooks/use-shortcuts";
import type { CapturedContext } from "../actions";
import { parseHistoryDays, parseHistoryLimit } from "../browser/history";
import { useBrowserSearch } from "../hooks/use-browser-search";
import { useFavicons } from "../hooks/use-favicons";
import { usePagePreview } from "../hooks/use-page-preview";
import { ResultDetail } from "./result-detail";
import { BrowserResultItem } from "./browser-result-item";
import { raycastShortcut } from "../shortcuts";
import { parseQuery, switchScope } from "../search/query";
import { createResultSections } from "../search/result-sections";
import {
  parseBookmarkDisplayCount,
  parseHistoryDisplayCount,
  parseTopSuggestionsCount,
} from "../search/config";
import {
  sourceNames,
  type BrowserId,
  type BrowserSelection,
  type SearchScope,
  type SearchResult,
  type Source,
} from "../types";

const scopeNames: Record<SearchScope, string> = {
  all: "All Sources",
  tab: "Open Tabs",
  space: "ego lite Spaces",
  bookmark: "Bookmarks",
  history: "History",
};

interface Session {
  browsers?: BrowserSelection;
  captures: Partial<Record<BrowserId, CapturedContext>>;
}

function startSession(
  browsers?: BrowserSelection,
  previous?: Session,
): Session {
  const captures: Session["captures"] = {};
  for (const id of browserIds) {
    if (browsers ? !browsers[id] : id !== "chrome") continue;
    captures[id] =
      previous?.captures[id] ??
      captureChromeContext(id).then(
        (context) => ({ context }),
        (error: unknown) => ({ error }),
      );
  }
  return { browsers, captures };
}

export default function SearchBrowser() {
  const [session, setSession] = useState<Session | null>();
  useEffect(() => {
    let live = true;
    void LocalStorage.getItem<string>(browserSettingsKey)
      .then((raw) => {
        if (live) setSession(startSession(readBrowserSelection(raw)));
      })
      .catch(() => {
        if (live) setSession(null);
      });
    return () => {
      live = false;
    };
  }, []);
  const save = async (selection: BrowserSelection) => {
    const raw = JSON.stringify(selection);
    const browsers = readBrowserSelection(raw);
    // 相同设置保留当前服务和结果引用，避免暂停后让现有操作失效。
    if (
      session &&
      JSON.stringify(session.browsers) === JSON.stringify(browsers)
    )
      return;
    await LocalStorage.setItem(browserSettingsKey, raw);
    setSession(startSession(browsers, session ?? undefined));
  };
  if (session === undefined) return <List isLoading={true} />;
  if (!session) return <BrowserSettings onSave={save} recovery />;
  return (
    <BrowserSearch
      key={JSON.stringify(session.browsers)}
      session={session}
      onSave={save}
    />
  );
}

function BrowserSearch({
  session,
  onSave,
}: {
  session: Session;
  onSave: (selection: BrowserSelection) => Promise<void>;
}) {
  const { browsers, captures } = session;
  const preferences = getPreferenceValues<Preferences>();
  const options = useMemo(
    () => ({
      browsers,
      scope: "all" as const,
      historyLimit: parseHistoryLimit(preferences.historyLimit),
      includeIncognito: preferences.includeIncognito ?? false,
      startupPreview: preferences.startupPreview ?? true,
      searchStrategy:
        preferences.searchStrategy === "full-url"
          ? ("full-url" as const)
          : ("chrome" as const),
      historyDays: parseHistoryDays(preferences.historyDays),
      historyDisplayCount: parseHistoryDisplayCount(
        preferences.historyDisplayCount,
      ),
      bookmarkDisplayCount: parseBookmarkDisplayCount(
        preferences.bookmarkDisplayCount,
      ),
      topSuggestionsCount: parseTopSuggestionsCount(
        preferences.topSuggestionsCount,
      ),
      enableConsecutiveSearch: preferences.enableConsecutiveSearch ?? false,
    }),
    [
      browsers,
      preferences.historyLimit,
      preferences.includeIncognito,
      preferences.startupPreview,
      preferences.searchStrategy,
      preferences.historyDays,
      preferences.historyDisplayCount,
      preferences.bookmarkDisplayCount,
      preferences.topSuggestionsCount,
      preferences.enableConsecutiveSearch,
    ],
  );
  const shortcuts = useShortcuts();
  const [input, setInput] = useState("");
  const [selectedScope, setSelectedScope] = useState<SearchScope>("all");
  const [selectedId, setSelectedId] = useState<string | null>();
  const [showDetail, setShowDetail] = useState(false);
  // 不注册不可用能力的动作和快捷键，避免进入只有安装提示的详情栏。
  const detailAvailable =
    Boolean(browsers?.egolite) || environment.canAccess(BrowserExtension);
  const detailVisible = detailAvailable && showDetail;
  const spaces = Boolean(browsers?.egolite);
  const query = parseQuery(input, selectedScope, spaces);
  const state = useBrowserSearch(options, query.text, query.scope);
  const { page, snapshot } = state;
  const activeEntry =
    page?.results.find(({ entry }) => entry.id === selectedId)?.entry ??
    page?.results[0]?.entry;
  const preview = usePagePreview(
    activeEntry,
    page?.version ?? -1,
    detailVisible,
    !browsers?.egolite,
  );
  const favicons = useFavicons(
    page?.results,
    page?.version ?? -1,
    !browsers?.egolite,
  );
  const cached = Object.entries(snapshot?.states ?? {}).some(
    ([source, state]) =>
      state.cached && (query.scope === "all" || query.scope === source),
  );
  const busy =
    state.searching ||
    Object.values(snapshot?.states ?? {}).some((source) => source.loading);
  const warnings = Object.entries(snapshot?.states ?? {}).flatMap(
    ([source, status]) =>
      status.warnings.map(
        (warning) => `${sourceNames[source as Source]}: ${warning}`,
      ),
  );
  if (state.error) warnings.push(state.error);
  if (shortcuts.error) warnings.push(shortcuts.error);
  const selectScope = (scope: SearchScope) => {
    const next = switchScope(input, scope, spaces);
    const nextQuery = parseQuery(next.input, next.scope, spaces);
    if (nextQuery.text !== query.text || nextQuery.scope !== query.scope) {
      state.cancel();
      setSelectedId(undefined);
    }
    setInput(next.input);
    setSelectedScope(next.scope);
  };

  const failed = browserIds.filter((id) => snapshot?.tabWarnings?.[id]?.length);
  const recheck = (browserId?: BrowserId) => async () => {
    const toast = await showToast({
      style: Toast.Style.Animated,
      title: "Checking Tab Access…",
    });
    try {
      await state.service.recheckTabs(browserId);
      const refreshed = state.service.snapshot();
      const warning = browserId
        ? refreshed.tabWarnings?.[browserId]?.[0]
        : refreshed.states.tab.warnings[0];
      toast.style = warning ? Toast.Style.Failure : Toast.Style.Success;
      toast.title = warning
        ? "Tab Access Still Unavailable"
        : "Tab Access Restored";
      toast.message = warning;
    } catch {
      toast.style = Toast.Style.Failure;
      toast.title = "Could Not Check Tab Access";
    }
  };
  const actions = (result?: SearchResult) => {
    const resolve = () => {
      if (!page || !result)
        throw new Error("Results changed. Select a result again.");
      return state.service.entry({
        id: result.entry.id,
        requestId: page.requestId,
        version: page.version,
      });
    };
    return (
      <BrowserActions
        entry={result?.entry}
        resolve={resolve}
        captured={captures[result?.entry.browserId ?? "chrome"]}
        shortcuts={shortcuts}
        scope={query.scope}
        selectScope={selectScope}
        recheckTabs={
          !busy && snapshot?.states.tab.warnings.length && !failed.length
            ? recheck()
            : undefined
        }
        previewActions={
          detailAvailable && (
            <>
              <Action
                title={detailVisible ? "Collapse Preview" : "Expand Preview"}
                icon={Icon.Sidebar}
                shortcut={raycastShortcut(shortcuts.bindings.toggleDetail)}
                onAction={() => setShowDetail((value) => !value)}
              />
              {detailVisible &&
                !browsers?.egolite &&
                result?.entry.source === "tab" && (
                  <Action
                    title="Refresh Preview"
                    icon={Icon.ArrowClockwise}
                    onAction={preview.refresh}
                  />
                )}
            </>
          )
        }
      >
        {spaces && (
          <Action
            title={`Search ${browserDefinition("egolite").name} Spaces`}
            icon={query.scope === "space" ? Icon.Checkmark : Icon.Layers}
            onAction={() => selectScope("space")}
          />
        )}
        {!busy &&
          failed.map((id) => (
            <Action
              key={id}
              title={`Recheck ${browserDefinition(id).name} Tab Access`}
              icon={Icon.ArrowClockwise}
              onAction={recheck(id)}
            />
          ))}
        <Action.Push
          title="Browsers and Profiles"
          icon={Icon.AppWindow}
          target={<BrowserSettings selection={browsers} onSave={onSave} />}
        />
        {!browsers && (
          <ActionPanel.Submenu title="Switch Chrome Profile" icon={Icon.Person}>
            <Action
              title="All Profiles"
              onAction={() => state.selectProfile("all")}
            />
            {snapshot?.profiles.map((profile) => (
              <Action
                key={profile.id}
                title={profile.name}
                icon={
                  profile.id === snapshot.profileId
                    ? Icon.Checkmark
                    : Icon.Person
                }
                onAction={() => state.selectProfile(profile.id)}
              />
            ))}
          </ActionPanel.Submenu>
        )}
        <Action
          title="Clear Startup Cache"
          icon={Icon.Trash}
          onAction={async () => {
            const cleared = state.service.clearPreviewCache();
            await showToast({
              style: cleared ? Toast.Style.Success : Toast.Style.Failure,
              title: cleared
                ? "Startup Cache Cleared"
                : "Could Not Clear Startup Cache",
            });
          }}
        />
      </BrowserActions>
    );
  };
  const activeId = activeEntry?.id;
  const sections = page
    ? createResultSections(
        page.results,
        query.text,
        options.topSuggestionsCount,
      )
    : [];
  const resultSummary = page
    ? `${page.total.toLocaleString("en-US")} ${page.total === 1 ? "result" : "results"}${cached ? " · Cached preview" : ""}`
    : "Searching…";
  return (
    <List
      isShowingDetail={detailVisible}
      filtering={false}
      throttle={true}
      isLoading={busy}
      searchText={input}
      onSearchTextChange={(text) => {
        if (text === input) return;
        const next = parseQuery(text, selectedScope, spaces);
        if (next.text !== query.text || next.scope !== query.scope)
          state.cancel();
        setSelectedId(undefined);
        setInput(text);
      }}
      onSelectionChange={setSelectedId}
      searchBarPlaceholder={
        browsers?.egolite
          ? "Search Spaces, tabs, bookmarks, and history…"
          : "Search tabs, bookmarks, and history with Pinyin…"
      }
      searchBarAccessory={
        <List.Dropdown
          tooltip="Search Sources"
          value={query.scope}
          onChange={(value) => selectScope(value as SearchScope)}
        >
          {Object.entries(scopeNames)
            .filter(([value]) => spaces || value !== "space")
            .map(([value, title]) => (
              <List.Dropdown.Item
                key={value}
                value={value}
                title={
                  value === "tab" && browsers?.egolite
                    ? "Tabs and Spaces"
                    : title
                }
              />
            ))}
        </List.Dropdown>
      }
      pagination={{
        pageSize: 50,
        hasMore: Boolean(page && page.results.length < page.total),
        onLoadMore: state.loadMore,
      }}
    >
      {sections.map((section, index) => (
        <List.Section
          key={section.key}
          title={section.title}
          subtitle={
            index === 0
              ? `${resultSummary}${cached ? " · Loading full data" : ""}`
              : undefined
          }
        >
          {section.results.map((result) => (
            <BrowserResultItem
              key={result.entry.id}
              entry={result.entry}
              favicon={favicons?.get(result.entry.id)}
              showDetail={detailVisible}
              detail={
                detailVisible && result.entry.id === activeId ? (
                  <ResultDetail
                    result={result}
                    preview={preview}
                    isLoading={preview.isLoading}
                  />
                ) : undefined
              }
              actions={actions(result)}
            />
          ))}
        </List.Section>
      ))}
      {warnings.length > 0 && (
        <List.Section title="Source Status">
          {warnings.map((warning, index) => (
            <List.Item
              key={`${index}:${warning}`}
              title={warning}
              icon={{ source: Icon.Warning, tintColor: Color.Orange }}
              actions={actions()}
            />
          ))}
        </List.Section>
      )}
      <List.EmptyView
        title={busy ? "Loading browser data…" : "No Matching Results"}
        description={
          query.scope === "space"
            ? "Try a Space name or a recent tab title. Space search needs ego-browser and a running ego lite."
            : "Try Pinyin or a URL. Press ⌘K to choose Browsers and Profiles."
        }
        icon={Icon.MagnifyingGlass}
        actions={actions()}
      />
    </List>
  );
}
