import assert from "node:assert/strict";
import test from "node:test";
import { BrowserService } from "../src/browser/service";
import { browserDefinition } from "../src/browser/registry";
import { StartupPreviewCache } from "../src/browser/preview-cache";
import {
  defaultBrowserOptions,
  type BrowserOptions,
} from "../src/browser/service-types";
import type { BrowserEntry, BrowserId, Profile, Scope } from "../src/types";

const both: BrowserOptions = {
  ...defaultBrowserOptions,
  browsers: { chrome: "all", egolite: "recent" },
};
const profiles = ["Default", "Profile 1"].map((id) => ({
  id,
  name: id,
  path: `/fixture/${id}`,
}));
const tab: BrowserEntry = {
  id: "tab:1",
  tabId: "1",
  source: "tab",
  title: "project",
  url: "https://example.org/project",
};
const space: BrowserEntry = {
  id: "space:0",
  source: "tab",
  spaceId: 0,
  spaceName: "Work",
  title: "Work",
  url: "",
};
function bookmark(profile: Profile): BrowserEntry {
  return {
    id: `bookmark:${profile.id}:1`,
    source: "bookmark",
    title: `Saved ${profile.id}`,
    url: `https://example.org/saved/${profile.id}`,
    profile,
  };
}
const readers = {
  discoverProfiles: async () => ({ profiles, defaultId: "Profile 1" }),
  readTabs: async () => ({ running: true, tabs: [tab] }),
  readBookmarks: async (profile: Profile) => ({
    entries: [bookmark(profile)],
    warnings: [],
  }),
  readHistory: async () => [],
};
const search = async (service: BrowserService, scope: Scope = "all") =>
  (
    await service.search({
      requestId: 1,
      query: "",
      offset: 0,
      scope,
      version: service.snapshot().version,
    })
  ).results.map((result) => result.entry);

function gate() {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { pending, release };
}
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));
function cacheFixture() {
  const store = new Map<string, string>();
  const cache = new StartupPreviewCache({
    get: (key) => store.get(key),
    set: (key, value) => store.set(key, value),
    remove: (key) => store.delete(key),
    clear: () => store.clear(),
  });
  return { cache, store };
}

test("discover each browser once, select profiles independently and retain colliding native IDs", async () => {
  const roots: string[] = [];
  const known: [BrowserId | undefined, number][] = [];
  const service = new BrowserService(() => {}, {
    ...readers,
    discoverProfiles: async (root) => {
      roots.push(root!);
      return readers.discoverProfiles();
    },
    readTabs: async (_incognito, found, browserId) => {
      known.push([browserId, found!.length]);
      return {
        running: true,
        tabs: [
          { ...tab, id: browserId === "egolite" ? "egolite:tab:1" : tab.id },
        ],
      };
    },
  });
  await service.configure(both);
  assert.deepEqual(roots, [
    browserDefinition("chrome").root,
    browserDefinition("egolite").root,
  ]);
  assert.deepEqual(known, [
    ["chrome", 2],
    ["egolite", 2],
  ]);
  assert.deepEqual(
    service.snapshot().profiles.map((p) => [p.browserId, p.id]),
    [
      ["chrome", "Default"],
      ["chrome", "Profile 1"],
      ["egolite", "Default"],
      ["egolite", "Profile 1"],
    ],
  );
  const tabs = await search(service, "tab");
  assert.deepEqual(
    tabs.map((t) => t.id),
    ["tab:1", "egolite:tab:1"],
  );
  assert.ok(tabs.every((t) => !t.profile));
  const rows = await search(service, "bookmark");
  assert.deepEqual(
    rows.map((r) => r.id),
    [
      "bookmark:Default:1",
      "bookmark:Profile 1:1",
      "egolite:bookmark:Profile 1:1",
    ],
  );
  assert.ok(
    rows.every((r) => r.browserId && r.profile?.browserId === r.browserId),
  );
  await service.configure({
    ...both,
    browsers: { egolite: ["Default", "Default", "Profile 4"] },
  });
  assert.equal(service.snapshot().profiles.length, 2);
  assert.deepEqual(
    (await search(service, "bookmark")).map((row) => row.id),
    ["egolite:bookmark:Default:1"],
  );
  assert.match(
    service.snapshot().states.bookmark.warnings[0],
    /ego lite.*unavailable/,
  );
});

test("history is capped globally after merging by recency across browsers and profiles", async () => {
  const service = new BrowserService(() => {}, {
    ...readers,
    readHistory: async (profile, limit) => {
      assert.equal(limit, 2);
      const visitedAt =
        profile.browserId === "egolite" ? 4 : profile.id === "Default" ? 3 : 1;
      return [
        {
          ...bookmark(profile),
          id: `history:${profile.id}:1`,
          source: "history",
          visitedAt,
        },
      ];
    },
  });
  await service.configure({ ...both, scope: "history", historyLimit: 2 });
  assert.equal(service.snapshot().states.history.count, 2);
  assert.deepEqual(
    (await search(service)).map((e) => [e.id, e.visitedAt]),
    [
      ["egolite:history:Profile 1:1", 4],
      ["history:Default:1", 3],
    ],
  );
});

test("slow automation never hides the first usable ego lite or dual-browser file results", async () => {
  for (const browsers of [both.browsers, { egolite: "all" } as const]) {
    const block = gate();
    const service = new BrowserService(() => {}, {
      ...readers,
      readTabs: async () => {
        await block.pending;
        return readers.readTabs();
      },
    });
    const loading = service.configure({ ...both, browsers });
    try {
      await settle();
      assert.equal(service.snapshot().states.tab.loading, true);
      const results = await search(service);
      assert.ok(results.length);
      assert.equal(results[0].source, "bookmark");
    } finally {
      block.release();
      await loading;
    }
  }
});

test("ego lite live tabs and Space 0 arrive independently in either order", async () => {
  for (const slow of ["space", "tab"]) {
    const block = gate();
    const service = new BrowserService(() => {}, {
      ...readers,
      readTabs: async () => {
        if (slow === "tab") await block.pending;
        return readers.readTabs();
      },
      readSpaces: async () => {
        if (slow === "space") await block.pending;
        return { entries: [space], warnings: [] };
      },
    });
    const loading = service.configure({
      ...both,
      browsers: { egolite: "recent" },
      scope: "tab",
    });
    try {
      await settle();
      assert.equal(service.snapshot().states.tab.loading, true);
      assert.deepEqual(
        (await search(service)).map((r) => r.id),
        [slow === "space" ? "egolite:tab:1" : "egolite:space:0"],
      );
    } finally {
      block.release();
      await loading;
    }
    assert.equal(service.snapshot().states.tab.loading, false);
    assert.deepEqual((await search(service)).map((r) => r.id).sort(), [
      "egolite:space:0",
      "egolite:tab:1",
    ]);
  }
});

test("retry only the failed automation reader while retaining live Spaces, Chrome and files", async () => {
  const calls = { chrome: 0, egolite: 0, spaces: 0, bookmarks: 0 };
  const service = new BrowserService(() => {}, {
    ...readers,
    readTabs: async (_include, _profiles, browserId = "chrome") => {
      if (++calls[browserId] === 1 && browserId === "egolite")
        throw new Error("-1743");
      return readers.readTabs();
    },
    readSpaces: async () => {
      calls.spaces++;
      return { entries: [space], warnings: [] };
    },
    readBookmarks: async (profile) => {
      calls.bookmarks++;
      return readers.readBookmarks(profile);
    },
  });
  await service.configure(both);
  assert.match(
    service.snapshot().tabWarnings?.egolite?.[0] ?? "",
    /ego lite.*Raycast/,
  );
  assert.equal(service.snapshot().states.tab.count, 2);
  await service.recheckTabs();
  assert.deepEqual(calls, { chrome: 1, egolite: 2, spaces: 1, bookmarks: 3 });
  assert.equal(service.snapshot().states.tab.count, 3);
  assert.deepEqual(service.snapshot().states.tab.warnings, []);
});

test("superseded tab retries, profile discovery and Space reads cannot repopulate an old selection", async () => {
  const block = gate();
  let call = 0;
  const service = new BrowserService(() => {}, {
    ...readers,
    discoverProfiles: async (root) => {
      if (root === browserDefinition("egolite").root) await block.pending;
      return readers.discoverProfiles();
    },
    readSpaces: async () => {
      await block.pending;
      return { entries: [space], warnings: [] };
    },
    readTabs: async () => {
      const attempt = ++call;
      if (attempt === 2) await block.pending;
      return { running: true, tabs: [{ ...tab, id: `tab:${attempt}` }] };
    },
  });
  const old = service.configure(both);
  await settle();
  const stale = service.recheckTabs("chrome");
  await service.recheckTabs("chrome");
  assert.deepEqual(
    (await search(service, "tab")).map((r) => r.id),
    ["tab:3"],
  );
  await service.configure({ ...both, browsers: { chrome: "recent" } });
  const snapshot = service.snapshot();
  block.release();
  await Promise.all([stale, old]);
  assert.deepEqual(service.snapshot(), snapshot);
  assert.deepEqual(
    (await search(service, "tab")).map((r) => r.id),
    ["tab:4"],
  );
});

test("clearing scoped v3 previews preserves another browser's live data and blocks late cache writes", async () => {
  const { cache, store } = cacheFixture();
  for (const browserId of ["chrome", "egolite"] as const) {
    const profile = { ...profiles[1], browserId };
    cache.write("bookmark", profile, [
      { ...bookmark(profile), title: `${browserId} preview` },
    ]);
    assert.equal(
      cache.read("bookmark", profile, 1)?.[0].title,
      `${browserId} preview`,
    );
  }
  assert.equal(store.size, 2);
  const block = gate();
  const service = new BrowserService(
    () => {},
    {
      ...readers,
      readBookmarks: async (profile) => {
        if (profile.browserId === "egolite") await block.pending;
        return readers.readBookmarks(profile);
      },
    },
    cache,
  );
  const loading = service.configure({
    ...both,
    browsers: { chrome: "recent", egolite: "recent" },
    scope: "bookmark",
  });
  try {
    await settle();
    assert.ok(service.snapshot().states.bookmark.cached);
    assert.equal(service.clearPreviewCache(), true);
    assert.deepEqual(
      (await search(service)).map((r) => [r.browserId, r.title]),
      [["chrome", "Saved Profile 1"]],
    );
  } finally {
    block.release();
    await loading;
  }
  assert.equal(store.size, 0);
  assert.equal(service.snapshot().states.bookmark.count, 2);
});

test("cache byte budget excludes private and foreign records even for a shared profile id", () => {
  const { cache, store } = cacheFixture();
  const profile = { ...profiles[0], browserId: "egolite" as const };
  const valid = bookmark(profile);
  cache.write(
    "bookmark",
    profile,
    [
      { ...valid, incognito: true, title: "private" },
      { ...valid, browserId: "chrome", title: "other" },
      { ...valid, title: "过长".repeat(500) },
      { ...valid, id: "egolite:bookmark:Default:1" },
    ],
    300,
  );
  const raw = [...store.values()][0];
  assert.equal(JSON.parse(raw).version, 3);
  assert.ok(Buffer.byteLength(raw) <= 300);
  assert.deepEqual(
    cache.read("bookmark", profile, 100)?.map((r) => [r.id, r.title]),
    [["egolite:bookmark:Default:1", valid.title]],
  );
});

test("first profile is searchable before slow second profiles and at most two history reads overlap", async () => {
  const block = gate();
  const active = new Set<BrowserId>();
  let overlapping = false;
  let peak = 0;
  const service = new BrowserService(() => {}, {
    ...readers,
    readHistory: async (profile) => {
      const browser = profile.browserId!;
      if (active.has(browser)) overlapping = true;
      active.add(browser);
      peak = Math.max(peak, active.size);
      if (profile.id === "Profile 1") await block.pending;
      else await settle();
      active.delete(browser);
      return [
        {
          ...bookmark(profile),
          source: "history",
          id: `history:${profile.id}:1`,
          visitedAt: Date.now(),
        },
      ];
    },
  });
  const loading = service.configure({
    ...both,
    scope: "history",
    browsers: { chrome: "all", egolite: "all" },
  });
  try {
    await settle();
    await settle();
    const state = service.snapshot();
    assert.equal(state.states.history.loading, true);
    const page = await service.search({
      requestId: 1,
      query: "Saved",
      version: state.version,
      scope: "all",
      offset: 0,
    });
    assert.ok(page.results.length);
    assert.ok(page.results.every((r) => r.entry.profile?.id === "Default"));
  } finally {
    block.release();
    await loading;
  }
  assert.equal(overlapping, false);
  assert.equal(peak, 2);
  assert.equal(service.snapshot().states.history.count, 4);
});

test("a failed ego lite directory read preserves automation and the other browser's file results", async () => {
  const service = new BrowserService(() => {}, {
    ...readers,
    discoverProfiles: async (root) => {
      if (root === browserDefinition("egolite").root)
        throw new Error("EACCES private-path");
      return readers.discoverProfiles();
    },
  });
  await service.configure(both);
  const { states } = service.snapshot();
  assert.equal(states.tab.count, 2);
  assert.equal(states.bookmark.count, 2);
  assert.equal(states.history.loading, false);
  assert.match(states.bookmark.warnings[0], /ego lite.*Raycast/);
  assert.doesNotMatch(states.bookmark.warnings[0], /private-path/);
  assert.ok(
    (await search(service, "bookmark")).every(
      (row) => row.browserId === "chrome",
    ),
  );
});

test("only confirmed Chrome profile tabs are filtered, including on retry; ego lite Spaces keep all profiles", async () => {
  let denied = false;
  const service = new BrowserService(() => {}, {
    ...readers,
    discoverProfiles: async () => {
      if (denied) throw new Error("EACCES");
      return readers.discoverProfiles();
    },
    readTabs: async () => ({
      running: true,
      tabs: [
        { ...tab, id: "tab:1", profile: profiles[0] },
        { ...tab, id: "tab:2", profile: profiles[1] },
        { ...tab, id: "tab:3" },
        { ...tab, id: "tab:4", incognito: true, profile: profiles[0] },
      ],
    }),
    readSpaces: async () => ({ entries: [space], warnings: [] }),
  });
  await service.configure({
    ...both,
    scope: "tab",
    browsers: { chrome: "recent", egolite: ["Default"] },
    includeIncognito: true,
  });
  const ids = async () => (await search(service)).map((r) => r.id).sort();
  const expected = [
    "egolite:space:0",
    "egolite:tab:1",
    "egolite:tab:2",
    "egolite:tab:3",
    "egolite:tab:4",
    "tab:2",
    "tab:3",
    "tab:4",
  ];
  assert.deepEqual(await ids(), expected);
  assert.deepEqual(
    service.listSpaces().map((entry) => [entry.spaceId, entry.spaceName]),
    [[0, "Work"]],
  );
  const privateRows = (await search(service)).filter((row) => row.incognito);
  assert.equal(privateRows.length, 2);
  assert.ok(privateRows.every((row) => !row.profile && !row.tabGroup));
  await service.recheckTabs("chrome");
  assert.deepEqual(await ids(), expected);
  await service.configure({
    ...both,
    scope: "tab",
    browsers: { chrome: ["Default"] },
  });
  assert.deepEqual(await ids(), ["tab:1", "tab:3"]);
  denied = true;
  await service.refresh();
  assert.deepEqual(await ids(), ["tab:1", "tab:2", "tab:3"]);
});

test("a missing Chrome profile never silently substitutes the only remaining profile", async () => {
  const service = new BrowserService(() => {}, {
    ...readers,
    discoverProfiles: async () => ({
      profiles: [profiles[0]],
      defaultId: "Default",
    }),
  });
  await service.configure({ ...both, browsers: { chrome: ["Profile 1"] } });
  assert.equal((await search(service)).length, 0);
  assert.match(
    service.snapshot().states.bookmark.warnings[0],
    /No matching profile/,
  );
});

test("an empty Space warning and its targeted retry do not invalidate live tabs", async () => {
  const block = gate();
  let tabCalls = 0;
  let spaceCalls = 0;
  const service = new BrowserService(() => {}, {
    ...readers,
    readTabs: async () => {
      tabCalls++;
      return readers.readTabs();
    },
    readSpaces: async () => {
      if (++spaceCalls > 1) return { entries: [], warnings: [] };
      await block.pending;
      return { entries: [], warnings: ["Could not read Spaces."] };
    },
  });
  const loading = service.configure({
    ...both,
    scope: "tab",
    browsers: { egolite: "recent" },
  });
  await settle();
  const [row] = await search(service);
  const ref = { id: row.id, requestId: 1, version: service.snapshot().version };
  block.release();
  await loading;
  assert.equal(service.entry(ref), row);
  assert.equal(service.snapshot().states.tab.loading, false);
  assert.match(service.snapshot().states.tab.warnings[0], /ego lite.*Spaces/);
  await service.recheckTabs("egolite");
  assert.equal(tabCalls, 1);
  assert.equal(spaceCalls, 2);
  assert.deepEqual(service.snapshot().states.tab.warnings, []);
  assert.equal(service.entry(ref), row);
});

test("progressive results share a data epoch until configuration, refresh or cache clear", async () => {
  const published: (number | undefined)[] = [];
  const service = new BrowserService(
    (state) => published.push(state.dataEpoch),
    readers,
  );
  await service.configure(both);
  assert.ok(published.length > 1);
  assert.equal(new Set(published).size, 1);
  const initial = service.snapshot().dataEpoch!;
  assert.ok(initial > 0);
  await service.recheckTabs("egolite");
  assert.equal(service.snapshot().dataEpoch, initial);
  await service.refresh();
  const refreshed = service.snapshot().dataEpoch!;
  assert.ok(refreshed > initial);
  service.clearPreviewCache();
  const cleared = service.snapshot().dataEpoch!;
  assert.ok(cleared > refreshed);
  assert.equal(published.at(-1), cleared);
  await service.configure(defaultBrowserOptions, "Default");
  const chrome = service.snapshot().dataEpoch!;
  assert.ok(chrome > cleared);
  await service.configure(defaultBrowserOptions, "Profile 1");
  const profile = service.snapshot().dataEpoch!;
  assert.ok(profile > chrome);
  await service.configure({
    ...defaultBrowserOptions,
    historyDisplayCount: 20,
  });
  assert.ok(service.snapshot().dataEpoch! > profile);
});

test("switching browser filters reuses loaded data without reusing results from another browser", async () => {
  for (const searchStrategy of ["chrome", "full-url"] as const) {
    let reads = 0;
    const service = new BrowserService(() => {}, {
      ...readers,
      readBookmarks: async (profile) => {
        reads++;
        return readers.readBookmarks(profile);
      },
      readSpaces: async () => ({ entries: [space], warnings: [] }),
    });
    await service.configure({
      ...both,
      searchStrategy,
      bookmarkDisplayCount: 1,
    });
    const version = service.snapshot().version;
    let requestId = 0;
    const run = (
      browserId?: BrowserId,
      scope: "bookmark" | "space" = "bookmark",
    ) =>
      service.search({
        requestId: ++requestId,
        query: "",
        offset: 0,
        scope,
        version,
        browserId,
      });
    const chrome = await run("chrome");
    assert.equal(chrome.total, 1);
    assert.equal(chrome.results[0].entry.browserId, "chrome");
    const ego = await run("egolite");
    assert.equal(ego.total, 1);
    assert.equal(ego.results[0].entry.browserId, "egolite");
    assert.throws(() =>
      service.entry({
        requestId: chrome.requestId,
        version,
        id: chrome.results[0].entry.id,
      }),
    );
    assert.equal((await run("chrome", "space")).total, 0);
    assert.deepEqual(
      (await run(undefined, "space")).results
        .map(({ entry }) => entry.id)
        .sort(),
      ["egolite:space:0", "egolite:tab:1"],
    );
    const exact = await service.search({
      requestId: ++requestId,
      query: "#0",
      scope: "space",
      offset: 0,
      version,
    });
    assert.deepEqual(
      exact.results.map(({ entry }) => entry.id),
      ["egolite:space:0"],
    );
    assert.equal(reads, 3);
  }
});

test("Chrome keeps a short tab-first startup window, then exposes files even if Automation is blocked", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const block = gate();
  const service = new BrowserService(() => {}, {
    ...readers,
    readTabs: async () => {
      await block.pending;
      return readers.readTabs();
    },
  });
  const pending = service.configure(defaultBrowserOptions);
  try {
    await settle();
    assert.deepEqual(await search(service), []);
    assert.equal((await search(service, "bookmark")).length, 1);
    const before = service.snapshot().version;
    t.mock.timers.tick(250);
    assert.ok(service.snapshot().version > before);
    assert.equal((await search(service))[0].source, "bookmark");
  } finally {
    block.release();
    await pending;
  }
  assert.equal((await search(service))[0].source, "tab");
});

test("refresh and cache clears invalidate in-flight actions even before replacement results arrive", async () => {
  const block = gate();
  let reads = 0;
  const service = new BrowserService(() => {}, {
    ...readers,
    readTabs: async () => {
      if (++reads > 1) await block.pending;
      return readers.readTabs();
    },
  });
  await service.configure({ ...defaultBrowserOptions, scope: "tab" });
  const getRef = async () => ({
    id: (await search(service))[0].id,
    version: service.snapshot().version,
    requestId: 1,
  });
  const saved = await getRef();
  service.clearPreviewCache();
  assert.throws(() => service.entry(saved));
  const ref = await getRef();
  const pending = service.refresh();
  try {
    assert.throws(() => service.entry(ref));
    assert.deepEqual(await search(service), []);
  } finally {
    block.release();
    await pending;
  }
});

test("a retry during profile discovery cannot expose tabs excluded by the selected profile", async () => {
  const block = gate();
  let tabReads = 0;
  const service = new BrowserService(() => {}, {
    ...readers,
    discoverProfiles: async () => {
      await block.pending;
      return readers.discoverProfiles();
    },
    readTabs: async () => {
      tabReads++;
      return { running: true, tabs: [{ ...tab, profile: profiles[1] }] };
    },
  });
  const pending = service.configure({
    ...both,
    scope: "tab",
    browsers: { chrome: ["Default"] },
  });
  const retry = service.recheckTabs("chrome");
  await settle();
  try {
    assert.equal(tabReads, 0);
  } finally {
    block.release();
    await Promise.all([pending, retry]);
  }
  assert.equal(tabReads, 1);
  assert.deepEqual(await search(service), []);
});

test("live profiles replace their own previews while the next profile is loading", async () => {
  const { store, cache } = cacheFixture();
  for (const profile of profiles) {
    cache.write("bookmark", profile, [
      { ...bookmark(profile), title: "cached " + profile.id },
    ]);
  }
  const block = gate();
  const service = new BrowserService(
    () => {},
    {
      ...readers,
      readBookmarks: async (profile) => {
        if (profile.id === "Profile 1") await block.pending;
        return readers.readBookmarks(profile);
      },
    },
    cache,
  );
  const pending = service.configure({
    ...both,
    scope: "bookmark",
    browsers: { chrome: "all" },
  });
  try {
    await settle();
    assert.deepEqual(
      (await search(service)).map((row) => row.title),
      ["Saved Default", "cached Profile 1"],
    );
    assert.equal(service.snapshot().states.bookmark.cached, true);
    service.clearPreviewCache();
    assert.deepEqual(
      (await search(service)).map((row) => row.title),
      ["Saved Default"],
    );
    assert.equal(service.snapshot().states.bookmark.cached, false);
  } finally {
    block.release();
    await pending;
  }
  assert.equal(store.size, 0);
  assert.equal((await search(service)).length, 2);
});

test("refreshing every live source after a partial failure preserves files and isolates browser status", async () => {
  let bookmarks = 0;
  let spaces = 0;
  const tabs = { chrome: 0, egolite: 0 };
  const service = new BrowserService(() => {}, {
    ...readers,
    readTabs: async (_incognito, _profiles, browserId = "chrome") => {
      const round = ++tabs[browserId];
      return { running: true, tabs: [{ ...tab, title: String(round) }] };
    },
    readSpaces: async () =>
      ++spaces === 1
        ? { entries: [], warnings: ["Spaces unavailable."] }
        : { entries: [space], warnings: [] },
    readBookmarks: async (profile) => {
      bookmarks++;
      return readers.readBookmarks(profile);
    },
  });
  await service.configure(both);
  const before = service.snapshot().browserStates!;
  assert.deepEqual(before.chrome!.tab.warnings, []);
  assert.match(before.egolite!.tab.warnings[0], /Spaces unavailable/);
  await service.recheckTabs(undefined, true);
  const after = service.snapshot().browserStates!;
  assert.deepEqual(after.egolite!.tab.warnings, []);
  assert.deepEqual(tabs, { chrome: 2, egolite: 2 });
  assert.equal(after.chrome!.tab.count, 1);
  assert.equal(after.egolite!.tab.count, 2);
  assert.equal(bookmarks, 3);
  assert.equal((await search(service, "bookmark")).length, 3);
});

test("large history reads recover after one browser fails and retain the newest global records", async () => {
  const calls: string[] = [];
  let active = 0;
  let peak = 0;
  const service = new BrowserService(() => {}, {
    ...readers,
    readHistory: async (profile) => {
      calls.push(profile.browserId!);
      peak = Math.max(peak, ++active);
      await settle();
      active--;
      if (profile.browserId === "chrome") throw new Error("EACCES");
      return [
        {
          ...bookmark(profile),
          id: "history:Profile 1:1",
          source: "history",
          visitedAt: Date.now(),
        },
      ];
    },
  });
  await service.configure({ ...both, scope: "history", historyLimit: 20000 });
  assert.equal(peak, 1);
  assert.deepEqual(calls, ["chrome", "egolite", "chrome"]);
  const { browserStates } = service.snapshot();
  assert.equal(browserStates!.chrome!.history.warnings.length, 2);
  assert.equal(browserStates!.egolite!.history.warnings.length, 0);
  assert.equal((await search(service))[0].browserId, "egolite");
});

test("an obsolete large history read cannot delay or overwrite a new browser selection", async () => {
  const blocked = gate();
  const service = new BrowserService(() => {}, {
    ...readers,
    readHistory: async (profile) => {
      if (profile.browserId === "chrome") await blocked.pending;
      return [
        {
          ...bookmark(profile),
          id: "history:Profile 1:1",
          source: "history",
          visitedAt: Date.now(),
        },
      ];
    },
  });
  const options = { ...both, scope: "history" as const, historyLimit: 20000 };
  const pending = service.configure(options);
  await settle();
  const fresh = service.configure({ ...options, browsers: { egolite: "all" } });
  try {
    await settle();
    assert.equal(service.snapshot().states.history.loading, false);
    assert.equal((await search(service)).length, 2);
  } finally {
    blocked.release();
    await Promise.all([pending, fresh]);
  }
  assert.ok(
    (await search(service)).every((row) => row.browserId === "egolite"),
  );
});

test("startup cache discards malformed records, duplicated identities and private metadata", () => {
  const { store, cache } = cacheFixture();
  const profile = profiles[0];
  cache.write("bookmark", profile, [bookmark(profile)]);
  const [[key, raw]] = store;
  const valid = JSON.parse(raw);
  const [row] = valid.entries;
  for (const invalid of [
    { ...valid, savedAt: String(valid.savedAt) },
    { ...valid, entries: [row, row] },
    { ...valid, entries: [{ ...row, browserId: "egolite" }] },
    { ...valid, entries: [{ ...row, incognito: true }] },
    { ...valid, entries: [{ ...row, spaceId: 0 }] },
    { ...valid, entries: [{ ...row, title: "x".repeat(48 * 1024) }] },
  ]) {
    store.set(key, JSON.stringify(invalid));
    assert.equal(cache.read("bookmark", profile, 100), undefined);
    assert.equal(store.has(key), false);
  }
});

test("merging equal timestamps preserves browser, profile and native order regardless of completion order", async () => {
  for (const slower of ["chrome", "egolite"]) {
    const service = new BrowserService(() => {}, {
      ...readers,
      readHistory: async (profile) => {
        if (profile.browserId === slower) await settle();
        return [10, 20, 10].map((visitedAt, i) => ({
          ...bookmark(profile),
          id: `history:${profile.id}:${i}`,
          source: "history" as const,
          url: `https://example.org/record/${i}`,
          visitedAt,
        }));
      },
    });
    await service.configure({
      ...both,
      browsers: { chrome: "all", egolite: "all" },
      scope: "history",
      historyLimit: 7,
    });
    assert.deepEqual(
      (await search(service)).map((row) => row.id),
      [
        "history:Default:1",
        "history:Profile 1:1",
        "egolite:history:Default:1",
        "egolite:history:Profile 1:1",
        "history:Default:0",
        "history:Default:2",
        "history:Profile 1:0",
      ],
    );
  }
});

test("Space 0 combines only its tabs with Chrome and refresh drops stale assignments", async () => {
  let next = 0;
  const service = new BrowserService(() => {}, {
    ...readers,
    readTabs: async (_private, _profiles, browserId) => ({
      running: true,
      tabs:
        browserId === "chrome"
          ? [tab]
          : [
              {
                ...tab,
                egoWindowName: "Work",
                windowId: "1",
                profile: profiles[0],
                background: true,
              },
              {
                ...tab,
                id: "tab:2",
                tabId: "2",
                egoWindowName: "Other",
                windowId: "2",
                profile: profiles[0],
              },
            ],
    }),
    readSpaces: async () => ({
      entries: [
        {
          ...space,
          id: `space:${next}`,
          spaceId: next,
          spaceProfileId: "Default",
        },
        {
          ...space,
          id: "space:9",
          spaceId: 9,
          spaceProfileId: "Default",
          spaceName: "Other",
        },
      ],
      warnings: [],
    }),
  });
  await service.configure(both);
  const results = async (spaceId: number) =>
    (
      await service.search({
        requestId: spaceId + 1,
        version: service.snapshot().version,
        scope: "all",
        spaceId,
        query: "project",
        offset: 0,
      })
    ).results
      .map(({ entry }) => entry.id)
      .sort();
  assert.deepEqual(await results(0), ["egolite:tab:1", "tab:1"]);
  assert.deepEqual(
    service.listSpaces().map((e) => e.spaceTabCount),
    [1, 1],
  );
  next = 6;
  await service.recheckTabs("egolite", true);
  assert.deepEqual(await results(0), ["tab:1"]);
  assert.deepEqual(await results(6), ["egolite:tab:1", "tab:1"]);
  assert.deepEqual(await results(9), ["egolite:tab:2", "tab:1"]);
  service.pause();
});
