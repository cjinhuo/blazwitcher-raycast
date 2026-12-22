import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { before, test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { createElement, type ReactNode } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { DataSnapshot, SearchPage } from "../src/browser/service-types";
import type { BrowserEntry, BrowserId, Scope, SearchScope } from "../src/types";
import { effectiveShortcuts } from "../src/shortcuts";
import { previewImages, previewMatches } from "./fixtures/preview-images";

type HostProps = Record<string, unknown> & { children?: ReactNode };
const host = (name: string) => (props: HostProps) =>
  createElement(name, props, props.children);

// Raycast native views cannot run in Node. Keep component selection and actions real.
export const List = Object.assign(host("list"), {
  Section: host("section"),
  Item: Object.assign(
    (props: HostProps) =>
      createElement(
        "item",
        props,
        props.children,
        props.detail as ReactNode,
        props.actions as ReactNode,
      ),
    { Detail: host("detail") },
  ),
  Dropdown: Object.assign(host("dropdown"), { Item: host("dropdown-item") }),
  EmptyView: host("empty-view"),
});
export const Action = Object.assign(host("action"), { Push: host("push") });
export const ActionPanel = Object.assign(host("action-panel"), {
  Section: host("action-section"),
  Submenu: host("submenu"),
});
export const Icon = new Proxy<Record<string, string>>(
  {},
  {
    get: (_, name) => String(name),
  },
);
export const Color = Icon;
export const BrowserExtension = {};
export const LocalStorage = {
  getItem: async () => storedSelection,
  setItem: async (_key: string, value: string) => {
    storedSelection = value;
  },
};
let storedSelection: string | undefined;
export const environment = { canAccess: () => true };
export const Toast = { Style: { Success: "success", Failure: "failure" } };
let copied: { text: string; options?: { concealed?: boolean } } | undefined;
export const Clipboard = {
  copy: async (text: string, options?: { concealed?: boolean }) => {
    copied = { text, options };
  },
};
export const closeMainWindow = async () => {};
export const openExtensionPreferences = async () => {};
const recheckToast = {
  style: "",
  title: "",
  message: undefined as string | undefined,
};
export const showToast = async () => recheckToast;
let switched: BrowserEntry | undefined;
export const navigateTo = async (entry: BrowserEntry) => {
  switched = entry;
};
export const showEgoLite = async () => {};
export const describeError = () => "Failed";
export const openCapturedUrl = async () => {};
const captures: string[] = [];
export const captureChromeContext = async (browser: string) => {
  captures.push(browser);
  return null;
};
export const getPreferenceValues = (): Preferences => ({
  searchStrategy: "chrome",
  historyDays: "14",
  historyLimit: "1000",
  historyDisplayCount: "10",
  bookmarkDisplayCount: "10",
  topSuggestionsCount: "2",
  enableConsecutiveSearch: false,
  startupPreview: true,
  includeIncognito: false,
});
export const useShortcuts = () => ({
  ready: true,
  bindings: effectiveShortcuts({}),
});
export const useFavicons = () => undefined;
let page: SearchPage | undefined;
let snapshot: DataSnapshot | undefined;
let listedSpaces: BrowserEntry[] = [];
let refreshReads = 0;
let refresh: () => Promise<void> = async () => {
  refreshReads++;
};
let previewEntry: BrowserEntry | undefined;
export const usePagePreview = (entry: BrowserEntry | undefined) => {
  previewEntry = entry;
  return { isLoading: false, refresh: () => {}, markdown: entry?.title };
};
let lastRequest: {
  text: string;
  scope: SearchScope;
  browserId?: BrowserId;
  spaceId?: number;
};
let lastRecheck: unknown[] | undefined;
export function useBrowserSearch(
  _options: unknown,
  text: string,
  scope: SearchScope,
  browserId?: BrowserId,
  spaceId?: number,
) {
  lastRequest = {
    text,
    scope,
    browserId,
    ...(spaceId !== undefined && { spaceId }),
  };
  return {
    page,
    snapshot,
    searching: false,
    service: {
      recheckTabs: (...args: unknown[]) => {
        lastRecheck = args;
        return refresh();
      },
      refresh: () => refresh(),
      snapshot: () => snapshot,
      listSpaces: () => listedSpaces,
      entry: ({ id }: { id: string }) => {
        const entry = page?.results.find(
          (result) => result.entry.id === id,
        )?.entry;
        assert.ok(entry);
        return entry;
      },
    },
    cancel: () => {},
    resetSelection: () => {},
    loadMore: () => {},
    selectProfile: () => {},
  };
}

let SearchBrowser: typeof import("../src/components/search-browser").default;
before(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        specifier === "@raycast/api" ||
        (context.parentURL?.includes("/components/browser-actions") &&
          specifier === "../browser/chrome") ||
        (context.parentURL?.includes("/components/search-browser") &&
          [
            "../browser/chrome",
            "../hooks/use-shortcuts",
            "../hooks/use-browser-search",
            "../hooks/use-favicons",
            "../hooks/use-page-preview",
          ].includes(specifier))
      ) {
        return { url: pathToFileURL(__filename).href, shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });
  try {
    ({ default: SearchBrowser } =
      await import("../src/components/search-browser"));
  } finally {
    hooks.deregister();
  }
});

function results(
  ids: string[],
  source: Exclude<Scope, "all"> = "tab",
): SearchPage {
  return {
    requestId: 1,
    version: 1,
    offset: 0,
    total: ids.length,
    results: ids.map((id) => ({
      entry: { id, source, title: id, url: `https://example.com/${id}` },
      titleRanges: [],
      urlRanges: [],
      score: 0,
    })),
  };
}

async function mount(t: TestContext) {
  snapshot = undefined;
  page = results(["first", "second", "third"]);
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(createElement(SearchBrowser));
  });
  t.after(async () => act(async () => renderer.unmount()));
  return {
    list: () => renderer.root.findByType(List),
    action: (title: string) =>
      renderer.root
        .findAllByType(Action)
        .find((action) => action.props.title === title),
    update: async () =>
      act(async () => renderer.update(createElement(SearchBrowser))),
    renderer,
  };
}

test("selection callbacks update preview without being written back to List", async (t) => {
  const ui = await mount(t);
  assert.equal(previewEntry?.id, "first");
  for (const id of ["second", "third", "second"]) {
    await act(async () => ui.list().props.onSelectionChange(id));
    assert.equal(previewEntry?.id, id);
    assert.equal(ui.list().props.selectedItemId, undefined);
  }
  const second = ui.renderer.root
    .findAllByType(List.Item)
    .find((item) => item.props.id === "second");
  assert.ok(second);
  assert.equal(second.props.actions.props.resolve().id, "second");
});

test("new queries and replacement results keep the first result as the preview default", async (t) => {
  const ui = await mount(t);
  await act(async () => ui.list().props.onSelectionChange("third"));
  await act(async () => ui.list().props.onSearchTextChange("next"));
  assert.equal(previewEntry?.id, "first");
  assert.equal(ui.list().props.selectedItemId, undefined);

  page = results(["next-first", "next-second"]);
  await ui.update();
  assert.equal(previewEntry?.id, "next-first");
  await act(async () => ui.list().props.onSelectionChange("next-second"));
  assert.equal(previewEntry?.id, "next-second");
  assert.equal(ui.list().props.selectedItemId, undefined);
});

test("source changes and empty results do not retain the old preview entry", async (t) => {
  const ui = await mount(t);
  await act(async () => ui.list().props.onSelectionChange("third"));
  await act(async () =>
    ui.list().props.searchBarAccessory.props.onChange("bookmark"),
  );
  page = results(["bookmark-first", "bookmark-second"], "bookmark");
  await ui.update();
  assert.equal(previewEntry?.id, "bookmark-first");
  assert.equal(ui.list().props.selectedItemId, undefined);

  page = results([]);
  await act(async () => ui.list().props.onSelectionChange(null));
  await ui.update();
  assert.equal(previewEntry, undefined);
});

test("expanded preview follows the selected result's title and URL matches", async (t) => {
  const ui = await mount(t);
  page!.results[0].titleRanges = [[0, 1]];
  page!.results[0].urlRanges = [[8, 14]];
  page!.results[1].titleRanges = [[0, 2]];
  await ui.update();
  const expand = ui.renderer.root
    .findAllByType(Action)
    .find((action) => action.props.title === "Expand Preview");
  assert.ok(expand);
  await act(async () => expand.props.onAction());
  const markdown = () =>
    ui.renderer.root.findByType(List.Item.Detail).props.markdown as string;
  assert.deepEqual(previewImages(markdown()).map(previewMatches), [
    ["fi"],
    ["example"],
  ]);

  await act(async () => ui.list().props.onSelectionChange("second"));
  assert.deepEqual(previewImages(markdown()).map(previewMatches), [
    ["sec"],
    [],
  ]);

  page = results(["second"]);
  page.results[0].titleRanges = [[3, 5]];
  await ui.update();
  assert.deepEqual(previewImages(markdown()).map(previewMatches), [
    ["ond"],
    [],
  ]);
});

test("tab warning offers a real recheck with empty results and reports its outcome", async (t) => {
  const ui = await mount(t);
  page = results([]);
  snapshot = {
    version: 1,
    profiles: [],
    profileId: "",
    states: {
      tab: { count: 0, loading: false, warnings: ["Chrome needs a restart."] },
      bookmark: { count: 10, loading: false, warnings: [] },
      history: { count: 20, loading: false, warnings: [] },
    },
  };
  refreshReads = 0;
  refresh = async () => {
    refreshReads++;
  };
  await ui.update();
  const action = () =>
    ui.renderer.root
      .findAllByType(Action)
      .find((item) => item.props.title === "Recheck Tab Access");
  assert.ok(action(), "the source warning must offer a recheck");
  await act(async () => action()!.props.onAction());
  assert.equal(refreshReads, 1);
  assert.equal(recheckToast.title, "Tab Access Still Unavailable");
  assert.equal(recheckToast.message, "Chrome needs a restart.");
  assert.equal(snapshot.states.history.count, 20);

  refresh = async () => {
    refreshReads++;
    snapshot!.states.tab.warnings = [];
  };
  await act(async () => action()!.props.onAction());
  assert.equal(refreshReads, 2);
  assert.equal(recheckToast.title, "Tab Access Restored");
  await ui.update();
  assert.equal(action(), undefined);
});

test("仅启用 ego lite 时不捕获 Chrome，Space 0 没有页面操作，选择能持久化", async (t) => {
  storedSelection = JSON.stringify({ egolite: "all" });
  captures.length = 0;
  t.after(() => {
    storedSelection = undefined;
  });
  const ui = await mount(t);
  assert.deepEqual(captures, ["egolite"]);
  page = results(["egolite:space:0"]);
  Object.assign(page.results[0].entry, {
    browserId: "egolite",
    spaceId: 0,
    spaceName: "Work",
    spacePinned: true,
    spaceOwnership: "agentDelegatedToUser",
    title: "Work",
    url: "",
    spaceRecentTitles: ["Example"],
  });
  await ui.update();
  const item = ui.renderer.root.findByType(List.Item);
  assert.equal(item.props.title.value, "Space #0 · Work");
  assert.match(item.props.accessories.at(-1).text, /Space #0/);
  assert.equal(item.props.accessories[0].icon, Icon.Pin);
  assert.equal(item.props.subtitle.value, "Recent titles · Example");
  const actions = ui.renderer.root
    .findAllByType(Action)
    .map((action) => action.props.title);
  assert.match(actions[0], /Show ego lite/);
  assert.ok(actions.includes("Copy Space Name"));
  assert.equal(ui.renderer.root.findAllByType(ActionPanel.Submenu).length, 0);
  await act(async () => ui.action("Expand Preview")!.props.onAction());
  const detail = ui.renderer.root.findByType(List.Item.Detail).props.markdown;
  assert.match(detail, /Space #0 · Agent delegated control to you · Pinned/);
  assert.match(detail, /Recent Titles/);
  await act(async () => ui.action("Copy Space Name")!.props.onAction());
  assert.equal(copied?.text, "Work");
  assert.ok(
    !actions.some((title) =>
      [
        "Switch to Tab",
        "Open in Current Tab",
        "Open in New Tab",
        "Copy URL",
        "Refresh Preview",
      ].includes(title),
    ),
  );
  const settings = ui.renderer.root
    .findAllByType(Action.Push)
    .find((action) => action.props.title === "Browsers and Profiles");
  assert.ok(settings);
  const next = { chrome: ["Default", "Profile 1"], egolite: "all" };
  await act(async () => settings.props.target.props.onSave(next));
  assert.deepEqual(JSON.parse(storedSelection!), next);
  assert.deepEqual(captures, ["egolite", "chrome"]);
  const unchanged = ui.renderer.root
    .findAllByType(Action.Push)
    .find((action) => action.props.title === "Browsers and Profiles")!;
  const original = unchanged.props.target.props.selection;
  await act(async () =>
    unchanged.props.target.props.onSave(structuredClone(next)),
  );
  assert.equal(unchanged.props.target.props.selection, original);
});

test("双浏览器临时过滤保留查询，Space 来源自动解除冲突，刷新不修改捕获目标或设置", async (t) => {
  const saved = JSON.stringify({ chrome: "all", egolite: "all" });
  storedSelection = saved;
  captures.length = 0;
  t.after(() => {
    storedSelection = undefined;
  });
  const ui = await mount(t);
  const chrome = {
    tab: { count: 1, loading: false, warnings: [] },
    history: { count: 1, loading: false, warnings: [] },
    bookmark: { count: 1, loading: false, warnings: [] },
  };
  const egolite = {
    ...chrome,
    tab: { count: 0, loading: false, warnings: ["ego lite: unavailable"] },
  };
  snapshot = {
    version: 1,
    profileId: "",
    profiles: [],
    states: egolite,
    tabWarnings: { egolite: egolite.tab.warnings },
    browserStates: { chrome, egolite },
  };
  refresh = async () => {};
  await ui.update();
  assert.deepEqual(captures, ["chrome", "egolite"]);
  const filterMenu = () =>
    ui.renderer.root
      .findAllByType(ActionPanel.Submenu)
      .find((item) => item.props.title === "Filter by Browser");
  assert.deepEqual(
    filterMenu()!
      .findAllByType(Action)
      .map((a) => a.props.title),
    ["All Selected Browsers", "Google Chrome", "ego lite"],
  );
  const choose = async (name: string) =>
    act(async () => ui.action(name)!.props.onAction());
  await act(async () => ui.list().props.onSearchTextChange("/h 搜索"));
  await choose("Google Chrome");
  assert.deepEqual(lastRequest, {
    text: "搜索",
    scope: "history",
    browserId: "chrome",
  });
  assert.equal(ui.action("Recheck ego lite Tab Access"), undefined);
  assert.match(ui.list().props.searchBarPlaceholder, /Google Chrome/);
  await choose("Search ego lite Spaces");
  assert.deepEqual(lastRequest, {
    text: "搜索",
    scope: "space",
    browserId: undefined,
  });
  await choose("Google Chrome");
  assert.deepEqual(lastRequest, {
    text: "搜索",
    scope: "all",
    browserId: "chrome",
  });
  await act(async () => ui.list().props.onSearchTextChange("/s #4"));
  assert.deepEqual(lastRequest, {
    text: "#4",
    scope: "space",
    browserId: undefined,
  });
  await choose("ego lite");
  assert.deepEqual(lastRequest, {
    text: "#4",
    scope: "space",
    browserId: "egolite",
  });
  assert.ok(ui.action("Recheck ego lite Tab Access"));
  await choose("Refresh Tabs and Spaces");
  assert.deepEqual(lastRecheck, [undefined, true]);
  assert.equal(recheckToast.title, "Some Sources Could Not Refresh");
  assert.deepEqual(captures, ["chrome", "egolite"]);
  assert.equal(storedSelection, saved);
  const settings = ui.renderer.root
    .findAllByType(Action.Push)
    .find((a) => a.props.title === "Browsers and Profiles")!;
  await act(async () => settings.props.target.props.onSave({ chrome: "all" }));
  assert.equal(ui.list().props.searchText, "#4");
  assert.deepEqual(lastRequest, {
    text: "#4",
    scope: "all",
    browserId: undefined,
  });
  assert.equal(filterMenu(), undefined);
  assert.equal(ui.action("Search ego lite Spaces"), undefined);
  for (const unavailable of ["space", ""]) {
    await act(async () =>
      ui.list().props.searchBarAccessory.props.onChange(unavailable),
    );
    assert.equal(ui.list().props.searchBarAccessory.props.value, "all");
  }
});

test("双浏览器可独立按 ego lite Space 过滤并保留 Chrome", async (t) => {
  storedSelection = JSON.stringify({ chrome: "all", egolite: "all" });
  listedSpaces = [
    {
      id: "egolite:space:2",
      browserId: "egolite",
      source: "tab",
      title: "MSK",
      url: "",
      spaceId: 2,
      spaceName: "MSK",
      spaceRecentTitles: ["Market data"],
    },
  ];
  t.after(() => {
    storedSelection = undefined;
    listedSpaces = [];
  });
  const ui = await mount(t);
  snapshot = {
    version: 1,
    profileId: "",
    profiles: [],
    states: {
      tab: { count: 2, loading: false, warnings: [] },
      history: { count: 1, loading: false, warnings: [] },
      bookmark: { count: 0, loading: false, warnings: [] },
    },
  };
  page = results(["chrome", "space"]);
  await ui.update();
  const browserMenu = () =>
    ui.renderer.root
      .findAllByType(ActionPanel.Submenu)
      .find((item) => item.props.title === "Filter by Browser");
  const spaceMenu = () =>
    ui.renderer.root
      .findAllByType(ActionPanel.Submenu)
      .find((item) => item.props.title === "Filter by Space");
  assert.deepEqual(
    spaceMenu()!
      .findAllByType(Action)
      .map((action) => action.props.title),
    ["All Spaces", "Space #2 · MSK"],
  );
  await act(async () => {
    await browserMenu()!
      .findAllByType(Action)
      .find((action) => action.props.title === "Google Chrome")!
      .props.onAction();
  });
  assert.equal(lastRequest.browserId, "chrome");
  await act(async () => {
    await spaceMenu()!
      .findAllByType(Action)
      .find((action) => action.props.title === "Space #2 · MSK")!
      .props.onAction();
  });
  assert.deepEqual(lastRequest, {
    text: "",
    scope: "all",
    browserId: undefined,
    spaceId: 2,
  });
  assert.match(ui.list().props.searchBarPlaceholder, /Chrome \+ Space #2/);
  await act(async () => {
    await spaceMenu()!
      .findAllByType(Action)
      .find((action) => action.props.title === "All Spaces")!
      .props.onAction();
  });
  assert.equal(lastRequest.spaceId, undefined);
});

test("同名 Profile 的结果可区分，隐身 URL 复制采用隐藏标记", async (t) => {
  const ui = await mount(t);
  const profiles = ["Default", "Profile 1"].map((id) => ({
    id,
    name: "Work",
    browserId: "chrome" as const,
  }));
  snapshot = {
    version: 1,
    profileId: "Default",
    profiles,
    states: {
      tab: { count: 1, loading: false, warnings: [] },
      history: { count: 0, loading: false, warnings: [] },
      bookmark: { count: 2, loading: false, warnings: [] },
    },
  };
  page = results(["normal", "other", "incognito"]);
  profiles.forEach((profile, index) => {
    page!.results[index].entry.profile = { ...profile, path: "/fixture" };
  });
  page.results[2].entry.incognito = true;
  await ui.update();
  const rows = ui.renderer.root.findAllByType(List.Item);
  assert.match(rows[0].props.accessories.at(-1).text, /Work \(Default\)/);
  assert.match(rows[1].props.accessories.at(-1).text, /Work \(Profile 1\)/);
  await act(async () =>
    rows[2]
      .findAllByType(Action)
      .find((a) => a.props.title === "Copy URL")!
      .props.onAction(),
  );
  assert.equal(copied?.text, page.results[2].entry.url);
  assert.equal(copied?.options?.concealed, true);
});

test("活动页和长名称保留精简标记及完整提示，截短后同名仍可区分", async (t) => {
  const ui = await mount(t);
  const profiles = ["Default", "Profile 1"].map((id, i) => ({
    id,
    name: `Research lab ${i} browser`,
    browserId: "chrome" as const,
  }));
  snapshot = {
    version: 1,
    profiles,
    profileId: "Default",
    states: {
      tab: { count: 2, loading: false, warnings: [] },
      history: { count: 0, loading: false, warnings: [] },
      bookmark: { count: 0, loading: false, warnings: [] },
    },
  };
  page = results(["first", "second"]);
  profiles.forEach((profile, index) => {
    page!.results[index].entry.profile = { ...profile, path: "/fixture" };
    page!.results[index].entry.active = true;
  });
  await ui.update();
  const rows = ui.renderer.root.findAllByType(List.Item);
  const accessories = rows[0].props.accessories;
  assert.deepEqual(accessories[0], {
    icon: { source: Icon.CircleFilled, tintColor: Color.Green },
    tooltip: "Active tab in its window",
  });
  assert.match(accessories[1].text, /Research…ser \(Default\)/);
  assert.match(accessories[1].tooltip, /Research lab 0 browser/);
  assert.match(rows[1].props.accessories[1].text, /Research…ser \(Profile 1\)/);
});

test("保存 Profile 保留原生 List 和查询，重置临时筛选后来源标签继续跟随搜索", async (t) => {
  storedSelection = JSON.stringify({ chrome: "all", egolite: "recent" });
  t.after(() => {
    storedSelection = undefined;
  });
  const ui = await mount(t);
  const list = ui.list();
  const label = () => ui.list().props.searchBarAccessory.props.value;
  const type = (text: string) =>
    act(async () => ui.list().props.onSearchTextChange(text));
  await type("/t launch");
  await act(async () => ui.action("Google Chrome")!.props.onAction());
  await act(async () => ui.action("Expand Preview")!.props.onAction());
  assert.equal(lastRequest.browserId, "chrome");
  const save = (chrome: string | string[]) => {
    const settings = ui.renderer.root
      .findAllByType(Action.Push)
      .find((a) => a.props.title === "Browsers and Profiles")!;
    return act(async () =>
      settings.props.target.props.onSave({ chrome, egolite: "recent" }),
    );
  };
  await save("all");
  assert.equal(lastRequest.browserId, "chrome");
  assert.equal(ui.list().props.isShowingDetail, true);
  await save(["Default", "Profile 1"]);
  assert.equal(ui.list(), list);
  assert.equal(ui.list().props.searchText, "/t launch");
  assert.equal(ui.list().props.isShowingDetail, false);
  assert.equal(lastRequest.browserId, undefined);
  assert.equal(label(), "tab");
  await act(async () =>
    ui.list().props.searchBarAccessory.props.onChange("tab"),
  );
  assert.equal(ui.list().props.searchText, "/t launch");
  await type("/h launch");
  assert.equal(label(), "history");
  await act(async () => ui.action("Search Bookmarks")!.props.onAction());
  assert.equal(label(), "bookmark");
  assert.equal(ui.list().props.searchText, "launch");
  assert.equal(ui.list(), list);
});

test("Space summaries drill into tabs and Return on a background tab routes the exact tab to navigation", async (t) => {
  storedSelection = JSON.stringify({ chrome: "all", egolite: "all" });
  const space: BrowserEntry = {
    id: "egolite:space:3",
    browserId: "egolite",
    source: "tab",
    url: "",
    title: "Project",
    spaceName: "Project",
    spaceId: 3,
    spaceTabCount: 2,
  };
  listedSpaces = [space];
  t.after(() => {
    storedSelection = undefined;
    listedSpaces = [];
  });
  const ui = await mount(t);
  page = results([space.id]);
  page.results[0].entry = space;
  await ui.update();
  assert.equal(
    ui.renderer.root.findByType(List.Item).props.subtitle.value,
    "2 tabs",
  );
  await act(async () =>
    ui.action("Search Tabs in This Space")!.props.onAction(),
  );
  assert.deepEqual(lastRequest, {
    scope: "space",
    spaceId: 3,
    text: "",
    browserId: undefined,
  });
  assert.doesNotMatch(ui.list().props.searchBarPlaceholder, /Chrome/);
  page = results(["egolite:tab:30"]);
  Object.assign(page.results[0].entry, {
    tabId: "30",
    windowId: "3",
    spaceId: 3,
    spaceName: "Project",
    browserId: "egolite",
    background: true,
    source: "tab",
  });
  await ui.update();
  await act(async () => ui.action("Switch to Tab")!.props.onAction());
  assert.equal(switched, page.results[0].entry);
  assert.equal(switched?.tabId, "30");
  assert.equal(switched?.windowId, "3");
  assert.ok(ui.action("Copy URL"));
  assert.match(
    ui.renderer.root.findByType(List.Item).props.accessories.at(-1).text,
    /Space #3 · Project · Background/,
  );
  await act(async () =>
    ui.action("Space #3 · Project · 2 tabs")!.props.onAction(),
  );
  assert.deepEqual(lastRequest, {
    scope: "all",
    spaceId: 3,
    text: "",
    browserId: undefined,
  });
  assert.match(ui.list().props.searchBarPlaceholder, /Chrome \+ Space #3/);
});
