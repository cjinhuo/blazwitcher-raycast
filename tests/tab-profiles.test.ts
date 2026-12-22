import assert from "node:assert/strict";
import {
  mkdir,
  mkdtemp,
  rm,
  truncate,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { enrichSessionTabs, parseTabGroups } from "../src/browser/tab-groups";
import type { BrowserEntry, Profile } from "../src/types";

function command(id: number, payload: Buffer) {
  const header = Buffer.alloc(3);
  header.writeUInt16LE(payload.length + 1);
  header[2] = id;
  return Buffer.concat([header, payload]);
}

function move(windowId: number, tabId: number) {
  const payload = Buffer.alloc(8);
  payload.writeInt32LE(windowId);
  payload.writeInt32LE(tabId, 4);
  return command(0, payload);
}

function close(kind: "tab" | "window", id: number) {
  const payload = Buffer.alloc(16);
  payload.writeInt32LE(id);
  return command(kind === "tab" ? 16 : 17, payload);
}

function group(tabId: number, name: string) {
  const token = Buffer.alloc(16, 0xab);
  const metadata = Buffer.alloc(28 + Math.ceil(name.length / 2) * 4);
  metadata.writeUInt32LE(metadata.length - 4);
  token.copy(metadata, 4);
  metadata.writeUInt32LE(name.length, 20);
  metadata.write(name, 24, "utf16le");
  const assignment = Buffer.alloc(32);
  assignment.writeInt32LE(tabId);
  token.copy(assignment, 8);
  assignment[24] = 1;
  return Buffer.concat([command(27, metadata), command(25, assignment)]);
}

function session(...commands: Buffer[]) {
  return Buffer.concat([Buffer.from("SNSS\x03\0\0\0"), ...commands]);
}

async function profile(t: TestContext, id: string, ...files: Buffer[]) {
  const root = await mkdtemp(path.join(tmpdir(), "blaz-session-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = path.join(root, "Sessions");
  await mkdir(dir);
  for (const [i, data] of files.entries()) {
    const file = path.join(dir, `Session_${i}`);
    await writeFile(file, data);
    await utimes(file, 100 + i, 100 + i);
  }
  return { id, path: root, name: id, browserId: "chrome" } satisfies Profile;
}

function tab(windowId: number, tabId: number): BrowserEntry {
  return {
    id: `tab:${tabId}`,
    browserId: "chrome",
    source: "tab",
    title: "Same",
    url: "https://example.com/",
    tabId: String(tabId),
    windowId: String(windowId),
  };
}

test("only exact live pairs receive the profile and group from the same session", async (t) => {
  const first = await profile(
    t,
    "Default",
    session(move(7, 12), group(12, "Docs")),
  );
  const other = await profile(
    t,
    "Profile 1",
    session(move(8, 12), group(12, "Work")),
  );
  const tabs = [tab(7, 12), tab(8, 12), tab(7, 13), tab(9, 12)];
  const enriched = await enrichSessionTabs(
    tabs,
    [first, other, first],
    100_000,
  );
  assert.equal(enriched[0].profile, first);
  assert.equal(enriched[0].tabGroup?.title, "Docs");
  assert.equal(enriched[1].profile, other);
  assert.equal(enriched[1].tabGroup?.title, "Work");
  assert.equal(enriched[2], tabs[2]);
  assert.equal(enriched[3], tabs[3]);
  assert.equal(tabs[0].profile, undefined);
});

test("moves replace previous windows and close commands invalidate tabs and groups", async (t) => {
  const data = session(
    move(8, 12),
    move(7, 13),
    move(9, 14),
    group(12, "Docs"),
    group(13, "Docs"),
    close("tab", 12),
    move(8, 14),
    close("window", 7),
  );
  const p = await profile(t, "Default", data);
  const tabs = [tab(8, 12), tab(7, 13), tab(9, 14), tab(8, 14)];
  const enriched = await enrichSessionTabs(tabs, [p], 1);
  assert.deepEqual(enriched.slice(0, 3), tabs.slice(0, 3));
  assert.equal(enriched[3].profile, p);
  assert.equal(parseTabGroups(data).size, 0);
});

test("ambiguous profiles, other browsers, private and incomplete tabs stay unlabeled", async (t) => {
  const data = session(move(7, 12), group(12, "Docs"));
  const a = await profile(t, "Default", data);
  const b = await profile(t, "Profile 1", session(), data);
  const current = tab(7, 12);
  assert.deepEqual(await enrichSessionTabs([current], [a, b], 1), [current]);
  const [onlyFresh] = await enrichSessionTabs([current], [a, b], 100_001);
  assert.equal(onlyFresh.profile, b);
  const skip: BrowserEntry[] = [
    { ...current, browserId: "egolite" },
    { ...current, incognito: true },
    { ...current, windowId: undefined },
    { ...current, tabId: undefined },
    { ...current, source: "history" },
  ];
  assert.deepEqual(await enrichSessionTabs(skip, [a], 1), skip);
  const ego: Profile = { ...b, browserId: "egolite" };
  const [chromeTab, egoTab] = await enrichSessionTabs(
    [current, skip[0]],
    [a, ego],
    1,
  );
  assert.equal(chromeTab.profile, a);
  assert.equal(egoTab.profile, ego);
});

test("stale, missing, unverified and incomplete sessions cannot supply profile hints", async (t) => {
  const valid = session(move(7, 12));
  const stale = await profile(t, "Default", valid);
  const moved = await profile(t, "Profile 1", valid, session(move(8, 12)));
  const incomplete = await profile(
    t,
    "Profile 2",
    valid,
    Buffer.concat([valid, Buffer.of(1)]),
  );
  const unknown = await profile(
    t,
    "Profile 3",
    valid,
    Buffer.from("SNSS\x04\0\0\0"),
  );
  const missing = await profile(t, "Profile 4");
  const tabs = [tab(7, 12)];
  assert.deepEqual(await enrichSessionTabs(tabs, [stale]), tabs);
  assert.deepEqual(await enrichSessionTabs(tabs, [stale], 100_001), tabs);
  assert.deepEqual(
    await enrichSessionTabs(tabs, [moved, incomplete, unknown, missing], 1),
    tabs,
  );
});

test("an oversized latest session never falls back to older metadata or blocks other profiles", async (t) => {
  const oversized = await profile(
    t,
    "Default",
    session(move(7, 12)),
    session(),
  );
  await truncate(
    path.join(oversized.path, "Sessions", "Session_1"),
    16 * 1024 * 1024 + 1,
  );
  const current = await profile(t, "Profile 1", session(move(8, 13)));
  const tabs = [tab(7, 12), tab(8, 13)];
  const enriched = await enrichSessionTabs(tabs, [oversized, current], 1);
  assert.equal(enriched[0], tabs[0]);
  assert.equal(enriched[1].profile, current);
});

function ints(...numbers: number[]) {
  const bytes = Buffer.alloc(numbers.length * 4);
  numbers.forEach((n, i) => bytes.writeInt32LE(n, i * 4));
  return bytes;
}
function field(value: string, wide = false) {
  const bytes = Buffer.from(value, wide ? "utf16le" : "utf8");
  return Buffer.concat([
    ints(wide ? value.length : bytes.length),
    bytes,
    Buffer.alloc((4 - (bytes.length % 4)) % 4),
  ]);
}
function pickle(cmd: number, ...fields: Buffer[]) {
  const data = Buffer.concat(fields);
  return command(cmd, Buffer.concat([ints(data.length), data]));
}
function spaceWindow(id: number) {
  return Buffer.concat([
    pickle(31, ints(id), field("项目")),
    pickle(34, ints(id), field("ego.space.created_time"), field("123456")),
  ]);
}
function navigation(id: number, index: number, title: string) {
  return pickle(
    6,
    ints(id, index),
    field("https://example.org/" + id),
    field(title, true),
  );
}

test("ego lite restores only the selected navigation of marked background windows and respects moves, closes and live IDs", async (t) => {
  const snapshot = session(
    spaceWindow(1),
    spaceWindow(2),
    spaceWindow(3),
    move(1, 10),
    navigation(10, 0, "Old title"),
    command(7, ints(10, 0)),
    move(1, 11),
    navigation(11, 0, "Already closed in visible window"),
    command(7, ints(11, 0)),
    move(2, 20),
    navigation(20, 0, "Back"),
    navigation(20, 1, "文档 📄"),
    navigation(20, 2, "Forward"),
    command(7, ints(20, 1)),
    command(24, ints(20, 0, 1)),
    group(20, "Design"),
    move(2, 21),
    navigation(21, 0, "Closed tab"),
    command(7, ints(21, 0)),
    close("tab", 21),
    move(3, 30),
    navigation(30, 0, "Closed window"),
    command(7, ints(30, 0)),
    close("window", 3),
    move(4, 40),
    navigation(40, 0, "Not a Space"),
    command(7, ints(40, 0)),
    move(2, 22),
    navigation(22, 0, ""),
    command(7, ints(22, 0)),
    command(2, ints(22, 0)),
    command(2, ints(20, 1)),
    move(2, 23),
    navigation(23, 0, "Moved to visible window"),
    command(7, ints(23, 0)),
    move(1, 23),
    move(2, 24),
    navigation(24, 0, "Moved before flush"),
    command(7, ints(24, 0)),
    move(2, 25),
    navigation(25, 0, "No selected navigation"),
    move(2, 26),
    pickle(6, ints(26, 0, 99999)),
    command(7, ints(26, 0)),
  );
  const chrome = await profile(t, "Default", snapshot);
  const ego = { ...chrome, browserId: "egolite" as const };
  const live = [10, 24, 35].map((id) => ({
    ...tab(1, id),
    browserId: "egolite" as const,
  }));
  const rows = await enrichSessionTabs(live, [ego], 1);
  assert.deepEqual(
    rows.map((r) => r.tabId),
    ["10", "24", "35", "22", "20"],
  );
  assert.equal(rows[0].title, "Same");
  assert.equal(rows[0].egoWindowName, "项目");
  assert.equal(rows[2].egoWindowName, "项目");
  assert.equal(rows[2].profile, ego);
  assert.equal(rows[3].title, rows[3].url);
  assert.equal(rows[4].title, "文档 📄");
  assert.equal(rows[4].tabGroup?.title, "Design");
  assert.equal(rows[4].background, true);
  assert.equal(rows[4].profile, ego);
  assert.deepEqual(await enrichSessionTabs(live, [ego], 100001), live);
  assert.deepEqual(await enrichSessionTabs(live, [chrome], 1), live);
  const broken = await profile(
    t,
    "Default",
    snapshot,
    Buffer.concat([snapshot, Buffer.of(0)]),
  );
  assert.deepEqual(
    await enrichSessionTabs(live, [{ ...broken, browserId: "egolite" }], 1),
    live,
  );
});
