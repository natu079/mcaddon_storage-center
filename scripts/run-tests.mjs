import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, "build");
const packOut = join(outDir, "pack.test.mjs");

mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: [join(root, "test", "logic.test.ts")],
  outfile: packOut,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "es2022",
  sourcemap: "inline",
  logLevel: "info",
});

execFileSync(process.execPath, ["--test", packOut], {
  cwd: root,
  stdio: "inherit",
});
