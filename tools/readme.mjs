// Fills the generated blocks of README.md from apps.json and the releases.
//
//   node tools/readme.mjs            write README.md
//   node tools/readme.mjs --check    write nothing, report what is wrong
//
// No dependencies. GITHUB_TOKEN is optional and only raises the rate limit.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const REPO = "JHBalane/Balane-Releases";
const WEB = `https://github.com/${REPO}`;
const root = new URL("../", import.meta.url);

const MAC = /\.dmg$/i;
const WINDOWS = /setup.*\.exe$/i;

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
  if (found) return download(`${app.slug}-win`, found) + storeLink(app.stores, "Microsoft Store");
  if (app.windows?.startsWith("https://")) return `<a href="${app.windows}">Microsoft Store</a>`;
  return app.windows ?? "Not yet";
}

const row = (app, list) => `<tr>
<td width="56"><img src=".github/assets/icons/${app.slug}.png" width="40" height="40" alt=""></td>
<td width="430"><a href="${app.page}"><b>${app.name}</b></a><br>${app.text}</td>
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

async function fetchReleases() {
  const headers = { Accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const all = [];
  for (let page = 1; ; page++) {
    const url = `https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`;
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${url}`);
    const batch = await response.json();
    all.push(...batch);
    if (batch.length < 100) return all;
  }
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
  const groups = JSON.parse(await readFile(new URL("apps.json", root), "utf8"));
  const bySlug = groupReleases(await fetchReleases());
  const readme = new URL("README.md", root);
  const before = await readFile(readme, "utf8");
  let after = fill(before, "apps", renderApps(groups, bySlug));
  after = fill(after, "latest", renderLatest(groups, bySlug));
  after = fill(after, "verify", renderVerify(bySlug));

  if (!process.argv.includes("--check")) {
    if (after !== before) await writeFile(readme, after);
    console.log(after === before ? "README.md is up to date" : "README.md updated");
    return;
  }
  const problems = await checkLinks(groups, bySlug);
  if (after !== before) problems.push("README.md is out of date, run node tools/readme.mjs");
  for (const slug of unknownApps(groups, bySlug)) {
    problems.push(`${slug} has releases but is missing in apps.json`);
  }
  for (const problem of problems) console.error(`- ${problem}`);
  if (problems.length) process.exitCode = 1;
  else console.log("Everything matches");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
