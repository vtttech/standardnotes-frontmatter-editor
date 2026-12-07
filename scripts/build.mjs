// Builds the plugin into dist/: the bundled script, the page and styles, and
// the descriptors Standard Notes installs from (see below).
//
// BASE_URL is where dist/ will be served from; it must end with "/".
// Default: http://localhost:8001/ (matches `npm run serve`).
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const base = process.env.BASE_URL ?? "http://localhost:8001/";
if (!base.endsWith("/")) throw new Error("BASE_URL must end with /");

// The Standard Notes Android app loads its web view from file://, so the
// editor sees the app's origin as "null", and component-relay 2.2.2 (the
// latest on npm) then calls postMessage(message, "null"), which throws: no
// request ever reaches the app and the note never opens. Upstream fixed this
// in component-relay commit 632daf1 ("fix: fix null target origin on
// postMessage"), which isn't on npm yet. This applies the same change.
// Remove once a fixed version is published to npm.
const RELAY_BUG = "this.contentWindow.parent.postMessage(o,this.component.origin)";
const RELAY_FIX =
  'this.contentWindow.parent.postMessage(o,this.component.origin&&"null"!==this.component.origin?this.component.origin:"*")';
const relayNullOriginFix = {
  name: "relay-null-origin-fix",
  setup(b) {
    b.onLoad({ filter: /component-relay[\\/]dist[\\/]dist\.js$/ }, (args) => {
      const source = readFileSync(args.path, "utf8");
      if (source.includes('"null"!==this.component.origin')) return { contents: source, loader: "js" }; // already fixed
      if (source.split(RELAY_BUG).length !== 2) {
        throw new Error("component-relay changed: the null-origin fix no longer applies. Check scripts/build.mjs.");
      }
      return { contents: source.replace(RELAY_BUG, RELAY_FIX), loader: "js" };
    });
  },
};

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
  plugins: [relayNullOriginFix],
});
cpSync("public", "dist", { recursive: true });

// Version the page's files so a phone's cache can't keep serving an old
// build after an update, and show the version in the frontmatter panel.
const v = encodeURIComponent(pkg.version);
const page = readFileSync("dist/index.html", "utf8")
  .replace('src="main.js"', `src="main.js?v=${v}"`)
  .replace('href="style.css"', `href="style.css?v=${v}"`)
  .replace("__VERSION__", pkg.version);
if (!page.includes(`main.js?v=${v}`) || !page.includes(`style.css?v=${v}`) || page.includes("__VERSION__")) {
  throw new Error("index.html: couldn't version main.js, style.css or the version label");
}
writeFileSync("dist/index.html", page);

// Standard Notes remembers a note's editor by identifier, and an installed
// plugin checks its latest_url for updates. So each identifier gets its own
// descriptor file and the address never changes identifier under a note.
//   frontmatter-md-editor.json: the current identifier (install this one).
//   ext.json: the old identifier, kept only so notes still set to it keep
//   opening until they are moved. Remove once no install needs it.
const MANIFEST = "frontmatter-md-editor.json";
const descriptor = (identifier, name, file) => ({
  identifier,
  name,
  content_type: "SN|Component",
  area: "editor-editor",
  version: pkg.version,
  description: pkg.description,
  url: `${base}index.html?v=${v}`,
  latest_url: `${base}${file}`,
  marketing_url: pkg.homepage,
});
const write = (file, ext) => writeFileSync(`dist/${file}`, `${JSON.stringify(ext, null, 2)}\n`);
write(MANIFEST, descriptor("frontmatter-md-editor", "Frontmatter MD Editor", MANIFEST));
write("ext.json", descriptor("com.vtttech.frontmatter-editor", "Frontmatter MD Editor (old)", "ext.json"));
console.log(`Built dist/ (install link: ${base}${MANIFEST})`);
