import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));

assert.equal(pkg.name, "dsh-dreamcatcher");
assert.equal(pkg.version, "0.2.19");
assert.equal(pkg.private, false);
assert.equal(pkg.type, "module");
assert.equal(pkg.dsh.bundle.patch, "./cordis.patch.yml");
assert.equal(pkg.dsh.client.platform, "web");
assert.equal(pkg.dsh.client.immediately, true);
assert.ok(pkg.dsh.client.inject.includes("@deepseek-ai/dsh-client-ui-sidebar"));
assert.ok(pkg.dsh.client.inject.includes("@deepseek-ai/dsh-client-ui-layout"));

for (const key of [".", "./client", "./icon", "./locale/*.json", "./package.json"]) {
  assert.ok(pkg.exports[key], `exports missing ${key}`);
  if (!key.includes("*")) await access(path.join(root, pkg.exports[key]));
}
await access(path.join(root, "locale/zh.json"));
await access(path.join(root, "locale/en.json"));
for (const entry of pkg.files) {
  await access(path.join(root, entry));
}

const patch = await readFile(path.join(root, pkg.dsh.bundle.patch), "utf8");
assert.match(patch, /- insert:/);
assert.match(patch, /id: dsh-dreamcatcher/);
assert.match(patch, /name: dsh-dreamcatcher/);

for (const loc of ["zh", "en"]) {
  const meta = JSON.parse(await readFile(path.join(root, "locale", `${loc}.json`), "utf8")).meta;
  assert.ok(meta.title && meta.description && meta.detail, `locale ${loc} incomplete`);
  await access(path.join(root, meta.detail));
}

// Host entry: it is expected to export apply (the full host runtime needs a
// real editor context, which is covered by the host's own selftest).
const host = await import(pathToFileURL(path.join(root, "index.js")).href);
assert.equal(typeof host.apply, "function");

// Client bundle: load the prebuilt client.js through a mocked module loader.
const bundle = await readFile(path.join(root, "client.js"), "utf8");
assert.ok(bundle.includes("__ModuleLoader__"), "client.js is not a ModuleLoader bundle");
assert.ok(bundle.includes("dsh-dreamcatcher"), "client.js bundle id missing");

const registered = [];
const injected = [];
let loadedId = null;
let required = [];

const React = {
  __esModule: true,
  default: null,
  createElement(type, props, ...children) {
    return { type, props, children };
  },
  Fragment: "Fragment",
  useState: (v) => [v, () => {}],
  useEffect: () => {},
  useMemo: (fn) => fn(),
  useRef: (v) => ({ current: v }),
  useCallback: (fn) => fn,
  useReducer: (r, v) => [v, () => {}],
  useContext: () => undefined,
  createContext: () => ({ Provider: "Provider", Consumer: "Consumer" }),
  memo: (c) => c,
  forwardRef: (c) => c,
  useLayoutEffect: () => {},
};
React.default = React;

globalThis.window = {
  __ModuleLoader__: {
    load(def) {
      loadedId = def.id;
      const mod = def.factory((name) => {
        required.push(name);
        assert.equal(name, "react");
        return React;
      });
      assert.deepEqual(mod.inject, ["slots"]);
      const ctx = {
        slots: {
          inject(slot, cb) {
            injected.push(slot);
            return cb();
          },
          register(options, component) {
            registered.push({ options, component });
            return () => {};
          },
        },
      };
      mod.apply(ctx);
    },
  },
};
await import(pathToFileURL(path.join(root, "client.js")).href);

assert.equal(loadedId, "dsh-dreamcatcher");
assert.ok(required.length >= 1 && required.every((name) => name === "react"), `unexpected require: ${required.join(",")}`);
assert.deepEqual([...injected].sort(), ["main", "sidebar.panellist"]);
const panel = registered.find((r) => r.options.name === "main");
const entry = registered.find((r) => r.options.name === "sidebar.panellist");
assert.ok(panel, "main slot not registered");
assert.ok(entry, "sidebar.panellist slot not registered");
assert.deepEqual(panel.options, { name: "main", key: "dsh-dreamcatcher" });
assert.equal(entry.options.id, "dsh-dreamcatcher");
assert.equal(panel.options.key, entry.options.id);
assert.equal(entry.options.label, "捕梦网");
assert.equal(typeof entry.options.order, "number");
assert.deepEqual(Object.keys(entry.options).sort(), ["id", "label", "name", "order"]);

assert.equal(typeof panel.component, "function");
const panelVnode = panel.component();
assert.equal(panelVnode.type, "div");
assert.equal(panelVnode.props.className, "dc-root");
assert.equal(panelVnode.children.length, 2);
assert.equal(panelVnode.children[0].type, "style");
assert.ok(String(panelVnode.children[0].children[0]).includes(".dc-root"), "panel styles missing");
assert.equal(typeof panelVnode.children[1].type, "function", "App component missing");

const iconVnode = entry.component({ size: 18 });
assert.equal(typeof iconVnode.type, "function", "sidebar icon component missing");
const svg = iconVnode.type({ size: 18 });
assert.equal(svg.type, "svg");
assert.equal(svg.props.width, 18);
assert.equal(svg.props.height, 18);
assert.equal(svg.props["aria-hidden"], true);
assert.ok(svg.children.length >= 4);

if (host.inject) assert.ok(host.inject.includes("webServer"), "host must inject webServer");

console.log(
  "bundle self-test passed:",
  JSON.stringify({ version: pkg.version, slots: injected, label: entry.options.label, panelKey: panel.options.key, panelClass: panelVnode.props.className }),
);
