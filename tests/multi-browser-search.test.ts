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

for (const mode of ["chrome", "full-url"] as const) {
  test(`${mode} filters by browser before ranking, deduplication and display limits`, async () => {
    const entries = [
      { ...row("default", "tab"), browserId: undefined },
      { ...row("chrome-1", "history", chrome), visitedAt: 500 },
      { ...row("ego-1", "history", ego), visitedAt: 100 },
      row("chrome-2", "bookmark", second),
      row("ego-2", "bookmark", ego, "https://example.com/other"),
    ];
    const index = new SearchIndex(entries, mode, {
      historyDisplayCount: 1,
      bookmarkDisplayCount: 1,
    });
    for (const query of ["", "gzt"]) {
      const chromeOnly = await index.search(query, "all", undefined, "chrome");
      assert.deepEqual(chromeOnly.map((r) => r.entry.id).sort(), [
        "chrome-1",
        "chrome-2",
        "default",
      ]);
      const egoOnly = await index.search(query, "all", undefined, "egolite");
      assert.deepEqual(egoOnly.map((r) => r.entry.id).sort(), [
        "ego-1",
        "ego-2",
      ]);
    }
  });

  test(`${mode} keeps Chrome results with one selected ego lite Space`, async () => {
    const entries = [
      row("chrome-tab", "tab", chrome),
      {
        ...row("chrome-history", "history", chrome),
        url: "https://example.com/history",
      },
      {
        ...row("space-2", "tab", ego, ""),
        spaceId: 2,
        spaceName: "MSK",
      },
      {
        ...row("space-3", "tab", ego, ""),
        spaceId: 3,
        spaceName: "Other",
      },
      {
        ...row("selected-tab", "tab", ego),
        tabId: "91",
        spaceId: 2,
        background: true,
      },
      { ...row("other-tab", "tab", ego), tabId: "92", spaceId: 3 },
      row("ego-tab", "tab", ego),
      row("ego-history", "history", ego),
    ];
    const index = new SearchIndex(entries, mode, options);
    assert.deepEqual(
      (await index.search("", "all", undefined, undefined, 2))
        .map(({ entry }) => entry.id)
        .sort(),
      ["chrome-history", "chrome-tab", "selected-tab", "space-2"],
    );
    assert.deepEqual(
      (await index.search("", "space", undefined, undefined, 2)).map(
        ({ entry }) => entry.id,
      ),
      ["space-2", "selected-tab"],
    );
  });

  test(`${mode} resolves /s #id exactly among duplicate Space names without scanning history`, async () => {
    const spaces = [0, 4, 40].map((spaceId) => ({
      ...row(`space:${spaceId}`, "tab", ego, ""),
      spaceId,
      title: "Workspace",
      spaceRecentTitles: ["#4 identical title"],
    }));
    const active = {
      ...row("active", "tab", ego),
      tabId: "100",
      spaceId: 4,
      title: "#4",
    };
    const history = Array.from({ length: 1000 }, (_, i) =>
      row(String(i), "history", chrome),
    );
    const index = new SearchIndex(
      [...history, ...spaces, active],
      mode,
      options,
    );
    for (const spaceId of [0, 4, 40]) {
      let polls = 0;
      const results = await index.search(` #${spaceId} `, "space", () => {
        polls++;
        return false;
      });
      assert.equal(polls, 1);
      assert.deepEqual(
        results.map((r) => r.entry.id),
        [`space:${spaceId}`, ...(spaceId === 4 ? ["active"] : [])],
      );
      assert.deepEqual(results[0].titleRanges, []);
      assert.deepEqual(results[0].urlRanges, []);
    }
    assert.deepEqual(await index.search("#44", "space"), []);
    assert.deepEqual(
      await index.search("#4", "space", undefined, "chrome"),
      [],
    );
    assert.ok(
      (await index.search("#4", "tab")).some((r) => r.entry.id === "active"),
    );
    index.replaceSource("tab", [spaces[2]]);
    assert.deepEqual(await index.search("#4", "space"), []);
    assert.equal(
      (await index.search("workspace", "space"))[0].entry,
      spaces[2],
    );
  });
}

for (const mode of ["chrome", "full-url"] as const) {
  test(`${mode} applies limits after deduplication even when tab and history arrive last`, async () => {
    const items = [
      row("history-copy", "bookmark", chrome),
      row("free", "bookmark", ego),
      { ...row("slow", "history", chrome), visitedAt: 5 },
      { ...row("already-open", "history", second), visitedAt: 100 },
      {
        ...row("fresh", "history", ego, "https://example.com/other"),
        visitedAt: 10,
      },
      row("open", "tab", second),
    ];
    const index = new SearchIndex([], mode, {
      historyDisplayCount: 1,
      bookmarkDisplayCount: 1,
    });
    for (const source of ["bookmark", "history", "tab"] as const)
      index.replaceSource(
        source,
        items.filter((item) => item.source === source),
      );
    for (const query of ["", "gzt"]) {
      const results = await index.search(query, "all");
      assert.deepEqual(results.map((r) => r.entry.id).sort(), [
        "free",
        "fresh",
        "open",
      ]);
    }
  });
}

test("full-url replaces a weaker duplicate and keeps stable ties when the cap is full", async () => {
  const sameUrl = row("weak", "bookmark", chrome);
  const entries = [
    { ...sameUrl, title: "Using GitHub" },
    { ...row("other", "bookmark", ego), title: "My GitHub" },
    { ...row("last", "bookmark", second), title: "GitHub" },
    { ...sameUrl, title: "GitHub", id: "better" },
    { ...sameUrl, title: "GitHub", id: "tie" },
  ];
  const index = new SearchIndex(entries, "full-url", {
    historyDisplayCount: 1,
    bookmarkDisplayCount: 2,
  });
  const results = await index.search("github", "all");
  assert.deepEqual(
    results.map((r) => r.entry.id),
    ["last", "better"],
  );
  assert.deepEqual(results[1].titleRanges, [[0, 5]]);
});

test("Chrome checks late history blockers, resets the bookmark lookup and reranks unordered replacements", async () => {
  const fresh = { ...row("fresh", "history", chrome), visitedAt: 50 };
  const old = {
    ...row("old", "history", chrome, "https://example.com/old"),
    visitedAt: 20,
  };
  const older = {
    ...row("older", "history", chrome, "https://example.com/older"),
    visitedAt: 10,
  };
  const independent = row("independent", "bookmark", ego, old.url);
  const index = new SearchIndex(
    [
      fresh,
      old,
      older,
      row("blocked", "bookmark", chrome, old.url),
      independent,
    ],
    "chrome",
    { historyDisplayCount: 1, bookmarkDisplayCount: 1 },
  );
  const ids = async (query: string) =>
    (await index.search(query, "all")).map((r) => r.entry.id);
  for (const q of ["", "gzt"])
    assert.deepEqual(await ids(q), ["fresh", "independent"]);
  index.replaceSource("bookmark", [
    row("new-blocker", "bookmark", chrome, older.url),
    independent,
  ]);
  assert.deepEqual(await ids("gzt"), ["fresh", "independent"]);
  index.replaceSource("history", [older, old, fresh]);
  assert.deepEqual(await ids("gzt"), ["fresh", "independent"]);
  index.replaceSource("history", [fresh, old]);
  assert.deepEqual(await ids("gzt"), ["fresh", "new-blocker"]);
});
