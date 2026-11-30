// Adds newly released models to src/server/providers/models.json from models.dev.
// Run by .github/workflows/sync-models.yml once a day; prints what it added (empty = nothing new).
//   node scripts/sync-models.mjs [--dry-run] [--source <path or url to models.dev api.json>]
//
// Conservative on purpose: it only adds models from families slimrouter already lists for a
// provider (a new Claude Opus, a new GPT Sol, a new Gemini Flash...), skips deprecated, preview,
// image, audio and vertical (healthcare...) variants, and never removes or renames anything.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const FILE = path.join(root, "src", "server", "providers", "models.json");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const source = args[args.indexOf("--source") + 1] && args.includes("--source") ? args[args.indexOf("--source") + 1] : "https://models.dev/api.json";

const SKIP = /(preview|deprecated|healthcare|image|tts|audio|live|realtime|transcribe|embedding|search|translate|customtools|-pro$|-codex$|nano|mini|lite)/i;

// slimrouter provider -> models.dev provider, and how a models.dev id maps to ours.
const SOURCES = {
  claude: { from: "anthropic", family: (id) => id.match(/^claude-(opus|sonnet|haiku|fable)-/)?.[1], toId: (id) => id },
  anthropic: { from: "anthropic", family: (id) => id.match(/^claude-(opus|sonnet|haiku|fable)-/)?.[1], toId: (id) => id },
  codex: { from: "openai", family: (id) => id.match(/^gpt-\d+(?:\.\d+)?-(sol|terra|luna|astra)$/)?.[1], toId: (id) => id },
  openai: { from: "openai", family: (id) => (/^gpt-\d+(?:\.\d+)?$/.test(id) ? "gpt" : undefined), toId: (id) => id },
  gemini: { from: "google", family: (id) => id.match(/^gemini-\d+(?:\.\d+)?-(flash|pro|argon|neon|carbon|hydrogen)$/)?.[1], toId: (id) => id },
};

const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());
function prettyName(m) {
  if (m.name) return m.name.replace(/^GPT-/, "GPT ");
  return titleCase(m.id.replace(/-/g, " ").replace(/\bgpt\b/i, "GPT"));
}

// Newer first, by release date, then by id.
const byRelease = (a, b) => (b.release_date || "").localeCompare(a.release_date || "") || b.id.localeCompare(a.id);

async function loadSource() {
  if (/^https?:/.test(source)) {
    const res = await fetch(source, { headers: { "user-agent": "slimrouter-model-sync" } });
    if (!res.ok) throw new Error(`models.dev answered ${res.status}`);
    return res.json();
  }
  return JSON.parse(readFileSync(source, "utf8"));
}

const catalog = await loadSource();
const current = JSON.parse(readFileSync(FILE, "utf8"));
const added = [];

for (const [provider, rule] of Object.entries(SOURCES)) {
  const list = current[provider];
  if (!Array.isArray(list)) continue;
  const known = new Set(list.map((m) => m.id));
  const families = new Set(list.map((m) => rule.family(m.id)).filter(Boolean));
  const candidates = Object.values(catalog[rule.from]?.models || {})
    .filter((m) => m && typeof m.id === "string")
    .filter((m) => m.status !== "deprecated" && !SKIP.test(m.id))
    .filter((m) => families.has(rule.family(m.id)))
    .filter((m) => !known.has(rule.toId(m.id)))
    // Only models released after the newest one we already list for that family, so an old
    // model we chose not to list does not come back.
    .filter((m) => {
      const fam = rule.family(m.id);
      const newestKnown = Object.values(catalog[rule.from]?.models || {})
        .filter((x) => known.has(rule.toId(x.id)) && rule.family(x.id) === fam)
        .map((x) => x.release_date || "")
        .sort()
        .pop();
      return !newestKnown || (m.release_date || "") > newestKnown;
    })
    .sort(byRelease);
  if (!candidates.length) continue;
  const fresh = candidates.map((m) => ({ id: rule.toId(m.id), name: prettyName(m) }));
  current[provider] = [...fresh, ...list];
  for (const m of fresh) added.push(`${provider}: ${m.id} (${m.name})`);
}

if (added.length && !dryRun) writeFileSync(FILE, JSON.stringify(current, null, 2) + "\n");
console.log(added.join("\n"));
