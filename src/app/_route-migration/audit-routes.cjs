const fs = require("node:fs");
const path = require("node:path");
const routes = require("./route-map.json");

const root = path.resolve(process.argv[2] || process.cwd());
const ignored = new Set(["node_modules", ".git", ".next", "out", "dist", "build", "coverage", "_route-migration", "_routing"]);
const sourceExt = /\.(?:tsx?|jsx?|mjs|cjs|json)$/i;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patterns = Object.entries(routes).map(([old, next]) => {
  const base = old.replace("/[slug]", "");
  return {
    old, next,
    regex: new RegExp(escape(base) + (old.includes("[slug]") ? "(?=/|[\"'`])" : "(?=$|[/?#\"'`\\s),;}])"))
  };
});
let count = 0;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isSymbolicLink() || ignored.has(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { walk(f); continue; }
    if (!sourceExt.test(e.name) || e.name.endsWith(".lock.json") || e.name === "package-lock.json") continue;
    const source = fs.readFileSync(f, "utf8");
    // Exclude the generated backwards-compatibility redirect pages.
    if (source.includes('import LegacyRouteRedirect from "@/app/_routing/LegacyRouteRedirect"')) continue;
    source.split(/\r?\n/).forEach((line, i) => {
      // Internal module imports are deliberately unchanged.
      if (/^\s*(?:import|export)\b.*(?:from\s*["']|import\s*["'])/.test(line)) return;
      const matches = patterns.filter(p => p.regex.test(line));
      if (!matches.length) return;
      count++;
      console.log(`${path.relative(root, f)}:${i + 1}`);
      console.log(`  ${line.trim()}`);
      for (const m of matches) console.log(`  Review: ${m.old} -> ${m.next}`);
    });
  }
}
walk(root);
console.log(`\n${count} candidate lines. Review UI navigation and auth guards; leave backend API endpoints unchanged.`);

if (count) process.exitCode = 1;
