import {
  createSearcher,
  isStrictnessSatisfied,
  search as searchText,
  type Searcher,
} from "text-search-engine";
import type {
  BrowserEntry,
  Range,
  SearchScope,
  SearchResult,
  Source,
} from "../types";
import { SeenPages } from "./deduplicate";
import { inSearchScope, replaceRows, spaceKeywords } from "./rows";
import { FullUrlSearchIndex } from "./full-url-engine";
import { normalizeRanges } from "./highlight";
import { letterMask } from "./letter-mask";
import { normalizeSearchParameters, type SearchParameters } from "./config";

export type SearchStrategy = "chrome" | "full-url";
interface IndexedEntry {
  entry: BrowserEntry;
  originalTitle: string;
  originalUrl: string;
  title: string;
  host: string;
  titleOffset: number;
  hostOffset: number;
  letterMask: number;
}
interface IndexedResult {
  row: IndexedEntry;
  result: SearchResult;
}
const MAX_CACHED_TEXT_LENGTH = 5000;

function indexEntry(entry: BrowserEntry): IndexedEntry | undefined {
  const originalTitle = entry.title;
  const originalUrl = entry.url;
  const keywords = spaceKeywords(entry);
  let host: string;
  let hostOffset = -1;
  if (keywords !== undefined) host = keywords;
  else {
    if (
      entry.source === "tab" &&
      (!originalTitle || !originalUrl || originalUrl.startsWith("chrome://"))
    )
      return undefined;

    try {
      host = new URL(originalUrl).host;
    } catch {
      return undefined;
    }
    const authorityStart = originalUrl.indexOf("//") + 2;
    const authority = originalUrl.slice(authorityStart).split(/[/?#]/, 1)[0];
    hostOffset = authorityStart + authority.lastIndexOf("@") + 1;
    if (
      originalUrl.slice(hostOffset, hostOffset + host.length).toLowerCase() !==
      host.toLowerCase()
    )
      hostOffset = -1;
  }
  const title = originalTitle.trim();
  return {
    entry,
    originalTitle,
    originalUrl,
    title,
    host,
    titleOffset: originalTitle.length - originalTitle.trimStart().length,
    hostOffset,
    letterMask: letterMask(`${title}${host}`.toLocaleLowerCase()),
  };
}

/** 默认复用 Chrome 的标题与 host 语义，显式增强模式保留原完整网址策略。 */
export class SearchIndex {
  private rows: IndexedEntry[] = [];
  private searchers = new Map<
    IndexedEntry,
    Searcher<IndexedEntry, "title" | "host">
  >();
  private cachedTextLength = 0;
  private enhanced?: FullUrlSearchIndex;
  private options: SearchParameters;

  constructor(
    entries: BrowserEntry[],
    strategy: SearchStrategy = "chrome",
    options?: Partial<SearchParameters>,
  ) {
    this.options = normalizeSearchParameters(options);
    if (strategy === "full-url") {
      this.enhanced = new FullUrlSearchIndex(entries, options);
      return;
    }
    for (const entry of entries) {
      const row = indexEntry(entry);
      if (row) this.rows.push(row);
    }
  }

  replaceSource(source: Source, entries: BrowserEntry[]) {
    if (this.enhanced) {
      this.enhanced.replaceSource(source, entries);
      return;
    }
    this.rows = replaceRows(this.rows, source, entries, indexEntry, (row) => {
      if (this.searchers.delete(row))
        this.cachedTextLength -= row.title.length + row.host.length;
    });
  }

  private match(
    row: IndexedEntry,
    query: string,
  ):
    | {
        hitRanges: Range[];
        fieldHitRanges: { title: Range[]; host: Range[] };
      }
    | undefined {
    let searcher = this.searchers.get(row);
    if (!searcher) {
      const length = row.title.length + row.host.length;
      if (this.cachedTextLength + length <= MAX_CACHED_TEXT_LENGTH) {
        searcher = createSearcher([row], {
          getFields: ({ title, host }) => ({ title, host }),
          mergeSpaces: true,
          isCharConsecutive: this.options.enableConsecutiveSearch,
        });
        this.searchers.set(row, searcher);
        this.cachedTextLength += length;
      } else {
        const lowerTitle = row.title.toLocaleLowerCase();
        const lowerHost = row.host.toLocaleLowerCase();
        if (
          lowerTitle.length === row.title.length &&
          lowerHost.length === row.host.length
        ) {
          const hitRanges = searchText(`${lowerTitle}${lowerHost}`, query, {
            strictCase: true,
            mergeSpaces: true,
            isCharConsecutive: this.options.enableConsecutiveSearch,
          });
          if (!hitRanges) return undefined;
          const titleEnd = row.title.length - 1;
          const hostStart = row.title.length;
          const hostEnd = hostStart + row.host.length - 1;
          const titleRanges: Range[] = [];
          const hostRanges: Range[] = [];
          for (const [start, end] of hitRanges) {
            const ts = Math.max(start, 0);
            const te = Math.min(end, titleEnd);
            if (ts <= te) titleRanges.push([ts, te]);
            const hs = Math.max(start, hostStart) - hostStart;
            const he = Math.min(end, hostEnd) - hostStart;
            if (hs <= he) hostRanges.push([hs, he]);
          }
          return {
            hitRanges,
            fieldHitRanges: { title: titleRanges, host: hostRanges },
          };
        }
        searcher = createSearcher([row], {
          getFields: ({ title, host }) => ({ title, host }),
          mergeSpaces: true,
          isCharConsecutive: this.options.enableConsecutiveSearch,
        });
      }
    }
    return searcher.search(query)[0];
  }

  async search(
    query: string,
    scope: SearchScope,
    cancelled: () => boolean = () => false,
  ): Promise<SearchResult[]> {
    if (this.enhanced) return this.enhanced.search(query, scope, cancelled);
    const trimmedQuery = query.trim();
    const normalized = trimmedQuery.toLocaleLowerCase();
    let requiredLetters = 0;
    for (const char of normalized) {
      const code = char.charCodeAt(0);
      if (code >= 97 && code <= 122) requiredLetters |= 1 << (code - 97);
    }
    const results: IndexedResult[] = [];
    for (let i = 0; i < this.rows.length; i++) {
      if (i % 250 === 0) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        if (cancelled()) return [];
      }
      const row = this.rows[i];
      if (!inSearchScope(row.entry, scope)) continue;
      if ((row.letterMask & requiredLetters) !== requiredLetters) continue;
      if (!normalized) {
        results.push({
          row,
          result: {
            entry: row.entry,
            titleRanges: [],
            urlRanges: [],
            score: 0,
          },
        });
        continue;
      }
      const hit = this.match(row, normalized);
      // 与 Chrome createListSearcher 一样，合并空格后再检查严格度。
      if (!hit || !isStrictnessSatisfied(0.6, trimmedQuery, hit.hitRanges))
        continue;
      const titleRanges = normalizeRanges(
        hit.fieldHitRanges.title,
        row.title.length,
      ).map(([start, end]): [number, number] => [
        start + row.titleOffset,
        end + row.titleOffset,
      ]);
      const urlRanges =
        row.hostOffset < 0
          ? []
          : normalizeRanges(hit.fieldHitRanges.host, row.host.length).map(
              ([start, end]): [number, number] => [
                start + row.hostOffset,
                end + row.hostOffset,
              ],
            );
      results.push({
        row,
        result: {
          entry: row.entry,
          titleRanges,
          urlRanges,
          score: -hit.hitRanges.length,
        },
      });
    }
    return orderChromeResults(results, this.options);
  }
}

/** 命中段数负责相关度；来源内时间排序和最终全局排序均保持稳定。 */
function orderChromeResults(
  matches: IndexedResult[],
  options: SearchParameters,
): SearchResult[] {
  const tabs: IndexedResult[] = [];
  const histories: IndexedResult[] = [];
  const bookmarks: IndexedResult[] = [];
  const seen = new SeenPages();
  // 来源优先级与异步完成顺序无关，不必每批都对整个索引重排。
  for (const source of ["tab", "history", "bookmark"] as const) {
    const target =
      source === "tab" ? tabs : source === "history" ? histories : bookmarks;
    for (const match of matches) {
      const { row } = match;
      if (
        row.entry.source === source &&
        seen.keep(row.entry, row.originalTitle, row.originalUrl)
      )
        target.push(match);
    }
  }
  const segments = (a: IndexedResult, b: IndexedResult) =>
    b.result.score - a.result.score;
  return [
    ...tabs
      .sort((a, b) => {
        const first = a.row.entry.lastAccessed;
        const second = b.row.entry.lastAccessed;
        // JXA 没有最近访问时间，不能伪造；缺失时保留采集顺序。
        return first === undefined || second === undefined ? 0 : second - first;
      })
      .sort(segments)
      .sort(
        (a, b) => Number(!!b.row.entry.active) - Number(!!a.row.entry.active),
      ),
    ...histories
      .sort(
        (a, b) => (b.row.entry.visitedAt ?? 0) - (a.row.entry.visitedAt ?? 0),
      )
      .sort(segments)
      .slice(0, options.historyDisplayCount),
    ...bookmarks.sort(segments).slice(0, options.bookmarkDisplayCount),
  ]
    .sort(segments)
    .map(({ result }) => result);
}
