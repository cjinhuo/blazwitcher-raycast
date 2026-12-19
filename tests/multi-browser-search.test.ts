import assert from "node:assert/strict";
import test from "node:test";
import { SearchIndex } from "../src/search/engine";
import type { BrowserEntry, BrowserId, Profile } from "../src/types";

function profile(browserId: BrowserId, id = "Default"): Profile {
  return { browserId, id, name: "Work", path: `/fixture/${browserId}/${id}` };
}
const chrome = profile("chrome");
const second = profile("chrome", "Profile 1");
const ego = profile("egolite");
function row(
  id: string,
  source: BrowserEntry["source"],
  profile?: Profile,
  url = "https://example.com/work",
): BrowserEntry {
  return {
    id,
    source,
    browserId: profile?.browserId ?? "chrome",
    profile,
    title: "工作台",
    url,
  };
}
const options = { historyDisplayCount: 10, bookmarkDisplayCount: 10 };

for (const mode of ["chrome", "full-url"] as const) {
  test(`${mode} keeps every tab and only merges identical URLs in the same browser and profile`, async () => {
    const entries = [
      { ...row("first", "tab", ego), tabId: "101", spaceId: 0 },
      { ...row("second", "tab", ego), tabId: "102", spaceId: 42 },
      row("unknown", "tab"),
      { ...row("private", "tab", second), incognito: true },
      row("saved", "bookmark", chrome),
      row("visited", "history", chrome),
      row("also-visited", "history", second),
      row("already-open", "history", ego),
      row("same-title", "bookmark", chrome, "https://example.com/home"),
    ];
    const index = new SearchIndex(entries, mode, options);
    for (const query of ["", "gzt"]) {
      const results = await index.search(query, "all");
      assert.deepEqual(
        results.map(({ entry }) => entry.id).sort(),
        [
          "first",
          "second",
          "unknown",
          "private",
          "visited",
          "also-visited",
          "same-title",
        ].sort(),
      );
    }
    index.replaceSource("tab", [row("known", "tab", chrome)]);
    const next = await index.search("", "all");
    assert.deepEqual(
      next.map(({ entry }) => entry.id).sort(),
      ["known", "also-visited", "already-open", "same-title"].sort(),
    );
  });

  test(`${mode} finds URL-less Spaces by name and recent titles without inventing a URL or ranges`, async () => {
    const spaces = [0, 42].map((spaceId) => ({
      ...row(`space:${spaceId}`, "tab", ego, ""),
      spaceId,
      spaceName: "工作台",
      spaceRecentTitles: [spaceId === 0 ? "中文文档" : "Design system"],
    }));
    const mixed = new SearchIndex(
      [...spaces, row("live", "tab", ego), row("chrome", "bookmark", chrome)],
      mode,
      options,
    );
    assert.deepEqual(
      (await mixed.search("gzt", "space")).map(({ entry }) => entry.spaceId),
      [0, 42],
    );
    const index = new SearchIndex(spaces, mode, options);
    for (const query of ["", "gzt"]) {
      const results = await index.search(query, "all");
      assert.deepEqual(
        results.map(({ entry }) => entry.spaceId),
        [0, 42],
      );
    }
    for (const [query, expected] of [
      ["zwwd", spaces[0]],
      ["design", spaces[1]],
    ] as const) {
      const results = await index.search(query, "tab");
      assert.equal(results.length, 1);
      assert.equal(results[0].entry, expected);
      assert.deepEqual(results[0].titleRanges, []);
      assert.deepEqual(results[0].urlRanges, []);
    }
  });

  test(`${mode} reuses unchanged rows and refreshes an updated entry with the same ID`, async () => {
    let fieldReads = 0;
    const retained: BrowserEntry = {
      ...row("retained", "history", chrome),
      get title() {
        fieldReads++;
        return "stable";
      },
      get url() {
        fieldReads++;
        return "https://example.com/stable";
      },
    };
    const original = { ...row("update", "history", ego), title: "old" };
    const updated = { ...original, title: "new" };
    const index = new SearchIndex([retained, original], mode, options);
    assert.equal((await index.search("old", "all")).length, 1);
    await index.search("stable", "all");
    fieldReads = 0;
    index.replaceSource("history", [updated, retained]);
    assert.equal(fieldReads, 0);
    assert.deepEqual(await index.search("old", "all"), []);
    assert.equal((await index.search("new", "all"))[0].entry, updated);
    assert.equal((await index.search("stable", "all"))[0].entry, retained);
    index.replaceSource("history", []);
    assert.deepEqual(await index.search("", "all"), []);
  });
}
