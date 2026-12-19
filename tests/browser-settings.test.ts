import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { before, test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { createElement, type ReactNode } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { browserDefinition } from "../src/browser/registry";
import { readBrowserSelection } from "../src/browser/selection";
import type { BrowserId, BrowserSelection } from "../src/types";

type HostProps = Record<string, unknown> & { children?: ReactNode };
const host = (name: string) => (props: HostProps) =>
  createElement(name, props, props.children);

export const Form = Object.assign(
  (props: HostProps) =>
    createElement("form", props, props.children, props.actions as ReactNode),
  {
    Description: host("description"),
    Dropdown: Object.assign(host("dropdown"), { Item: host("dropdown-item") }),
    TagPicker: Object.assign(host("picker"), { Item: host("picker-item") }),
  },
);
export const Action = { SubmitForm: host("submit") };
export const ActionPanel = host("action-panel");
export const Icon = {
  Checkmark: "check",
  Person: "person",
  Warning: "warning",
};
let pops = 0;
export const useNavigation = () => ({ pop: () => pops++ });

// Identical display names and overlapping IDs must not mix selections.
const discoveries: BrowserId[] = [];
export async function discoverProfiles(root: string) {
  const browser =
    root === browserDefinition("chrome").root ? "chrome" : "egolite";
  discoveries.push(browser);
  const ids = ["Default", browser === "chrome" ? "Profile 1" : "Profile 2"];
  return {
    profiles: ids.map((id) => ({
      id,
      name: "Work",
      path: `/fixture/${browser}/${id}`,
    })),
    defaultId: ids[0],
  };
}

let BrowserSettings: typeof import("../src/components/browser-settings").BrowserSettings;
before(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        specifier === "@raycast/api" ||
        (specifier === "../browser/profiles" &&
          context.parentURL?.includes("/components/browser-settings"))
      )
        return { url: pathToFileURL(__filename).href, shortCircuit: true };
      return nextResolve(specifier, context);
    },
  });
  try {
    ({ BrowserSettings } = await import("../src/components/browser-settings"));
  } finally {
    hooks.deregister();
  }
});

async function mount(
  t: TestContext,
  selection?: BrowserSelection,
  recovery = false,
) {
  discoveries.length = 0;
  pops = 0;
  const saved: BrowserSelection[] = [];
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      createElement(BrowserSettings, {
        selection,
        recovery,
        onSave: async (value) => {
          saved.push(readBrowserSelection(JSON.stringify(value))!);
        },
      }),
    );
  });
  t.after(async () => act(async () => renderer.unmount()));
  function field(id: string) {
    const control = renderer.root
      .findAllByType(id.endsWith("Profiles") ? Form.TagPicker : Form.Dropdown)
      .find((item) => item.props.id === id);
    assert.ok(control);
    return control;
  }
  return {
    saved,
    field,
    pickers: () => renderer.root.findAllByType(Form.TagPicker),
    change: async (id: string, value: string | string[]) =>
      act(async () => field(id).props.onChange(value)),
    submit: async () =>
      act(async () =>
        renderer.root.findByType(Action.SubmitForm).props.onSubmit(),
      ),
    submitTwice: async () =>
      act(async () => {
        const save = renderer.root.findByType(Action.SubmitForm).props.onSubmit;
        await Promise.all([save(), save()]);
      }),
    error: () =>
      renderer.root
        .findAllByType(Form.Description)
        .find((item) => item.props.title === "Check Your Selection")?.props
        .text,
  };
}

test("defaults to recent Chrome, prevents an empty browser selection and saves ego lite alone", async (t) => {
  const ui = await mount(t);
  assert.equal(ui.field("chrome").props.value, "recent");
  assert.equal(ui.field("egolite").props.value, "off");
  await ui.change("chrome", "off");
  await ui.submit();
  assert.match(ui.error(), /at least one browser/);
  assert.deepEqual(ui.saved, []);
  assert.equal(pops, 0);

  await ui.change("egolite", "all");
  assert.equal(ui.error(), undefined);
  await ui.submit();
  assert.deepEqual(ui.saved, [{ egolite: "all" }]);
  assert.deepEqual(discoveries, []);
  assert.equal(pops, 1);
});

test("validates each profile picker and round-trips separate multi-profile choices", async (t) => {
  const ui = await mount(t);
  await ui.change("chrome", "custom");
  await ui.change("egolite", "custom");
  assert.deepEqual(discoveries, ["chrome", "egolite"]);
  assert.deepEqual(
    ui
      .pickers()
      .map((picker) =>
        picker
          .findAllByType(Form.TagPicker.Item)
          .map((item) => item.props.title),
      ),
    [
      ["Work · Default", "Work · Profile 1"],
      ["Work · Default", "Work · Profile 2"],
    ],
  );
  await ui.change("chromeProfiles", ["Default", "Profile 1"]);
  await ui.submit();
  assert.match(ui.error(), /at least one profile/);
  assert.deepEqual(ui.saved, []);
  assert.equal(pops, 0);

  await ui.change("egoliteProfiles", ["Profile 2"]);
  await ui.submit();
  assert.deepEqual(ui.saved, [
    { chrome: ["Default", "Profile 1"], egolite: ["Profile 2"] },
  ]);
  assert.equal(pops, 1);

  const reopened = await mount(t, ui.saved[0]);
  assert.equal(reopened.field("chrome").props.value, "custom");
  assert.deepEqual(reopened.field("chromeProfiles").props.value, [
    "Default",
    "Profile 1",
  ]);
  assert.deepEqual(reopened.field("egoliteProfiles").props.value, [
    "Profile 2",
  ]);
  await reopened.change("chrome", "all");
  await reopened.change("egolite", "recent");
  assert.equal(reopened.pickers().length, 0);
  await reopened.submit();
  assert.deepEqual(reopened.saved, [{ chrome: "all", egolite: "recent" }]);
});

test("recovery keeps unavailable profile IDs explicit and does not pop the root form", async (t) => {
  const ui = await mount(t, { egolite: ["Profile 7"] }, true);
  const missing = ui
    .field("egoliteProfiles")
    .findAllByType(Form.TagPicker.Item)
    .find((item) => item.props.value === "Profile 7");
  assert.match(missing?.props.title, /unavailable/);
  await ui.submit();
  assert.deepEqual(ui.saved, [{ egolite: ["Profile 7"] }]);
  assert.equal(pops, 0);
});

test("重复选择自定义模式不会清空已选 Profile，连续保存只提交一次", async (t) => {
  const ui = await mount(t, { chrome: ["Default", "Profile 1"] });
  await ui.change("chrome", "custom");
  assert.deepEqual(ui.field("chromeProfiles").props.value, [
    "Default",
    "Profile 1",
  ]);
  await ui.submitTwice();
  assert.deepEqual(ui.saved, [{ chrome: ["Default", "Profile 1"] }]);
  assert.equal(pops, 1);
});
