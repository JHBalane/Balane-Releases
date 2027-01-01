import assert from "node:assert/strict";
import { test } from "node:test";
import { groupReleases, newest, parseTag, splitNotes } from "./lib.mjs";
import { fill, renderApps, renderLatest, renderPage, unknownApps } from "./pages.mjs";
import { renderDownload, withDownload } from "./releases.mjs";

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

const file = (name) => ({ name, size: 20_400_000, browser_download_url: `https://x/${name}` });

test("splits a release into English, German and downloads", () => {
  const body = "- One\r\n\r\n## Deutsch\r\n\r\n- Eins\r\n\r\n## Download\r\n\r\n| t |";
  const notes = splitNotes(body);
  assert.deepEqual([notes.english, notes.german, notes.download], ["- One", "- Eins", "| t |"]);
  assert.equal(splitNotes(null).english, "");
});

test("adds the download table once and keeps the text", () => {
  const once = withDownload("<ul><li>Neu</li></ul>", "| a |");
  assert.match(once, /^<ul><li>Neu<\/li><\/ul>\n\n## Download\n\n\| a \|\n$/);
  assert.equal(withDownload(once, "| a |"), once);
});

test("offers the installers and never the updater's Mac archive", () => {
  const table = renderDownload(["A-1.0.dmg", "A-1.0.zip", "A-1.0-win.zip", "A-1.0-setup.exe", "release.json"].map(file), "26.0");
  assert.match(table, /macOS \| \[A-1\.0\.dmg\].* 20 MB \| macOS 26 or later/);
  assert.match(table, /\[A-1\.0-setup\.exe\]/);
  assert.match(table, /\[A-1\.0-win\.zip\]/);
  assert.doesNotMatch(table, /\[A-1\.0\.zip\]/);
  assert.match(table, /not signed/);
});

test("says nothing about Windows when there is no Windows file", () => {
  assert.doesNotMatch(renderDownload([file("A-1.0.dmg")]), /Windows|undefined/);
});

test("lists every version on the app page, newest first, in English", () => {
  const body = "- New\n\n## Deutsch\n\n- Neu\n\n## Download\n\n| t | macOS 12 or later |";
  const list = groupReleases([release("a-v1.0", [], { body }), release("a-v1.1", ["A-1.1.dmg"], { body })]).get("a");
  const page = renderPage({ slug: "a", name: "A", text: "T", page: "https://a" }, list);
  assert.ok(page.indexOf("### 1.1") < page.indexOf("### 1.0"));
  assert.match(page, /needs macOS 12 or later/);
  assert.doesNotMatch(page, /- Neu|\| t/);
});

test("offers the Microsoft Store before the setup file, unless the Store is behind", () => {
  const app = { slug: "a", name: "A", text: "", stores: { "Microsoft Store": "https://store/a" } };
  const bySlug = groupReleases([release("a-v1.0", ["A-1.0-setup.exe"])]);
  const html = (extra) => renderApps([{ group: "G", apps: [{ ...app, ...extra }] }], bySlug);
  assert.match(html({}), /<b>Microsoft Store<\/b>.*<sub>.*Setup file 1\.0/);
  assert.match(html({ setupFirst: true }), /<b>Download 1\.0<\/b>.*<sub>.*Microsoft Store/);
  const page = renderPage(app, bySlug.get("a"));
  assert.ok(page.indexOf("Microsoft Store") < page.indexOf("Setup file 1.0"));
  assert.match(renderDownload([file("A-1.0-setup.exe")], undefined, "https://store/a"),
    /\[Microsoft Store\]\(https:\/\/store\/a\)[\s\S]*A-1\.0-setup\.exe/);
  assert.doesNotMatch(renderDownload([file("A-1.0-setup.exe")]), /Microsoft Store/);
});
