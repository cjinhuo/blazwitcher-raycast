import { performance } from "node:perf_hooks";
import { captureChromeContext } from "../src/browser/chrome";
import { browserIds } from "../src/browser/registry";
import { BrowserService } from "../src/browser/service";
import { defaultBrowserOptions } from "../src/browser/service-types";

// 仅读取本机浏览器，模拟双浏览器命令的并发目标捕获。不打印标题、URL、Profile 或 Space 名称。
async function inspect() {
  const start = performance.now();
  const elapsed = () => Math.round((performance.now() - start) * 10) / 10;
  const targets = Promise.allSettled(
    browserIds.map((id) => captureChromeContext(id)),
  );
  let requestId = 0;
  let firstResultsMs: number | undefined;
  let firstTabsOrSpacesMs: number | undefined;
  let publications = 0;
  let firstSearch = Promise.resolve();
  const service = new BrowserService(({ version, states }) => {
    if (!Object.values(states).some((state) => state.count)) return;
    publications++;
    if (states.tab.count) firstTabsOrSpacesMs ??= elapsed();
    if (firstResultsMs !== undefined) return;
    firstSearch = service
      .search({
        version,
        requestId: ++requestId,
        query: "",
        scope: "all",
        offset: 0,
      })
      .then((page) => {
        if (page.results.length) firstResultsMs ??= elapsed();
      })
      .catch((error) => {
        if (error.message !== "STALE_RESULT") throw error;
      });
  });
  await service.configure({
    ...defaultBrowserOptions,
    startupPreview: false,
    browsers: { chrome: "all", egolite: "all" },
  });
  await firstSearch;
  const { version, states, profiles } = service.snapshot();
  const allSourcesMs = elapsed();
  const targetResults = await targets;
  const windowsCaptured = targetResults.filter(
    (result) => result.status === "fulfilled" && result.value,
  ).length;
  const tabPage = await service.search({
    version,
    requestId: ++requestId,
    query: "",
    scope: "tab",
    offset: 0,
  });
  const visible = tabPage.results.map((result) => result.entry);
  const spaces = await service.search({
    version,
    requestId: ++requestId,
    query: "",
    scope: "space",
    offset: 0,
  });
  if (
    spaces.results.some(
      ({ entry }) =>
        entry.browserId !== "egolite" ||
        (entry.tabId ? !entry.url : entry.spaceId === undefined || entry.url),
    )
  )
    throw new Error("Invalid Space result.");
  const warnings = Object.values(states).reduce(
    (sum, state) => sum + state.warnings.length,
    0,
  );
  console.log(
    JSON.stringify({
      firstResultsMs,
      firstTabsOrSpacesMs,
      allSourcesMs,
      publications,
      windowsCaptured,
      profiles: profiles.length,
      history: states.history.count,
      bookmarks: states.bookmark.count,
      tabsAndSpaces: states.tab.count,
      spaces: service.listSpaces().length,
      firstTabPage: {
        spaces: visible.filter((row) => row.spaceId !== undefined && !row.tabId)
          .length,
        chromeTabs: visible.filter(
          (row) => row.browserId === "chrome" && row.tabId,
        ).length,
        egoTabs: visible.filter(
          (row) => row.browserId === "egolite" && row.tabId,
        ).length,
        withProfile: visible.filter((row) => row.tabId && row.profile).length,
      },
      warnings,
    }),
  );
  service.pause();
  if (warnings || targetResults.some((result) => result.status === "rejected"))
    process.exitCode = 1;
}

inspect().catch(() => {
  console.error(
    "Live inspection failed. Check browser availability and Automation access.",
  );
  process.exitCode = 1;
});
