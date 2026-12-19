import type { BrowserEntry, SearchResult, Source } from "../types";

export class SeenPages {
  private urls = new Map<string, Set<string>>();
  private legacy = new Set<string>();

  keep(entry: BrowserEntry, title = entry.title, url = entry.url): boolean {
    const tab = entry.source === "tab";
    if (tab && (entry.incognito || !url)) return true;
    // 仅兼容旧版无浏览器、无配置标识的 Chrome 输入。
    if (!entry.browserId && !entry.profile) {
      if (!tab && (this.legacy.has(title) || this.legacy.has(url)))
        return false;
      if (title.trim()) this.legacy.add(title);
      if (url) this.legacy.add(url);
      return true;
    }

    // 未知配置的标签无法证明与任何文件记录属于同一用户。
    if (!entry.profile) return true;
    const browser = entry.browserId ?? entry.profile.browserId ?? "chrome";
    const key = `${browser}:${entry.profile.id}`;
    let seen = this.urls.get(key);
    if (!seen) {
      seen = new Set();
      this.urls.set(key, seen);
    }
    if (!tab && seen.has(url)) return false;
    if (url) seen.add(url);
    return true;
  }
}

export function deduplicateResults(results: SearchResult[]): SearchResult[] {
  const seen = new SeenPages();
  const retained = new Set<SearchResult>();
  const sources: Source[] = ["tab", "history", "bookmark"];
  for (const source of sources) {
    for (const result of results) {
      if (result.entry.source === source && seen.keep(result.entry))
        retained.add(result);
    }
  }
  // 来源优先级只决定保留哪条记录，不改变其他结果的相关度排序。
  return results.filter((result) => retained.has(result));
}
