import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectDir = resolve(fileURLToPath(new URL("..", import.meta.url)));
const distDir = resolve(projectDir, "dist");
const manifestPath = resolve(distDir, "manifest.json");

if (!existsSync(manifestPath)) {
  throw new Error("dist/manifest.json is missing. Build the extension before packaging.");
}

const { version } = JSON.parse(readFileSync(manifestPath, "utf8"));
if (!version) {
  throw new Error("dist/manifest.json must declare an extension version.");
}

const archivePath = resolve(projectDir, `chrome-extension-ascend-${version}.zip`);
const relativeArchivePath = `chrome-extension-ascend-${version}.zip`;

execFileSync("tar", ["-a", "-c", "-f", archivePath, "."], {
  cwd: distDir,
  stdio: "inherit",
});

console.log(`Created ${relativeArchivePath}`);
