import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { readBrowserSelection } from "../src/browser/selection";
import {
  describeError,
  openCapturedUrl,
  openUrlArguments,
} from "../src/browser/chrome";
import {
  CAPTURE_CONTEXT_SCRIPT,
  FOCUS_TAB_SCRIPT,
  LIST_TABS_SCRIPT,
  OPEN_URL_SCRIPT,
} from "../src/browser/chrome-scripts";
import { readPagePreview } from "../src/browser/page-content";
import { RaycastBrowserIconAdapter } from "../src/browser/browser-icon-adapter";
import type { BrowserEntry } from "../src/types";

const ego: BrowserEntry = {
  id: "egolite:bookmark:Default:5",
  source: "bookmark",
  title: "Sample",
  url: "https://example.org/a?q=%20#fragment",
  browserId: "egolite",
  profile: {
    browserId: "egolite",
    id: "Default",
    name: "Personal",
    path: "/unused",
  },
};

test("浏览器设置只保存允许的 Profile，损坏时不自动启用 Chrome", () => {
  assert.equal(readBrowserSelection(), undefined);
  assert.deepEqual(
    readBrowserSelection(
      '{"chrome":["Profile 1","Default","Default"],"egolite":"all"}',
    ),
    {
      chrome: ["Profile 1", "Default"],
      egolite: "all",
    },
  );
  for (const raw of [
    "null",
    "{}",
    "bad",
    '{"chrome":[]}',
    '{"egolite":["../Default"]}',
    '{"chrome":["--incognito"]}',
    '{"chrome":false}',
  ])
    assert.throws(() => readBrowserSelection(raw));
});

test("相同目录名按应用和 Profile 路由，保留完整地址，拒绝错配", () => {
  assert.deepEqual(openUrlArguments(ego), [
    "-n",
    "-b",
    "com.citrolabs.ego.lite",
    "--args",
    "--profile-directory=Default",
    ego.url,
  ]);
  assert.throws(() => openUrlArguments({ ...ego, browserId: "chrome" }));
  assert.throws(() => openUrlArguments({ ...ego, url: "javascript:alert(1)" }));
  const chrome = {
    ...ego,
    browserId: "chrome" as const,
    profile: { ...ego.profile!, browserId: "chrome" as const },
  };
  assert.equal(openUrlArguments(chrome)[2], "com.google.Chrome");
});

test("相同标签 ID 以目标应用为准，当前页动作拒绝另一浏览器的捕获对象", async () => {
  const bundle = "com.citrolabs.ego.lite";
  const target = { browserId: "chrome" as const, tabId: "9", windowId: "1" };
  await assert.rejects(
    openCapturedUrl(ego.url, "here", target, "egolite"),
    /INVALID_TARGET/,
  );
  for (const [script, data] of [
    [CAPTURE_CONTEXT_SCRIPT, ""],
    [LIST_TABS_SCRIPT, "false"],
    [FOCUS_TAB_SCRIPT, "9"],
    [OPEN_URL_SCRIPT, JSON.stringify({ url: ego.url, mode: "here", target })],
  ]) {
    const apps: string[] = [];
    const context = vm.createContext({
      Application: (id: string) => {
        apps.push(id);
        return { running: () => false };
      },
      argv: [data, bundle],
    });
    vm.runInContext(script, context);
    if (script === FOCUS_TAB_SCRIPT || script === OPEN_URL_SCRIPT)
      assert.throws(
        () => vm.runInContext("run(argv)", context),
        /CHROME_NOT_RUNNING|TARGET_WINDOW_NOT_FOUND/,
      );
    else vm.runInContext("run(argv)", context);
    assert.deepEqual(apps, [bundle]);
  }
});

test("同网址同标签 ID 的 ego lite 结果不会触发缺少浏览器归属的正文和图标读取", async () => {
  let reads = 0;
  const client = {
    isAvailable: () => true,
    getTabs: async () => {
      reads++;
      return [];
    },
    getContent: async () => {
      reads++;
      return "unexpected";
    },
  };
  const tab = { ...ego, source: "tab" as const, tabId: "9" };
  const detail = await readPagePreview(
    tab,
    client,
    new AbortController().signal,
  );
  assert.equal(detail.markdown, undefined);
  const icons = await new RaycastBrowserIconAdapter(client).getIcons(
    [tab, ego],
    1,
  );
  assert.equal(icons.size, 0);
  assert.equal(reads, 0);
  const warning = describeError(new Error("private-title -1743"), "egolite");
  assert.match(warning, /ego lite/);
  assert.doesNotMatch(warning, /Chrome|private-title/);
});

test("JXA resolves a newly inserted window by ID and uses its live tab collection", () => {
  const inserted = { id: () => 13 };
  const live = {
    tabs: {
      push: (tab: unknown) => assert.equal(tab, created),
      id: () => [71, 72],
    },
    activeTab: { id: () => 72 },
    activeTabIndex: 1,
    minimized: true,
    index: 2,
  };
  const created = { id: () => 72 };
  let activated = 0;
  const context = vm.createContext({
    argv: [
      JSON.stringify({ mode: "newTab", target: null, url: ego.url }),
      "com.citrolabs.ego.lite",
    ],
    Application: () => ({
      running: () => true,
      Window: () => inserted,
      windows: {
        push: (w: unknown) => assert.equal(w, inserted),
        byId: (id: number) => {
          assert.equal(id, 13);
          return live;
        },
      },
      Tab: ({ url }: { url: string }) => {
        assert.equal(url, ego.url);
        return created;
      },
      activate: () => activated++,
    }),
  });
  vm.runInContext(OPEN_URL_SCRIPT, context);
  vm.runInContext("run(argv)", context);
  assert.equal(live.activeTabIndex, 2);
  assert.equal(live.index, 1);
  assert.equal(live.minimized, false);
  assert.equal(activated, 1);
});

test("closed or moved captured targets never navigate a different window or tab", () => {
  const window = { id: () => 3, tabs: () => [{ id: () => 8 }] };
  const context = vm.createContext({
    Application: () => ({
      running: () => true,
      windows: Object.assign(() => [window], { byId: () => window }),
    }),
  });
  vm.runInContext(OPEN_URL_SCRIPT, context);
  for (const [windowId, error] of [
    ["1", "TARGET_WINDOW_NOT_FOUND"],
    ["3", "TARGET_TAB_NOT_FOUND"],
  ]) {
    context.argv = [
      JSON.stringify({
        mode: "here",
        target: { windowId, tabId: "9" },
        url: ego.url,
      }),
    ];
    assert.throws(
      () => vm.runInContext("run(argv)", context),
      new RegExp(error),
    );
  }
});

test("diagnostics use stderr instead of error literals inside the echoed JXA command", () => {
  const failure = Object.assign(
    new Error(`Command failed: ${OPEN_URL_SCRIPT} private-url -1743`),
    { stderr: "execution error: Error: TARGET_TAB_NOT_FOUND (-2700)" },
  );
  assert.match(describeError(failure), /tab captured.*closed or moved/);
  assert.match(
    describeError(Object.assign(failure, { killed: true }), "egolite"),
    /ego lite operation timed out/,
  );
});

test("bulk window IDs pin reads to the same windows and retry a reordered snapshot", () => {
  const visited: number[] = [];
  let checks = 0;
  const windows = Object.assign(
    () => {
      throw new Error("Unexpected per-window enumeration");
    },
    {
      id: () => (++checks === 1 ? ["1", "2"] : ["2", "1"]),
      byId: (windowId: number) => {
        visited.push(windowId);
        return {
          mode: () => (windowId === 2 ? "incognito" : "normal"),
          activeTabIndex: () => 1,
          tabs: {
            id: () => [String(windowId * 10)],
            title: () => {
              assert.equal(windowId, 1);
              return ["Sample"];
            },
            url: () => ["https://example.org/"],
          },
        };
      },
    },
  );
  const context = vm.createContext({
    Application: () => ({ running: () => true, windows }),
  });
  vm.runInContext(LIST_TABS_SCRIPT, context);
  const { tabs } = JSON.parse(
    vm.runInContext('run(["false", "com.google.Chrome"])', context),
  );
  assert.deepEqual(visited, [1, 2, 2, 1]);
  assert.deepEqual(
    tabs.map((tab: BrowserEntry) => [tab.tabId, tab.windowId]),
    [["10", "1"]],
  );
});
