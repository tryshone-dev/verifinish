import { readdir, readFile } from "node:fs/promises";
import { extname, relative, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const excludedDirectories = new Set([".git", ".npm-cache", "node_modules", "dist", "coverage"]);
const binaryExtensions = new Set([
  ".gif", ".ico", ".jpeg", ".jpg", ".pdf", ".png", ".tgz", ".webp", ".zip",
]);

const patterns = [
  ["private key", new RegExp(["-----BEGIN ", "PRIVATE KEY-----"].join(""))],
  ["AWS access key", new RegExp(["AK", "IA", "[0-9A-Z]{16}"].join(""))],
  ["GitHub token", new RegExp(["gh", "[pousr]", "_[A-Za-z0-9]{20,}"].join(""))],
  ["OpenAI-style API key", new RegExp(["s", "k-", "[A-Za-z0-9_-]{20,}"].join(""))],
  ["Slack token", new RegExp(["xo", "x[baprs]-", "[A-Za-z0-9-]{20,}"].join(""))],
  ["Stripe live secret", new RegExp(["s", "k_live_", "[A-Za-z0-9]{16,}"].join(""))],
  ["absolute macOS user path", new RegExp(["/", "Users", "/[^/\\s]+/"].join(""))],
  ["absolute Windows user path", new RegExp(["[A-Za-z]:\\\\", "Users\\\\", "[^\\\\\\s]+\\\\"].join(""))],
  ["private predecessor project name", new RegExp(["Revenue", " After ", "Dark"].join(""), "i")],
];

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const paths = [];
  for (const entry of entries) {
    if (entry.isDirectory() && excludedDirectories.has(entry.name)) continue;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) paths.push(...await collect(path));
    else if (entry.isFile() && !binaryExtensions.has(extname(entry.name).toLowerCase())) paths.push(path);
  }
  return paths;
}

const findings = [];
for (const path of await collect(root)) {
  const content = await readFile(path, "utf8");
  for (const [label, pattern] of patterns) {
    if (pattern.test(content)) findings.push({ file: relative(root, path), label });
  }
}

if (findings.length > 0) {
  console.error("Release scan failed. Review these potential disclosures:");
  for (const finding of findings) console.error(`- ${finding.file}: ${finding.label}`);
  process.exitCode = 1;
} else {
  console.log("Release content scan passed: no configured credential, private-path, or predecessor-name patterns found.");
}

console.log("This command scans current publication content only.");
console.log("A dedicated scanner must separately pass against both the working tree and complete Git history.");
