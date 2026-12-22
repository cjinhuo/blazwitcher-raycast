import { readTabs } from "../src/browser/chrome";
import { ChromePageIconAdapter } from "../src/browser/chrome-page-icon-adapter";
import { linkSpaceTabs, readSpaces } from "../src/browser/ego-spaces";
import { SearchIndex } from "../src/search/engine";
import { defaultSearchParameters } from "../src/search/config";

// 对相同页面标题逐一验证原 Space ID。前后两次清单只比较编号与控制权。
async function inspectSpaces() {
  const before = await readSpaces();
  if (before.warnings.length || !before.entries.length) {
    throw new Error("Start ego lite and check the ego-browser CLI.");
  }
  const [ego, chrome] = await Promise.all([
    readTabs(false, undefined, "egolite"),
    readTabs(false),
  ]);
  const { tabs, spaces: entries } = linkSpaceTabs(ego.tabs, before.entries);
  const counts = entries.map((space) => ({
    id: space.spaceId,
    tabs: space.spaceTabCount ?? 0,
  }));
  const background = tabs.filter((t) => t.background).length;
  const unassigned = tabs.filter((t) => t.spaceId === undefined).length;
  const adapter = new ChromePageIconAdapter();
  try {
    const egoIcons = await adapter.getIcons(tabs, 1);
    const chromeIcons = await adapter.getIcons(chrome.tabs, 1);
    console.log(
      JSON.stringify({
        counts,
        background,
        unassigned,
        egoIcons: egoIcons.size,
        chromeIcons: chromeIcons.size,
      }),
    );
  } finally {
    await adapter.dispose();
  }
  if (unassigned || !tabs.length || counts.some((row) => !row.tabs))
    throw new Error("Incomplete Space coverage.");

  for (const mode of ["chrome", "full-url"] as const) {
    const index = new SearchIndex(
      [...chrome.tabs, ...tabs, ...entries],
      mode,
      defaultSearchParameters,
    );
    const chromeCount = (await index.search("", "tab", undefined, "chrome"))
      .length;
    let tabMatches = 0;
    for (const tab of tabs) {
      const query = tab.title.trim().slice(0, 20);
      const results = await index.search(
        query,
        "space",
        undefined,
        undefined,
        tab.spaceId,
      );
      if (
        !results.some(
          ({ entry }) =>
            entry.tabId === tab.tabId && entry.windowId === tab.windowId,
        )
      )
        throw new Error("Missing tab by title.");
      tabMatches++;
    }
    let exactIds = 0;
    let titles = 0;
    let sharedTitles = 0;
    for (const entry of entries) {
      const exact = await index.search(`#${entry.spaceId}`, "space");
      const expected = tabs.filter((tab) => tab.spaceId === entry.spaceId);
      const mixed = await index.search(
        "",
        "tab",
        undefined,
        undefined,
        entry.spaceId,
      );
      if (
        mixed.filter(({ entry }) => entry.browserId === "chrome").length !==
        chromeCount
      )
        throw new Error("Chrome tabs changed during filtering.");
      for (const rows of [
        exact,
        mixed.filter(({ entry }) => entry.browserId === "egolite"),
      ]) {
        if (
          rows.length !== expected.length + 1 ||
          !rows.some((r) => r.entry.id === entry.id) ||
          !expected.every((tab) =>
            rows.some(
              (r) =>
                r.entry.tabId === tab.tabId &&
                r.entry.spaceId === entry.spaceId,
            ),
          )
        )
          throw new Error("Incorrect per-Space tab set.");
      }
      exactIds++;
      for (const title of new Set(entry.spaceRecentTitles)) {
        if (/^#\d+$/.test(title.trim())) continue;
        const matches = await index.search(title, "space");
        if (!matches.some((match) => match.entry.id === entry.id))
          throw new Error("Recent title did not resolve to its Space.");
        titles++;
        if (
          matches.some(
            (match) =>
              match.entry.id !== entry.id &&
              match.entry.spaceRecentTitles?.includes(title),
          )
        )
          sharedTitles++;
      }
    }
    console.log(
      JSON.stringify({
        mode,
        spaces: entries.length,
        exactIds,
        tabMatches,
        chromeCount,
        titles,
        sharedTitles,
      }),
    );
    if (exactIds !== entries.length)
      throw new Error("Invalid Space ID lookup.");
  }
  const after = await readSpaces();
  const stable =
    !after.warnings.length &&
    after.entries.length === entries.length &&
    entries.every((item) =>
      after.entries.some(
        (row) =>
          row.id === item.id && row.spaceOwnership === item.spaceOwnership,
      ),
    );
  console.log(JSON.stringify({ stableIdsAndOwnership: stable }));
  if (!stable) throw new Error("Space list changed during inspection.");
}
inspectSpaces().catch(() => {
  console.error(
    "Space verification failed. Check ego lite, the CLI, and whether Spaces changed while running.",
  );
  process.exitCode = 1;
});
