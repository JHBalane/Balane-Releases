import assert from "node:assert/strict";
import { test } from "node:test";
import { fill, groupReleases, newest, parseTag, renderApps, renderLatest, unknownApps } from "./readme.mjs";

const release = (tag_name, files, extra = {}) => ({
  tag_name, draft: false, prerelease: false, published_at: "2026-11-19T10:00:00Z",
  assets: files.map((name) => ({ name })), ...extra,
});

test("reads app and version from a tag", () => {
  assert.deepEqual(parseTag("balane-express-v1.0.1"), { slug: "balane-express", version: "1.0.1" });
  assert.equal(parseTag("nightly"), null);
});

test("sorts by version, not by text or date, and skips drafts", () => {
  const list = groupReleases([
    release("netmute-v2.3.9", []),
    release("netmute-v2.3.17", []),
    release("netmute-v3.0.0", [], { draft: true }),
  ]).get("netmute");
  assert.deepEqual(list.map((r) => r.version), ["2.3.17", "2.3.9"]);
});

test("finds macOS and Windows in different versions", () => {
  const list = groupReleases([
    release("flowvisual-v1.3.1", ["FlowVisual-1.3.1.dmg"]),
    release("flowvisual-v1.2.1", ["FlowVisual-1.2.1.dmg", "FlowVisual-Setup-1.2.1.exe"]),
  ]).get("flowvisual");
  assert.equal(newest(list, /\.dmg$/).release.version, "1.3.1");
  assert.equal(newest(list, /setup.*\.exe$/i).release.version, "1.2.1");
});

test("shows a store link, a download or a reason for Windows", () => {
  const app = { slug: "a", name: "A", text: "", page: "" };
  const html = (windows) => renderApps([{ group: "G", apps: [{ ...app, windows }] }], new Map());
  assert.match(html("https://apps.microsoft.com/x"), /Microsoft Store/);
  assert.match(html("Mac only"), /Mac only/);
  assert.match(html(undefined), /Not yet/);
});

test("reports apps nobody has described yet", () => {
  const bySlug = groupReleases([release("newapp-v1.0", [])]);
  assert.deepEqual(unknownApps([{ apps: [{ slug: "netmute" }] }], bySlug), ["newapp"]);
  assert.equal(renderLatest([{ apps: [{ slug: "netmute" }] }], bySlug), "");
});

test("puts releases of one group and day on one line", () => {
  const bySlug = groupReleases([release("a-v1.0", []), release("b-v2.0", [])]);
  const text = renderLatest([{ group: "Office", apps: [{ slug: "a", name: "A" }, { slug: "b", name: "B" }] }], bySlug);
  assert.equal(text.split("\n").length, 1);
  assert.match(text, /^- Nov 19, 2026: Office with \[A 1\.0\].*, \[B 2\.0\]/);
});

test("replaces only its own block", () => {
  const text = "a <!-- x:start -->old<!-- x:end --> b";
  assert.equal(fill(text, "x", "$1 new"), "a <!-- x:start -->\n\n$1 new\n\n<!-- x:end --> b");
  assert.throws(() => fill("nothing", "x", ""));
});
