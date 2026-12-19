import assert from "node:assert/strict";
import test from "node:test";
import { createResultSections } from "../src/search/result-sections";
import type { SearchResult } from "../src/types";

const results: SearchResult[] = Array.from({ length: 6 }, (_, index) => ({
  entry: {
    id: `history:${index}`,
    title: `Blaz result ${index}`,
    url: `https://example.com/${index}`,
    source: "history",
  },
  titleRanges: [],
  urlRanges: [],
  score: 0,
}));

test("自定义最优建议数量从排序结果中移动条目，不增加或丢失历史", () => {
  const sections = createResultSections(results, "Blaz", 4);
  assert.equal(sections[0].key, "suggestions");
  assert.deepEqual(sections[0].results, results.slice(0, 4));
  assert.deepEqual(sections[1].results, results.slice(4));
  assert.deepEqual(
    sections.flatMap((section) => section.results),
    results,
  );
});

test("空查询不显示最优建议，配置数量超过结果时只显示实际条目", () => {
  const empty = createResultSections(results, "  ", 4);
  assert.equal(empty.length, 1);
  assert.equal(empty[0].key, "history");
  assert.deepEqual(empty[0].results, results);
  const short = createResultSections(results.slice(0, 3), "Blaz", 4);
  assert.equal(short.length, 1);
  assert.equal(short[0].key, "suggestions");
  assert.deepEqual(short[0].results, results.slice(0, 3));
});

test("ego lite Spaces keep distinct IDs, stay separate from their tabs, and appear only once in suggestions", () => {
  const spaces = [0, 42].map((spaceId): SearchResult => ({
    ...results[0],
    entry: {
      id: `space:${spaceId}`,
      source: "tab",
      browserId: "egolite",
      title: "Work",
      url: "",
      spaceId,
    },
  }));
  const tab = {
    ...spaces[0],
    entry: {
      ...spaces[0].entry,
      id: "tab:1",
      tabId: "1",
      url: "https://example.org/",
    },
  };
  const rows = [spaces[0], tab, spaces[1], results[0]];
  const sections = createResultSections(rows, "");
  assert.deepEqual(
    sections.map((section) => section.key),
    ["tabs", "spaces", "history"],
  );
  assert.deepEqual(sections[0].results, [tab]);
  assert.equal(sections[1].title, "ego lite Spaces");
  assert.deepEqual(sections[1].results, spaces);
  const suggested = createResultSections(rows, "work", 1);
  assert.deepEqual(
    suggested.map((section) => section.key),
    ["suggestions", "tabs", "spaces", "history"],
  );
  assert.deepEqual(suggested[0].results, [spaces[0]]);
  assert.deepEqual(suggested[2].results, [spaces[1]]);
});
