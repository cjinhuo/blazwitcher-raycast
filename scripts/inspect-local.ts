import { performance } from "node:perf_hooks";
import { discoverProfiles } from "../src/browser/profiles";
import { readBookmarks } from "../src/browser/bookmarks";
import { parseHistoryLimit, readHistory } from "../src/browser/history";
import { browserDefinition, browserIds } from "../src/browser/registry";
import { defaultBrowserOptions } from "../src/browser/service-types";
import { SearchIndex } from "../src/search/engine";
import type { BrowserEntry, BrowserId } from "../src/types";

const elapsed = (start: number) =>
  Number((performance.now() - start).toFixed(2));
const historyLimit = parseHistoryLimit(process.argv[2]);
const { historyDays } = defaultBrowserOptions;

async function readBrowser(browserId: BrowserId, start: number) {
  const history: BrowserEntry[] = [];
  const bookmarks: BrowserEntry[] = [];
  let warnings = 0;
  let firstNonEmptyMs: number | undefined;
  const { profiles } = await discoverProfiles(
    browserDefinition(browserId).root,
  ).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") warnings++;
    return { profiles: [] };
  });
  function add(target: BrowserEntry[], entries: BrowserEntry[]) {
    if (entries.length) firstNonEmptyMs ??= elapsed(start);
    for (const entry of entries) target.push(entry);
  }
  // 两款浏览器并行，各自逐个读取配置，仅读文件，不启动浏览器或触发自动化授权。
  for (const current of profiles) {
    const profile = { ...current, browserId };
    const reads = await Promise.allSettled([
      readBookmarks(profile).then((result) => {
        warnings += result.warnings.length;
        add(bookmarks, result.entries);
      }),
      readHistory(profile, historyLimit, historyDays).then((entries) =>
        add(history, entries),
      ),
    ]);
    warnings += reads.filter((result) => result.status === "rejected").length;
  }
  console.log(
    JSON.stringify({
      browserId,
      profileCount: profiles.length,
      bookmarks: bookmarks.length,
      history: history.length,
      warnings,
      firstNonEmptyMs,
      readMs: elapsed(start),
    }),
  );
  return { bookmarks, history, warnings, profileCount: profiles.length };
}

async function main() {
  const start = performance.now();
  const sources = await Promise.all(
    browserIds.map((id) => readBrowser(id, start)),
  );
  if (!sources.some(({ profileCount }) => profileCount > 0))
    throw new Error("No browser profiles found.");
  if (sources.some(({ warnings }) => warnings)) process.exitCode = 1;

  const bookmarks = sources.flatMap((source) => source.bookmarks);
  const history = sources
    .flatMap((source) => source.history)
    .sort((a, b) => (b.visitedAt ?? 0) - (a.visitedAt ?? 0))
    .slice(0, historyLimit);
  const all = [...history, ...bookmarks];
  console.log(
    JSON.stringify({
      historyLimit,
      historyDays,
      candidates: all.length,
      readAndMergeMs: elapsed(start),
    }),
  );

  for (const mode of ["chrome", "full-url"] as const) {
    const build = performance.now();
    const index = new SearchIndex(all, mode, defaultBrowserOptions);
    const indexMs = elapsed(build);
    const refresh = performance.now();
    index.replaceSource("history", history);
    console.log(
      JSON.stringify({ mode, indexMs, unchangedHistoryMs: elapsed(refresh) }),
    );
    for (const query of ["", "中文", "zhongwen", "zw", "github"]) {
      const search = performance.now();
      const result = await index.search(query, "all");
      console.log(
        JSON.stringify({
          mode,
          query,
          displayed: result.length,
          searchMs: elapsed(search),
          heapMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        }),
      );
    }
  }
}

main().catch(() => {
  console.error("Local inspection failed. Check browser profile availability.");
  process.exitCode = 1;
});
