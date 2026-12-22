import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { FOCUS_TAB_SCRIPT } from "../src/browser/chrome-scripts";
import { describeError } from "../src/browser/chrome";

const bundle = "com.citrolabs.ego.lite";
const label = 'Work "中文"';
const profile = "Default";
const target = { tabId: "72", windowId: "8", label, profile };
function node(AXRole: string, ...AXChildren: object[]) {
  return { AXRole, AXChildren };
}
function card(name = label, account = profile) {
  const button = { ...node("AXButton"), AXEnabled: true };
  const caption = node(
    "AXGroup",
    ...[name, account].map((AXValue) =>
      node("AXGroup", { ...node("AXStaticText"), AXValue }),
    ),
  );
  return node("AXGroup", button, caption);
}

function fixture(
  cards: object[],
  options: {
    trusted?: boolean;
    visible?: boolean;
    ignored?: boolean;
    closed?: boolean;
  } = {},
) {
  const pressed: object[] = [];
  const updates: number[] = [];
  const realWindow = {
    ...node(
      "AXWindow",
      node(
        "AXGroup",
        node("AXWebArea", node("AXScrollArea", card())),
        node(
          "AXScrollArea",
          node("AXGroup", ...cards, node("AXGroup", node("AXButton"))),
        ),
      ),
    ),
    AXSubrole: "AXStandardWindow",
  };
  const access = Object.assign((value: string) => value, {
    AXIsProcessTrusted: () => options.trusted !== false,
    NSRunningApplication: {
      runningApplicationsWithBundleIdentifier: () => ({
        count: 1,
        objectAtIndex: () => ({ processIdentifier: 45 }),
      }),
    },
    AXUIElementCreateApplication: () => ({ AXWindows: [realWindow] }),
    AXUIElementCopyAttributeValue: (
      obj: Record<string, unknown>,
      key: string,
      ref: unknown[],
    ) => {
      if (!(key in obj)) return -1;
      ref[0] = obj[key];
      return 0;
    },
    AXUIElementPerformAction: (button: object, action: string) => {
      assert.equal(action, "AXPress");
      pressed.push(button);
      return 0;
    },
  });
  function window(id: number, ids: number[]) {
    let active = ids[0];
    return {
      id: () => id,
      tabs: () =>
        ids.map((id) => ({ id: () => id, title: () => "Same title" })),
      activeTab: { id: () => active },
      set activeTabIndex(index: number) {
        active = ids[index - 1];
        updates.push(active);
      },
    };
  }
  // Even the old foreground window contains the target tab ID.
  const original = window(5, [71, 72]);
  const destination = window(8, options.closed ? [71] : [71, 72]);
  let polls = 0;
  const app = {
    running: () => true,
    activate: () => {},
    windows: () => [
      options.visible || (pressed.length && !options.ignored && ++polls > 1)
        ? destination
        : original,
    ],
  };
  const context = vm.createContext({
    Application: () => app,
    Ref: () => [],
    delay: () => {},
    $: access,
    ObjC: {
      import: () => {},
      unwrap: (x: unknown) => x,
      castRefToObject: (x: unknown) => x,
    },
  });
  vm.runInContext(FOCUS_TAB_SCRIPT, context);
  return {
    pressed,
    updates,
    run: (id = bundle) => context.run([JSON.stringify(target), id]),
  };
}

test("Space activation waits for the verified window and selects the second identical title by ID", () => {
  const expected = card();
  const test = fixture([card(label, "Other"), card("Other"), expected]);
  assert.equal(test.run(), "72");
  assert.equal(test.pressed.length, 1);
  assert.equal(test.pressed[0], expected.AXChildren[0]);
  assert.deepEqual(test.updates, [72]);
});

test("a visible tab needs no Accessibility access, and Chrome never enters the Space picker", () => {
  const visible = fixture([], { visible: true, trusted: false });
  assert.equal(visible.run(), "72");
  assert.deepEqual(visible.pressed, []);
  const chrome = fixture([card()]);
  assert.throws(
    () => chrome.run("com.google.Chrome"),
    /TARGET_WINDOW_NOT_FOUND/,
  );
  assert.deepEqual(chrome.pressed, []);
});

test("a missing, ambiguous or inaccessible card never presses a web control or creates a new Space", () => {
  for (const cards of [[], [card(), card()], [card(label, "Personal")]]) {
    const test = fixture(cards);
    assert.throws(() => test.run(), /EGO_SPACE_UNAVAILABLE/);
    assert.deepEqual(test.pressed, []);
    assert.deepEqual(test.updates, []);
  }
  const denied = fixture([card()], { trusted: false });
  assert.throws(() => denied.run(), /EGO_ACCESSIBILITY_REQUIRED/);
  assert.match(
    describeError(new Error("EGO_ACCESSIBILITY_REQUIRED"), "egolite"),
    /Accessibility/,
  );
  assert.deepEqual(denied.pressed, []);
});

test("an ignored Space press or closed tab cannot select the same ID in a different window", () => {
  for (const options of [{ ignored: true }, { closed: true }]) {
    const test = fixture([card()], options);
    assert.throws(
      () => test.run(),
      options.ignored ? /EGO_SPACE_NOT_FOCUSED/ : /TAB_NOT_FOUND/,
    );
    assert.equal(test.pressed.length, 1);
    assert.deepEqual(test.updates, []);
  }
});
