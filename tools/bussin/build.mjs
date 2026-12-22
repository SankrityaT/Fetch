// Bundles the Bussin UI components Fetch uses into ui/bussin/bussin.js and bussin.css.
// Run `npm install && npm run build` here after changing anything in src. Fetch loads the
// two built files and needs nothing from this folder to run.
import { build } from "esbuild"
import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url)), out = join(here, "../../ui/bussin")
mkdirSync(out, { recursive: true })
const made = await build({
  entryPoints: [join(here, "src/fetch.tsx")], bundle: true, minify: true, format: "iife", target: "chrome130", jsx: "automatic",
  outfile: join(out, "bussin.js"), metafile: true, legalComments: "none", charset: "utf8",
  alias: { "@": join(here, "src") }, define: { "process.env.NODE_ENV": '"production"' }, loader: { ".json": "json" },
})
// Only the files that ended up in the bundle are read for class names, so the stylesheet holds nothing else.
const used = Object.keys(made.metafile.inputs).filter((f) => /src\/.*\.tsx?$/.test(f)).map((f) => f.replace(/^.*?src\//, "./src/"))
const css = readFileSync(join(here, "src/fetch.css"), "utf8")
const tmp = join(here, ".in.css"), raw = join(here, ".out.css")
writeFileSync(tmp, `${used.map((f) => `@source "${f}";`).join("\n")}\n${css}`)
execFileSync(join(here, "node_modules/.bin/tailwindcss"), ["-i", tmp, "-o", raw, "--minify"], { cwd: here, stdio: ["ignore", "ignore", "inherit"] })
// Tailwind writes its tokens on :root, where --ease-out and --font-mono would replace Fetch's own.
writeFileSync(join(out, "bussin.css"), readFileSync(raw, "utf8").replace(/:root,\s*:host\s*\{/g, ".bsn{"))
rmSync(tmp); rmSync(raw)
const kb = (f) => Math.round(readFileSync(join(out, f)).length / 1024)
console.log(`${used.length} source files, bussin.js ${kb("bussin.js")} KB, bussin.css ${kb("bussin.css")} KB`)
