import type { BrowserEntry, SearchScope, Source } from "../types";

export function inSearchScope(entry: BrowserEntry, scope: SearchScope) {
  if (scope === "space")
    return (
      entry.browserId === "egolite" &&
      entry.spaceId !== undefined &&
      !entry.tabId
    );
  return scope === "all" || entry.source === scope;
}

/** Space 没有页面 URL。最近的标题只用于匹配，不进入可复制或高亮的 URL。 */
export function spaceKeywords(entry: BrowserEntry): string | undefined {
  if (
    entry.source !== "tab" ||
    entry.browserId !== "egolite" ||
    entry.spaceId === undefined ||
    entry.url
  )
    return undefined;
  return entry.spaceRecentTitles?.join(" ") ?? "";
}

/** 聚合时其余浏览器/配置的记录保持原引用。只复用这些行，避免同 ID 的新页面沿用旧索引。 */
export function replaceRows<
  Row extends { entry: BrowserEntry; original?: BrowserEntry },
>(
  rows: Row[],
  source: Source,
  entries: BrowserEntry[],
  build: (entry: BrowserEntry) => Row | undefined,
  release: (row: Row) => void,
): Row[] {
  const previous = new Map<BrowserEntry, Row>();
  const next: Row[] = [];
  for (const row of rows) {
    if (row.entry.source !== source) next.push(row);
    else {
      const entry = row.original ?? row.entry;
      if (previous.has(entry)) release(row);
      else previous.set(entry, row);
    }
  }
  for (const entry of entries) {
    const row = previous.get(entry);
    if (row) {
      previous.delete(entry);
      next.push(row);
    } else {
      const added = build(entry);
      if (added) next.push(added);
    }
  }
  for (const row of previous.values()) release(row);
  return next;
}
