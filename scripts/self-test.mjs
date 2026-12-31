import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));

assert.equal(pkg.name, "dsh-dreamcatcher");
assert.equal(pkg.version, "0.1.0");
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

const host = await import(pathToFileURL(path.join(root, "index.js")).href);
assert.equal(typeof host.apply, "function");
assert.doesNotThrow(() => host.apply());

const registered = [];
const injected = [];
let loadedId = null;
globalThis.window = {
  __ModuleLoader__: {
    load(def) {
      loadedId = def.id;
      const React = {
        createElement(type, props, ...children) {
          return { type, props, children };
        },
      };
      const mod = def.factory((name) => {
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

const icon = entry.component({ size: 18 });
assert.equal(icon.type, "svg");
assert.equal(icon.props.width, 18);
assert.equal(icon.props.height, 18);
assert.equal(icon.props["aria-hidden"], true);
assert.ok(icon.children.length >= 4);

const page = panel.component();
assert.equal(page.type, "section");
const headings = page.children.filter((c) => c && c.type === "h1");
assert.equal(headings.length, 1);
assert.deepEqual(headings[0].children, ["捕梦网"]);

function texts(node) {
  if (typeof node === "string") return [node];
  if (Array.isArray(node)) return node.flatMap(texts);
  if (node && typeof node === "object") return texts(node.children ?? []);
  return [];
}
assert.deepEqual(texts(page), ["捕梦网"]);
assert.deepEqual(texts(icon), []);

console.log(
  "bundle self-test passed:",
  JSON.stringify({ slots: injected, label: entry.options.label, panelKey: panel.options.key, panelText: texts(page) }),
);
