// Puts the same download table at the end of each release. Your text stays as it is.
//
//   node tools/releases.mjs                   all releases
//   node tools/releases.mjs netmute-v2.5.0    only this one
//   node tools/releases.mjs --check           write nothing, report what is missing
//
// Writing needs GITHUB_TOKEN. Everything from the line "## Download" on is replaced.
import { fileURLToPath } from "node:url";
import { api, fetchReleases, MAC, macOS, parseTag, readGroups, splitNotes, storeFirst, WINDOWS, WINDOWS_ZIP } from "./lib.mjs";

const size = (bytes) => `${Math.max(1, Math.round(bytes / 1e6))} MB`;

/** The macOS version an app needs: from apps.json, else from its update file. */
export async function requirement(release, app) {
  const known = app?.macos?.[parseTag(release.tag_name).version];
  if (known) return known;
  const file = release.assets.find((a) => a.name === "release.json");
  if (!file) return undefined;
  const response = await fetch(file.browser_download_url);
  if (!response.ok) throw new Error(`${release.tag_name}: release.json answered ${response.status}`);
  return (await response.json()).minimumSystemVersion;
}

export function renderDownload(assets, minimum, store) {
  const find = (pattern) => assets.find((a) => pattern.test(a.name));
  const [mac, setup, zip] = [MAC, WINDOWS, WINDOWS_ZIP].map(find);
  const needs = [minimum && macOS(minimum), /aarch64/.test(mac?.name) && "Apple Silicon"].filter(Boolean).join(", ");
  const line = (system, asset, note) =>
    `| ${system} | [${asset.name}](${asset.browser_download_url}) | ${size(asset.size)} | ${note} |`;
  const rows = [
    mac && line("macOS", mac, needs),
    store && `| Windows | [Microsoft Store](${store}) | | Recommended. Newest version, no warning, updates itself |`,
    setup && line("Windows", setup, "Setup file"),
    zip && line("Windows", zip, "ZIP archive, runs without installation"),
  ].filter(Boolean);

  const notes = [];
  // No Windows file is signed yet. Once they are, drop this note for new releases.
  if (setup || zip) {
    notes.push(`Windows warns you because the ${store ? "setup file" : "file"} is not signed. ` +
      "Choose **More info**, then **Run anyway**. " +
      "Auf Deutsch: **Weitere Informationen**, dann **Trotzdem ausführen**.");
  }
  const others = [];
  if (find(/^release\.json$|\.sig$/)) others.push("The other files are for the built-in updater.");
  if (find(/\.msix$/)) others.push("The `.msix` file is for the Microsoft Store.");
  if (find(/^sbom\.cdx\.json$/)) others.push("`sbom.cdx.json` lists the packages inside the app.");
  if (others.length) notes.push(others.join(" "));

  return ["| System | File | Size | |\n| --- | --- | --- | --- |\n" + rows.join("\n"), ...notes].join("\n\n");
}

export const withDownload = (body, table) => `${splitNotes(body).text}\n\n## Download\n\n${table}\n`;

async function main() {
  const check = process.argv.includes("--check");
  const only = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const apps = new Map((await readGroups()).flatMap((g) => g.apps).map((a) => [a.slug, a]));
  const releases = (await fetchReleases()).filter(
    (r) => !r.draft && parseTag(r.tag_name) && (!only || r.tag_name === only));

  let outdated = 0;
  for (const release of releases) {
    const app = apps.get(parseTag(release.tag_name).slug);
    const body = withDownload(release.body, renderDownload(release.assets, await requirement(release, app), storeFirst(app)));
    if (body.trim() === (release.body ?? "").replace(/\r\n/g, "\n").trim()) continue;
    outdated++;
    if (check) {
      console.error(`- ${release.tag_name}: download table is missing or out of date, run node tools/releases.mjs`);
      continue;
    }
    const response = await api(`releases/${release.id}`, { method: "PATCH", body: JSON.stringify({ body }) });
    if (!response.ok) throw new Error(`${release.tag_name}: GitHub answered ${response.status}`);
    console.log(`Updated ${release.tag_name}`);
  }
  if (!outdated) console.log("All releases have their download table");
  else if (check) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
