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
