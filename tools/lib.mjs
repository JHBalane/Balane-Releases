// Shared by pages.mjs and releases.mjs: reads tags, releases and apps.json.
import { readFile } from "node:fs/promises";

export const REPO = "JHBalane/Balane-Releases";
export const WEB = `https://github.com/${REPO}`;
export const root = new URL("../", import.meta.url);

export const MAC = /\.dmg$/i;
export const WINDOWS = /setup.*\.exe$/i;
export const WINDOWS_ZIP = /-(win|windows-portable)\.zip$/i;

/** "netmute-v2.4.0" belongs to netmute, version 2.4.0. */
export function parseTag(tag) {
  const match = /^(.+)-v(\d[\w.]*)$/.exec(tag);
  return match ? { slug: match[1], version: match[2] } : null;
}

export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => v.split(".").map((n) => parseInt(n, 10) || 0));
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const difference = (x[i] ?? 0) - (y[i] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

/** Published releases per app, highest version first. */
export function groupReleases(releases) {
  const bySlug = new Map();
  for (const release of releases) {
    const tag = parseTag(release.tag_name);
    if (!tag || release.draft || release.prerelease) continue;
    const entry = { ...release, ...tag };
    bySlug.set(tag.slug, [...(bySlug.get(tag.slug) ?? []), entry]);
  }
  for (const list of bySlug.values()) {
    list.sort((a, b) => compareVersions(b.version, a.version));
  }
  return bySlug;
}

/** The newest release that carries a file for this system, and that file. */
export function newest(list, pattern) {
  for (const release of list ?? []) {
    const asset = release.assets.find((a) => pattern.test(a.name));
    if (asset) return { release, asset };
  }
  return null;
}

export const api = (path, options = {}) => {
  const headers = { Accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return fetch(`https://api.github.com/repos/${REPO}/${path}`, { ...options, headers });
};

/** RELEASES_FILE points to a saved API answer, to preview pages without GitHub. */
export async function fetchReleases() {
  if (process.env.RELEASES_FILE) return JSON.parse(await readFile(process.env.RELEASES_FILE, "utf8"));
  const all = [];
  for (let page = 1; ; page++) {
    const response = await api(`releases?per_page=100&page=${page}`);
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for the releases`);
    const batch = await response.json();
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

export const readGroups = async () => JSON.parse(await readFile(new URL("apps.json", root), "utf8"));

/**
 * The Microsoft Store page to offer before the setup file: Windows shows no
 * warning there and the Store updates the app. "setupFirst" in apps.json turns
 * this off while the Store still has an older version.
 */
export const storeFirst = (app) => (app?.setupFirst ? undefined : app?.stores?.["Microsoft Store"]);

/** "26.0" becomes "macOS 26 or later". */
export const macOS = (version) => `macOS ${version.replace(/\.0$/, "")} or later`;

/** English text, German text and the download table of a release. */
export function splitNotes(body) {
  const [text, download = ""] = (body ?? "").replace(/\r\n/g, "\n").split(/^## Download$/m);
  const [english, german = ""] = text.split(/^## Deutsch$/m);
  return { english: english.trim(), german: german.trim(), text: text.trim(), download: download.trim() };
}
