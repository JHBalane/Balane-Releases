// Writes README.md and one page per app in apps/, from apps.json and the releases.
//
//   node tools/pages.mjs            write the pages
//   node tools/pages.mjs --check    write nothing, report what is wrong
//
// No dependencies. GITHUB_TOKEN is optional and only raises the rate limit.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  fetchReleases, groupReleases, MAC, newest, readGroups, root, splitNotes, storeFirst, WEB, WINDOWS,
} from "./lib.mjs";

/** Apps that have releases but no entry in apps.json. */
export function unknownApps(groups, bySlug) {
  const known = new Set(groups.flatMap((g) => g.apps.map((a) => a.slug)));
  return [...bySlug.keys()].filter((slug) => !known.has(slug));
}

const day = (iso) =>
  new Date(iso).toLocaleDateString("en-US", {
    year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
  });

const download = (slug, found) =>
  `<a href="https://www.balane.app/download/${slug}"><b>Download ${found.release.version}</b></a>` +
  `<br><sub>${day(found.release.published_at)}</sub>`;

const storeLink = (stores, name) =>
  stores?.[name] ? `<br><sub><a href="${stores[name]}">${name}</a></sub>` : "";

function macCell(app, list) {
  const found = newest(list, MAC);
  return (found ? download(app.slug, found) : "Not yet") + storeLink(app.stores, "Mac App Store");
}

function windowsCell(app, list) {
  const found = newest(list, WINDOWS);
  const store = storeFirst(app);
  if (store) {
    const setup = found && `<br><sub><a href="https://www.balane.app/download/${app.slug}-win">` +
      `Setup file ${found.release.version}</a></sub>`;
    return `<a href="${store}"><b>Microsoft Store</b></a>${setup ?? ""}`;
  }
  if (found) return download(`${app.slug}-win`, found) + storeLink(app.stores, "Microsoft Store");
  if (app.windows?.startsWith("https://")) return `<a href="${app.windows}"><b>Microsoft Store</b></a>`;
  return app.windows ?? "Not yet";
}

const row = (app, list) => `<tr>
<td width="56"><img src=".github/assets/icons/${app.slug}.png" width="40" height="40" alt=""></td>
<td width="430"><a href="apps/${app.slug}.md"><b>${app.name}</b></a><br>${app.text}</td>
<td width="170">${macCell(app, list)}</td>
<td width="170">${windowsCell(app, list)}</td>
</tr>`;

export function renderApps(groups, bySlug) {
  return groups
    .map((group) => {
      const rows = group.apps.map((app) => row(app, bySlug.get(app.slug))).join("\n");
      const intro = group.intro ? `${group.intro}\n\n` : "";
      return `### ${group.group}\n\n${intro}<table>\n<tr><th></th><th align="left">App</th>` +
        `<th align="left">macOS</th><th align="left">Windows</th></tr>\n${rows}\n</table>`;
    })
    .join("\n\n");
}

/** One line per day and group, so nine Office releases on one day stay one line. */
export function renderLatest(groups, bySlug, count = 5) {
  const lines = new Map();
  groups
    .flatMap(({ group, apps }) => apps.map((app) => ({ group, app, release: bySlug.get(app.slug)?.[0] })))
    .filter(({ release }) => release)
    .sort((a, b) => b.release.published_at.localeCompare(a.release.published_at))
    .forEach(({ group, app, release }) => {
      const date = day(release.published_at);
      const line = lines.get(`${date} ${group}`) ?? { date, group, links: [] };
      line.links.push(`[${app.name} ${release.version}](${WEB}/releases/tag/${release.tag_name})`);
      lines.set(`${date} ${group}`, line);
    });
  return [...lines.values()]
    .slice(0, count)
    .map(({ date, group, links }) =>
      `- ${date}: ${links.length > 1 ? `${group} with ` : ""}${links.join(", ")}`)
    .join("\n");
}

/** apps/<slug>.md: downloads on top, then what changed in each version. */
export function renderPage(app, list = []) {
  const mac = newest(list, MAC);
  const windows = newest(list, WINDOWS);
  const first = storeFirst(app) ?? (app.windows?.startsWith("https://") ? app.windows : undefined);
  const stores = Object.entries(app.stores ?? {})
    .filter(([, url]) => url !== first)
    .map(([name, url]) => `[${name}](${url})`);
  const setup = windows && `https://www.balane.app/download/${app.slug}-win`;
  const downloads = [
    mac && `**[Download ${mac.release.version} for macOS](https://www.balane.app/download/${app.slug})**`,
    first && `**[Microsoft Store for Windows](${first})**`,
    !first && setup && `**[Download ${windows.release.version} for Windows](${setup})**`,
    ...stores,
    first && setup && `[Setup file ${windows.release.version} for Windows](${setup})`,
  ].filter(Boolean);
  const needs = mac && /macOS [\d.]+ or later/.exec(splitNotes(mac.release.body).download)?.[0];
  const links = [
    app.page && `[About ${app.name}](${app.page})`,
    "[Known bugs](https://www.balane.app/en/status)",
    `[Support](https://www.balane.app/en/support?app=${app.slug})`,
  ].filter(Boolean);
  const versions = list.map((release) => {
    const { english } = splitNotes(release.body);
    return `### ${release.version}\n\n${day(release.published_at)} · ` +
      `[Files and German text](${WEB}/releases/tag/${release.tag_name})\n\n${english}`;
  });
  return [
    "<!-- Written by tools/pages.mjs. Change the release or apps.json, not this file. -->",
    "[All apps](../README.md)",
    `<img src="../.github/assets/icons/${app.slug}.png" width="72" height="72" alt="">`,
    `# ${app.name}`,
    app.text,
    downloads.join(" · "),
    needs && `The Mac version needs ${needs}.`,
    links.join(" · "),
    "## Versions",
    ...versions,
  ].filter(Boolean).join("\n\n") + "\n";
}

export function renderVerify(bySlug) {
  const mac = newest(bySlug.get("netmute"), MAC);
  const windows = newest(bySlug.get("balanedisk"), WINDOWS);
  return "```bash\n" +
    `shasum -a 256 ${mac.asset.name}                      # macOS\n` +
    `certutil -hashfile ${windows.asset.name} SHA256   # Windows\n` +
    "```";
}

export function fill(text, name, content) {
  const block = new RegExp(`(<!-- ${name}:start[^>]*-->)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if (!block.test(text)) throw new Error(`README.md has no block "${name}"`);
  return text.replace(block, (_, start, end) => `${start}\n\n${content}\n\n${end}`);
}

/** Follows every download link and compares it with what README.md promises. */
async function checkLinks(groups, bySlug) {
  const problems = [];
  const expect = async (link, asset) => {
    try {
      const response = await fetch(link, { redirect: "manual", signal: AbortSignal.timeout(20_000) });
      const target = response.headers.get("location") ?? "";
      if (!target.endsWith(`/${asset.name}`)) {
        problems.push(`${link} should lead to ${asset.name}, got ${response.status} ${target}`);
      }
    } catch (error) {
      problems.push(`${link} did not answer: ${error.message}`);
    }
  };
  for (const { slug } of groups.flatMap((g) => g.apps)) {
    const mac = newest(bySlug.get(slug), MAC);
    const windows = newest(bySlug.get(slug), WINDOWS);
    if (!mac && !windows) problems.push(`${slug} is in apps.json but has no download`);
    if (mac) await expect(`https://www.balane.app/download/${slug}`, mac.asset);
    if (windows) await expect(`https://www.balane.app/download/${slug}-win`, windows.asset);
  }
  return problems;
}

async function main() {
  const check = process.argv.includes("--check");
  const groups = await readGroups();
  const bySlug = groupReleases(await fetchReleases());
  const readme = await readFile(new URL("README.md", root), "utf8");
  const pages = new Map();
  let text = fill(readme, "apps", renderApps(groups, bySlug));
  text = fill(text, "latest", renderLatest(groups, bySlug));
  pages.set("README.md", fill(text, "verify", renderVerify(bySlug)));
  for (const app of groups.flatMap((g) => g.apps)) {
    pages.set(`apps/${app.slug}.md`, renderPage(app, bySlug.get(app.slug)));
  }

  const outdated = [];
  for (const [path, content] of pages) {
    const before = await readFile(new URL(path, root), "utf8").catch(() => "");
    if (before !== content) outdated.push(path);
  }
  if (!check) {
    await mkdir(new URL("apps/", root), { recursive: true });
    for (const path of outdated) await writeFile(new URL(path, root), pages.get(path));
    console.log(outdated.length ? `Updated ${outdated.join(", ")}` : "All pages are up to date");
    return;
  }
  const problems = await checkLinks(groups, bySlug);
  for (const path of outdated) problems.push(`${path} is out of date, run node tools/pages.mjs`);
  for (const slug of unknownApps(groups, bySlug)) {
    problems.push(`${slug} has releases but is missing in apps.json`);
  }
  for (const problem of problems) console.error(`- ${problem}`);
  if (problems.length) process.exitCode = 1;
  else console.log("Everything matches");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
