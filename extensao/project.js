"use strict";
// Lista e busca nos arquivos do projeto. Tudo local.
const fs = require("node:fs"), path = require("node:path"), cp = require("node:child_process");
const { ignored, hides } = require("./regras.js");
const SKIP = new Set(["node_modules", "vendor", ".git", "storage", "dist", "build", ".next", ".nuxt", ".svelte-kit", ".turbo", ".output", "target", "venv", ".dart_tool", ".gradle", "Pods", ".idea", ".vscode", "coverage", "__pycache__", ".venv"]);
const TEXT = /\.(php|js|mjs|cjs|ts|jsx|tsx|vue|svelte|py|rb|go|java|kt|cs|rs|sql|css|scss|html?|json|ya?ml|md|mdx|xml|sh|ps1|toml|twig|astro|c|h|cc|cpp|hpp|dart|swift|scala|lua|exs?|prisma|graphql|gql|less|cts|mts)$/i;
const SECRET = /(^|[\\/])(\.env(?!\.(example|sample|dist)$)[^\\/]*|id_(rsa|ed25519|ecdsa)[^\\/]*|[^\\/]*\.(pem|key|pfx|p12))$/i;
async function walk(root, max = 5000, top = root) {
  const hid = ignored(top), up = path.relative(top, root).replace(/\\/g, "/"), at = (r) => (up ? up + "/" + r : r); // o que está no .venomignore não aparece em lugar nenhum
  const out = [], q = [[root, 0]];
  while (q.length && out.length < max) {
    const [d, n] = q.shift(), list = await fs.promises.readdir(d, { withFileTypes: true }).catch(() => []);
    for (const e of list.sort((a, b) => a.name.localeCompare(b.name))) { const f = path.join(d, e.name), rel = path.relative(root, f).replace(/\\/g, "/"); if (e.isDirectory()) { if (!SKIP.has(e.name) && n < 12 && !hid.test(at(rel) + "/")) q.push([f, n + 1]); } else if (e.isFile() && !SECRET.test(rel) && !hid.test(at(rel))) out.push(rel); if (out.length >= max) break; }
  }
  return out;
}
const STOP = new Set("a o e de do da dos das em no na nos nas um uma para por com que se ao os as como mais seja quando onde este esta esse essa isso ele ela meu minha the and for this that with from function return const let var public class new null true false import export default arquivo codigo crie criar faca fazer troque mude adicione corrija coloque quero preciso projeto funcao linha".split(" "));
const words = (s) => s.replace(/([a-z\d])([A-Z])/g, "$1 $2").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(oes|aes)$/, "ao").replace(/(?<=.{3})s$/, ""));
class Index {
  constructor(root) { this.root = root; this.docs = new Map(); }
  async refresh() {
    const files = (await walk(this.root)).filter((f) => TEXT.test(f) && !/(\.min\.|package-lock|composer\.lock|yarn\.lock|pnpm-lock)/.test(f)), live = new Set(files);
    for (const f of this.docs.keys()) if (!live.has(f)) this.docs.delete(f);
    for (const f of files) {
      const st = await fs.promises.stat(path.join(this.root, f)).catch(() => null); if (!st || st.size > 200000) continue;
      const old = this.docs.get(f); if (old && old.m === st.mtimeMs) continue;
      const text = await fs.promises.readFile(path.join(this.root, f), "utf8").catch(() => ""), tf = new Map(); let len = 0;
      for (const w of words(text)) { tf.set(w, (tf.get(w) || 0) + 1); len++; }
      this.docs.set(f, { m: st.mtimeMs, tf, len, name: new Set(words(f)) });
    }
  }
  // BM25 simples, com peso extra para o nome do arquivo.
  async search(query, n = 5) {
    await this.refresh(); const q = [...new Set(words(query))], N = this.docs.size; if (!q.length || !N) return [];
    let avg = 0; const df = new Map(); for (const d of this.docs.values()) { avg += d.len; for (const w of q) if (d.tf.has(w) || d.name.has(w)) df.set(w, (df.get(w) || 0) + 1); } avg = avg / N || 1;
    const hits = [];
    for (const [f, d] of this.docs) { let s = 0; for (const w of q) { const k = df.get(w); if (!k) continue; const idf = Math.log(1 + (N - k + 0.5) / (k + 0.5)), t = d.tf.get(w) || 0; s += idf * ((t * 2.2) / (t + 1.2 * (0.25 + 0.75 * (d.len / avg))) + (d.name.has(w) ? 2.5 : 0)); } if (/\.(md|json|ya?ml|css)$/i.test(f)) s *= 0.6; if (s > 0) hits.push([s, f]); }
    hits.sort((a, b) => b[0] - a[0]); const top = hits[0]?.[0] || 0;
    return Promise.all(hits.filter((h) => h[0] > top * 0.35).slice(0, n).map(async ([, f]) => { const L = (await fs.promises.readFile(path.join(this.root, f), "utf8").catch(() => "")).split(/\r?\n/), best = L.map((l, i) => [words(l).filter((w) => q.includes(w)).length, i, l.trim().slice(0, 120)]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 3).sort((a, b) => a[1] - b[1]); return { file: f, lines: best.map((x) => `${x[1] + 1}: ${x[2]}`) }; }));
  }
}
function suggestTest(root) {
  for (const f of ["teste.js", "test.js"]) if (fs.existsSync(path.join(root, f)) && !fs.existsSync(path.join(root, "package.json"))) return "node " + f;
  try { const s = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).scripts?.test; const pm = [["pnpm-lock.yaml", "pnpm"], ["yarn.lock", "yarn"], ["bun.lock", "bun run"], ["bun.lockb", "bun run"]].find(([f]) => fs.existsSync(path.join(root, f)))?.[1] || "npm"; if (s && !/no test specified/.test(s)) return pm + " test"; const all = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).scripts || {}, k = ["typecheck", "type-check", "check", "lint"].find((x) => all[x]); if (k) return `${pm === "bun run" ? "bun" : pm} run ${k}`; if (fs.existsSync(path.join(root, "tsconfig.json")) && fs.existsSync(path.join(root, "node_modules/typescript"))) return "npx --no-install tsc --noEmit"; } catch {}
  if (fs.existsSync(path.join(root, "artisan"))) return "php artisan test";
  if (fs.existsSync(path.join(root, "vendor/bin/phpunit"))) return "php vendor/bin/phpunit";
  const e = (f) => fs.existsSync(path.join(root, f)); if (e("go.mod")) return "go test ./..."; if (e("Cargo.toml")) return "cargo test"; if (e("pytest.ini") || e("conftest.py") || e("tests/conftest.py") || (e("pyproject.toml") && e("tests"))) return "python -m pytest -q"; if (e(".rspec")) return "bundle exec rspec"; try { if (fs.readdirSync(root).some((f) => /\.(?:sln|csproj)$/i.test(f))) return "dotnet test"; } catch {}
  return "";
}
// Testes costumam limpar o banco. Se o .env não for claramente local, avisa.
function risky(root) {
  const files = [""]; try { for (const e of fs.readdirSync(root, { withFileTypes: true })) if (e.isDirectory() && !e.name.startsWith(".") && !SKIP.has(e.name)) files.push(e.name); } catch {}
  for (const dir of files.slice(0, 60)) for (const name of [".env", ".env.local"]) {
    let t = ""; try { t = fs.readFileSync(path.join(root, dir, name), "utf8"); } catch { continue; } const which = path.join(dir, name).replace(/\\/g, "/"), local = /^(localhost|127\.0\.0\.1|::1|\[::1\]|0\.0\.0\.0|mysql|db|mariadb|postgres|pgsql|host\.docker\.internal)$/i;
    for (const m of t.matchAll(/^[ \t]*(?:export[ \t]+)?([\w.]+)[ \t]*=[ \t]*["']?([^"'\r\n#]*)/gm)) {
      const k = m[1], v = m[2].trim(); if (!v) continue;
      if (/(^|_)(APP_ENV|NODE_ENV|ENV|ENVIRONMENT|AMBIENTE)$|_(ENV|AMBIENTE)_|^(ENV|ENVIRONMENT|AMBIENTE)_/i.test(k) && /^prod/i.test(v) || /(^|_)TP_?AMB$|(^|_)AMBIENTE$/i.test(k) && v === "1") return `o ${which} diz que este é o ambiente de produção`;
      if (/(^|_)DB_HOST$/i.test(k) && !local.test(v)) return `o ${which} aponta para um banco de dados que não é o do seu PC`;
      if (/(DATABASE|DB|POSTGRES|MYSQL|MONGO\w*)_?(URL|URI)$/i.test(k) && /^[a-z+]+:\/\//i.test(v)) { const h = /^[a-z+]+:\/\/(?:[^@/]*@)?(\[[^\]]+\]|[^:/?,]+)/i.exec(v)?.[1]; if (h && !/^(file|sqlite)/i.test(v) && !local.test(h)) return `o ${which} aponta para um banco de dados que não é o do seu PC`; }
    }
  }
  return "";
}
function runTest(cmd, root, signal, ms = 180000) {
  return new Promise((ok) => {
    let out = ""; const p = cp.spawn(cmd, { cwd: root, shell: true, windowsHide: true, detached: process.platform !== "win32", env: { ...process.env, CI: "1", NO_COLOR: "1", FORCE_COLOR: "0" } }), add = (d) => (out = (out + d).slice(-20000));
    const kill = () => { try { if (process.platform === "win32") cp.spawn("taskkill", ["/pid", String(p.pid), "/T", "/F"], { windowsHide: true }); else process.kill(-p.pid, "SIGKILL"); } catch {} };
    const t = setTimeout(() => { add("\n[passou do tempo limite]"); kill(); }, ms); signal?.addEventListener("abort", kill);
    p.stdout.on("data", add); p.stderr.on("data", add); p.on("error", (e) => add(e.message));
    p.on("close", (code) => { clearTimeout(t); ok({ ok: code === 0, code, out: out.replace(/\x1b\[[0-9;]*m/g, "").trim() }); });
  });
}
// Regras do projeto: AGENTS.md ou CLAUDE.md. Sem eles, aproveita as que valem sempre no Cursor.
function rules(root) {
  const read = (f) => { try { return fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "").trim(); } catch { return ""; } }; for (const f of ["AGENTS.md", "CLAUDE.md"]) { const t = read(path.join(root, f)); if (t) return t.slice(0, 8000); }
  const out = [read(path.join(root, ".cursorrules"))], d = path.join(root, ".cursor", "rules"); let l = []; try { l = fs.readdirSync(d).filter((f) => /\.mdc?$/.test(f)).sort(); } catch {}
  for (const f of l) { const t = read(path.join(d, f)), m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(t); if (!m || /alwaysApply:\s*true/.test(m[1])) out.push(m ? t.slice(m[0].length).trim() : t); } return out.filter(Boolean).join("\n\n").slice(0, 8000);
}
module.exports = { hides, TEXT, rules, walk, Index, suggestTest, risky, runTest, SECRET, words };
