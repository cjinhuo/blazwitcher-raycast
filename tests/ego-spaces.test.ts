import assert from "node:assert/strict";
import { homedir } from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { linkSpaceTabs, readSpaces } from "../src/browser/ego-spaces";

const cli = path.join(homedir(), ".local/bin/ego-browser");
const pgrep = "/usr/bin/pgrep";

test("Space discovery uses only the read-only list and preserves independent identities", async () => {
  const calls: string[] = [];
  const title = '预算表 "); throw new Error(); //';
  const shared = {
    profileId: "Default",
    name: "Work",
    recentTabTitles: [title],
  };
  const { entries, warnings } = await readSpaces(async (command, args) => {
    calls.push(command);
    if (command === pgrep) {
      assert.deepEqual(args, [
        "-x",
        "-u",
        String(process.getuid!()),
        "ego lite",
      ]);
      return { stdout: "42\n" };
    }
    assert.deepEqual(args.slice(0, 2), ["nodejs", "-e"]);
    let stdout = "";
    await vm.runInNewContext(`(async () => { ${args[2]} })()`, {
      listTaskSpaces: async () => [
        { id: 0, name: "", ownership: "user", recentTabTitles: [] },
        { id: 1, ...shared, ownership: "user", pinned: true },
        { id: 2, ...shared, ownership: "agent" },
      ],
      console: { log: (value: string) => (stdout = value) },
    });
    return { stdout: "Unrelated diagnostics", stderr: `\n${stdout}\n\n` };
  });
  assert.deepEqual(calls, [pgrep, cli]);
  assert.deepEqual(warnings, []);
  assert.deepEqual(
    entries.map((row) => row.id),
    ["space:0", "space:1", "space:2"],
  );
  assert.equal(entries[0].spaceId, 0);
  assert.equal(entries[0].title, "Space #0");
  assert.equal(entries[0].spaceName, "");
  assert.deepEqual(entries[1], {
    browserId: "egolite",
    source: "tab",
    id: "space:1",
    spaceId: 1,
    spaceName: "Work",
    spaceProfileId: "Default",
    spacePinned: true,
    spaceOwnership: "user",
    spaceRecentTitles: [title],
    title: "Work",
    url: "",
  });
  assert.equal(entries[2].tabId, undefined);
  assert.equal(entries[2].spaceOwnership, "agent");
  assert.equal(entries[2].spacePinned, undefined);
});

test("closed browser and failed preflight never invoke ego-browser", async () => {
  for (const code of [1, "EACCES"]) {
    const calls: string[] = [];
    const result = await readSpaces(async (command) => {
      calls.push(command);
      throw Object.assign(new Error(), { code });
    });
    assert.deepEqual(calls, [pgrep]);
    assert.deepEqual(result.entries, []);
    assert.equal(result.warnings.length, code === 1 ? 0 : 1);
  }
});

test("an alternate PATH install works and corrupt IDs cannot replace a valid Space", async () => {
  const calls: string[] = [];
  const { entries, warnings } = await readSpaces(async (command) => {
    calls.push(command);
    if (command === pgrep) return { stdout: "42\n" };
    if (command === cli) throw Object.assign(new Error(), { code: "ENOENT" });
    return {
      stdout:
        "blazwitcher-spaces:" +
        JSON.stringify([
          null,
          { id: -1 },
          { id: "2" },
          { id: Number.MAX_SAFE_INTEGER + 1 },
          {
            id: 2,
            name: "Docs",
            ownership: "private title",
            pinned: "true",
            recentTabTitles: ["One", 7, " ", null, "Two"],
          },
          { id: 2, name: "Duplicate" },
        ]),
    };
  });
  assert.deepEqual(calls, [pgrep, cli, "ego-browser"]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, "Docs");
  assert.equal(entries[0].spaceOwnership, undefined);
  assert.equal(entries[0].spacePinned, undefined);
  assert.deepEqual(entries[0].spaceRecentTitles, ["One", "Two"]);
  assert.equal(warnings.length, 1);
});

test("a failed CLI or invalid payload cannot leak browser output in warnings", async () => {
  for (const failure of ["ENOENT", "ETIMEDOUT", "bad JSON", "bad shape"]) {
    const { entries, warnings } = await readSpaces(async (command) => {
      if (command === pgrep) return { stdout: "42\n" };
      if (failure === "bad JSON")
        return { stdout: "blazwitcher-spaces:private title" };
      if (failure === "bad shape")
        return { stdout: 'blazwitcher-spaces:{"name":"private title"}' };
      throw Object.assign(new Error("private title"), { code: failure });
    });
    assert.deepEqual(entries, []);
    assert.equal(warnings.length, 1);
    assert.doesNotMatch(warnings[0], /private title/);
  }
});

test("Space links use profile, exact names and complete repeated samples without guessing between identical windows", () => {
  const profile = { id: "Default", name: "Work", path: "/test" };
  const tab = (windowId: string, id: string, title: string, name = "") => ({
    id,
    windowId,
    tabId: id,
    title,
    egoWindowName: name,
    browserId: "egolite" as const,
    profile,
    source: "tab" as const,
    url: "https://www.example.org/page",
  });
  const space = (id: number, name: string, ...titles: string[]) => ({
    id: String(id),
    spaceId: id,
    spaceProfileId: "Default",
    spaceName: name,
    spaceRecentTitles: titles,
    title: name,
    url: "",
    source: "tab" as const,
    browserId: "egolite" as const,
  });
  const tabs = [
    tab("1", "7", "https://www.example.org/page"),
    tab("1", "9", "Common"),
    tab("2", "11", "Common"),
    tab("2", "12", "Common"),
    tab("3", "15", "Updated", "Design"),
  ];
  const spaces = [
    space(42, "", "Common", "Common"),
    space(0, "", "Common", "example.org/page"),
    space(7, "Design", "Earlier"),
  ];
  const linked = linkSpaceTabs(tabs, spaces);
  assert.deepEqual(
    linked.tabs.map((t) => t.spaceId),
    [0, 0, 42, 42, 7],
  );
  assert.deepEqual(
    linked.spaces.map((s) => s.spaceTabCount),
    [2, 2, 1],
  );
  assert.deepEqual(linkSpaceTabs(tabs, [space(0, "", "Common")]).tabs, tabs);
  assert.deepEqual(
    linkSpaceTabs(tabs, [spaces[0], space(1, "", "Common", "Common")]).tabs,
    tabs,
  );
  assert.deepEqual(
    linkSpaceTabs(tabs, [{ ...spaces[2], spaceProfileId: "Profile 1" }]).tabs,
    tabs,
  );
  assert.deepEqual(
    linkSpaceTabs(tabs, [space(5, "", "Common", "Missing")]).tabs,
    tabs,
  );
  assert.deepEqual(linkSpaceTabs(tabs, []).tabs, tabs);
});
