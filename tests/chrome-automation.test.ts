import assert from "node:assert/strict";
import test from "node:test";
import {
  chromeExecutableWasReplaced,
  diagnoseChromeAutomationError,
  hasUnlinkedChromeExecutable,
} from "../src/browser/chrome-automation";

const unlinked = "p123\nftxt\nk0\nn/Google Chrome\n";
const linked =
  "p123\nftxt\nk2\nn/Applications/Google Chrome.app/Contents/MacOS/Google Chrome\n";

test("only an unlinked Chrome main executable is restart evidence", () => {
  assert.equal(hasUnlinkedChromeExecutable(unlinked, "123"), true);
  assert.equal(
    hasUnlinkedChromeExecutable(linked.replace("k2", "k0"), "123"),
    true,
  );
  assert.equal(hasUnlinkedChromeExecutable(linked, "123"), false);
  assert.equal(hasUnlinkedChromeExecutable(unlinked, "124"), false);
  assert.equal(
    hasUnlinkedChromeExecutable(unlinked.replace("k0\n", ""), "123"),
    false,
  );
  assert.equal(
    hasUnlinkedChromeExecutable(unlinked.replace("ftxt", "f12"), "123"),
    false,
  );
  // Deleted logging/metrics caches are normal and cannot implicate the executable.
  assert.equal(
    hasUnlinkedChromeExecutable(
      linked + "ftxt\nk0\nn/Library/Preferences/Logging/.plist-cache\n",
      "123",
    ),
    false,
  );
  assert.equal(
    hasUnlinkedChromeExecutable(
      "p123\nftxt\nk0\nn/tmp/cache\nftxt\nk1\nn/Google Chrome\n",
      "123",
    ),
    false,
  );
});

test("diagnosis reads one process and rechecks its presence without caching", async () => {
  const commands: string[] = [];
  const run = async (command: string, args: string[]) => {
    commands.push(command);
    if (command === "/usr/bin/pgrep") return { stdout: "123\n" };
    assert.deepEqual(args, [
      "-a",
      "-p",
      "123",
      "-d",
      "txt",
      "+L1",
      "-F",
      "pfnk",
    ]);
    return { stdout: unlinked };
  };
  assert.equal(await chromeExecutableWasReplaced(run), true);
  assert.equal(await chromeExecutableWasReplaced(run), true);
  assert.deepEqual(
    commands,
    Array(2)
      .fill(["/usr/bin/pgrep", "/usr/sbin/lsof", "/usr/bin/pgrep"])
      .flat(),
  );
});

for (const pids of ["", "123\n456\n", "invalid"])
  test(`ambiguous Chrome processes do not get a restart diagnosis: ${JSON.stringify(pids)}`, async () => {
    assert.equal(
      await chromeExecutableWasReplaced(async (command) => {
        assert.equal(command, "/usr/bin/pgrep");
        return { stdout: pids };
      }),
      false,
    );
  });

test("a Chrome restart during inspection invalidates the diagnosis", async () => {
  let reads = 0;
  assert.equal(
    await chromeExecutableWasReplaced(async (command) => ({
      stdout: command.endsWith("lsof")
        ? unlinked
        : ++reads === 1
          ? "123\n"
          : "456\n",
    })),
    false,
  );
});

test("missing or denied process diagnostics preserve the unknown cause", async () => {
  assert.equal(
    await chromeExecutableWasReplaced(async () => {
      throw new Error("EACCES");
    }),
    false,
  );
});

test("only automation rejection triggers diagnosis; other errors retain their meaning", async () => {
  let inspections = 0;
  const inspect = async () => {
    inspections++;
    return true;
  };
  const timeout = new Error("ETIMEDOUT");
  assert.equal(await diagnoseChromeAutomationError(timeout, inspect), timeout);
  assert.equal(inspections, 0);
  const denied = new Error("private-url -1743");
  const replaced = await diagnoseChromeAutomationError(denied, inspect);
  assert.ok(replaced instanceof Error);
  assert.equal(replaced.message, "CHROME_RESTART_REQUIRED");
  assert.equal(inspections, 1);
  assert.equal(
    await diagnoseChromeAutomationError(denied, async () => false),
    denied,
  );
});
