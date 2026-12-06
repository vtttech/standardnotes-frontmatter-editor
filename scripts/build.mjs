// Builds the plugin into dist/: the bundled script, the page and styles, and
// ext.json (the descriptor Standard Notes installs from).
//
// BASE_URL is where dist/ will be served from; it must end with "/".
// Default: http://localhost:8001/ (matches `npm run serve`).
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const base = process.env.BASE_URL ?? "http://localhost:8001/";
if (!base.endsWith("/")) throw new Error("BASE_URL must end with /");

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2019",
  outfile: "dist/main.js",
  legalComments: "linked",
});
cpSync("public", "dist", { recursive: true });

const ext = {
  identifier: "com.vtttech.frontmatter-editor",
  name: "Frontmatter MD Editor",
  content_type: "SN|Component",
  area: "editor-editor",
  version: pkg.version,
  description: pkg.description,
  url: `${base}index.html`,
  latest_url: `${base}ext.json`,
  marketing_url: pkg.homepage,
};
writeFileSync("dist/ext.json", `${JSON.stringify(ext, null, 2)}\n`);
console.log(`Built dist/ (install link: ${base}ext.json)`);
