// Builds the installable package for running slimrouter on a laptop or desktop:
//   npm run build && node scripts/pack-local.mjs   ->   dist/slimrouter-<version>.tgz
// Install it with: npm install -g ./dist/slimrouter-<version>.tgz   (or the GitHub release URL)
// It holds the Next.js standalone server (no dependencies to install) plus the CLI in bin/.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "dist", "package");
const standalone = path.join(root, ".next", "standalone");
if (!existsSync(path.join(standalone, "server.js"))) {
  console.error("Run npm run build first.");
  process.exit(1);
}
const src = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
rmSync(path.join(root, "dist"), { recursive: true, force: true });
mkdirSync(out, { recursive: true });

cpSync(standalone, path.join(out, "app"), { recursive: true });
cpSync(path.join(root, ".next", "static"), path.join(out, "app", ".next", "static"), { recursive: true });
cpSync(path.join(root, "public"), path.join(out, "app", "public"), { recursive: true });
// Image optimisation is not used; sharp's prebuilt binaries are per platform and only add weight.
for (const dir of ["sharp", "@img"]) rmSync(path.join(out, "app", "node_modules", dir), { recursive: true, force: true });
// Build-machine leftovers the server does not read.
rmSync(path.join(out, "app", "data"), { recursive: true, force: true });
rmSync(path.join(out, "app", ".env"), { force: true });
cpSync(path.join(root, "bin"), path.join(out, "bin"), { recursive: true });
cpSync(path.join(root, "README.md"), path.join(out, "README.md"));
cpSync(path.join(root, "LICENSE"), path.join(out, "LICENSE"));

writeFileSync(
  path.join(out, "package.json"),
  JSON.stringify(
    {
      name: "slimrouter",
      version: src.version,
      description: "Self-hosted AI gateway for Claude, Codex and Antigravity subscriptions, with a quota guard. Runs on your own computer.",
      license: "MIT",
      repository: { type: "git", url: "git+https://github.com/elehmanndev/slimrouter.git" },
      type: "module",
      bin: { slimrouter: "bin/slimrouter.mjs" },
      engines: { node: ">=22.5" },
      files: ["app", "bin", "README.md", "LICENSE"],
    },
    null,
    2,
  ) + "\n",
);
const name = execFileSync("npm", ["pack", "--silent", "--pack-destination", path.join(root, "dist")], { cwd: out, encoding: "utf8" }).trim().split("\n").pop();
console.log(path.join("dist", name));
