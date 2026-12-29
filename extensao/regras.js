"use strict";
// O que o agente não pode ver (.venomignore) e os comandos que você liberou ou bloqueou. Usado pelo Venom e pela trava do agente (guard.ts).
const fs = require("node:fs"), path = require("node:path");
// Em uma cópia de trabalho (git worktree), valem os arquivos do projeto original.
function origin(root) { try { const m = /^gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees[\\/]/m.exec(fs.readFileSync(path.join(root, ".git"), "utf8")); return m ? path.resolve(root, m[1]) : root; } catch { return root; } }
const own = (root, rel) => { const a = path.join(root, rel); if (fs.existsSync(a)) return a; const o = origin(root); return o === root ? a : path.join(o, rel); };
// Uma linha no formato do .gitignore vira uma expressão. Pasta é testada com "/" no fim.
function rule(line) {
  let s = line.replace(/\r$/, "").replace(/(?<!\\)\s+$/, ""), not = false; if (!s || s[0] === "#") return null; if (s[0] === "!") { not = true; s = s.slice(1); } s = s.replace(/^\\(?=[#!])/, "");
  const dir = s.endsWith("/"); s = s.replace(/\/+$/, ""); const deep = !s.includes("/"); s = s.replace(/^\//, ""); if (!s) return null; let re = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]; if (c === "*") { if (s[i + 1] === "*") { while (s[i + 1] === "*") i++; if (s[i + 1] === "/") { i++; re += "(?:.*/)?"; } else re += ".*"; } else re += "[^/]*"; }
    else if (c === "?") re += "[^/]"; else if (c === "[" && s.indexOf("]", i + 2) > 0) { const j = s.indexOf("]", i + 2); re += "[" + s.slice(i + 1, j).replace(/^!/, "^").replace(/\\/g, "\\\\") + "]"; i = j; }
    else { if (c === "\\" && i + 1 < s.length) i++; re += s[i].replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&"); }
  }
  return { not, re: new RegExp(`^${deep ? "(?:.*/)?" : ""}${re}${dir ? "/.*" : "(?:/.*)?"}$`, "i"), base: s.split("/").filter((x) => !/^\*+$/.test(x)).pop() || "*" };
}
const cache = new Map(), NONE = { list: [], test: () => false };
function ignored(root) {
  const f = own(root, ".venomignore"); let st; try { st = fs.statSync(f); } catch (e) { if (e.code === "ENOENT" || e.code === "ENOTDIR") return NONE; throw e; }
  const key = st.mtimeMs + ":" + st.size, old = cache.get(f); if (old?.key === key) return old.v;
  const list = fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "").split("\n").map(rule).filter(Boolean);
  const v = { list, test: (rel) => { let hit = false; const p = String(rel).replace(/\\/g, "/").replace(/^\.\//, ""); if (!p || p === "/") return false; for (const r of list) if (r.re.test(p)) hit = !r.not; return hit; } };
  cache.set(f, { key, v }); return v;
}
// O arquivo está escondido? Aceita caminho completo.
function hides(root, file) { if (!root) return false; const g = ignored(root); if (!g.list.length) return false; const r = path.relative(root, file); return !!r && !r.startsWith("..") && !path.isAbsolute(r) && (g.test(r) || g.test(r + "/")); }
// Opções para o grep -r e o git diff também pularem. Devolve undefined se algum nome não couber com segurança no comando.
function skips(root) { const l = ignored(root).list.filter((r) => !r.not); if (l.some((r) => /['"\\\n]/.test(r.base))) return; return { grep: l.map((r) => ` --exclude='${r.base}' --exclude-dir='${r.base}'`).join(""), git: l.map((r) => ` ':(exclude,icase,glob)**/${r.base}' ':(exclude,icase,glob)**/${r.base}/**'`).join("") }; }

const tidy = (s) => String(s || "").trim().replace(/\s+/g, " ");
// Liberado: cada parte do comando precisa bater com uma linha da lista. Na dúvida, não bate e o Venom pergunta.
function allowed(cmd, list) {
  let s = String(cmd || "").trim(); if (!s || !list?.length || /[`$<\n\r]/.test(s)) return false; s = s.replace(/2>&1/g, " "); if (/>/.test(s) || /(^|[^&])&(?!&)/.test(s.replace(/&&/g, " ; "))) return false;
  const pats = list.map(tidy).filter((p) => !badAllow(p)); return s.split(/&&|\|\||[;|]/).map(tidy).every((x) => x && pats.some((p) => (p.endsWith(" *") ? x === p.slice(0, -2) || x.startsWith(p.slice(0, -1)) : x === p)));
}
const ANY = new Set("sh bash zsh cmd powershell pwsh sudo su doas rm del rd rmdir erase eval exec xargs env find ssh scp curl wget start node deno python python3 py ruby perl npx pnpx bunx dlx reg".split(" ")), SUB = new Set("git npm pnpm yarn bun docker kubectl php composer cargo go dotnet pip gh aws gcloud make".split(" "));
// Uma linha larga demais liberaria qualquer coisa. Devolve o motivo da recusa.
function badAllow(p) {
  p = tidy(p); if (!p) return "Escreva um comando."; if (/[`$<>|;&]/.test(p)) return "Escreva um comando só, sem &&, | ou >."; const w = p.split(" "), star = p.indexOf("*"); if (star >= 0 && star !== p.length - 1) return "O * só pode ficar no fim."; if (star >= 0 && !p.endsWith(" *")) return "Deixe um espaço antes do *."; if (star < 0) return "";
  const n = w[0].replace(/^.*[\\/]/, "").replace(/\.(exe|cmd|bat)$/i, "").toLowerCase(); if (n === "*" || ANY.has(n)) return `"${p}" liberaria qualquer coisa. Escreva o comando inteiro, sem *.`; if (SUB.has(n) && w.length < 3) return `"${p}" libera coisas demais. Diga também o subcomando, por exemplo ${n === "git" ? "git fetch *" : n + " run *"}.`; return "";
}
// Bloqueado: vale se aparecer em qualquer lugar do comando, com ou sem aspas.
function blocked(cmd, list) {
  const s = tidy(String(cmd || "").replace(/["'^\\]/g, "").replace(/\.(exe|cmd|bat)(?=\s|$)/gi, "")).toLowerCase();
  return (list || []).map((p) => tidy(p).replace(/ ?\*$/, "").replace(/["']/g, "").toLowerCase()).filter(Boolean).find((p) => new RegExp(`(^|[\\s;&|(){}/=])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[\\s;&|(){}])`).test(s));
}
// Outros projetos que o agente pode ler. Pede sempre a pasta do projeto, nunca o disco inteiro nem a sua pasta de usuário.
const os = require("node:os"), MARKS = [".git", "package.json", "composer.json", "pyproject.toml", "requirements.txt", "go.mod", "Cargo.toml", "pom.xml", "build.gradle", "Gemfile", "artisan", "AGENTS.md", ".venom"], win = process.platform === "win32", low = (p) => (win ? p.toLowerCase() : p);
const within = (d, p) => { const r = path.relative(low(d), low(p)); return r === "" || (r !== ".." && !r.startsWith(".." + path.sep) && !path.isAbsolute(r)); };
const realOf = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
function broad(d) {
  d = realOf(d); if (/^[\\/]{2}/.test(d) || path.dirname(d) === d) return true; const h = realOf(os.homedir()); if (within(d, h)) return true;
  if (within(h, d)) { const one = path.relative(h, d).split(path.sep)[0]; if (one.startsWith(".") || /^appdata$|^library$/i.test(one)) return true;
    return /^(onedrive[^\\/]*[\\/]?)?(desktop|documents|downloads|pictures|videos|music|documentos|imagens|m[uú]sicas?|v[ií]deos|[aá]rea de trabalho)?$/i.test(path.relative(h, d)); } // pastas gerais: só o projeto dentro delas
  return win ? [process.env.SystemRoot, process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.ProgramData].some((x) => x && within(x, d)) || /^[a-z]:\\users(\\[^\\]+)?$/i.test(d) : /^\/(etc|proc|sys|dev|boot|bin|sbin|usr|lib\w*|var|run)(\/|$)|^\/home(\/[^/]+)?$|^\/Users(\/[^/]+)?$/.test(d);
}
// Pasta do projeto a que o arquivo pertence. Sem sinal de projeto, a própria pasta. Devolve undefined se seria ampla demais.
function folderOf(p) {
  let st; try { st = fs.statSync(p); } catch { return; } const start = realOf(st.isDirectory() ? p : path.dirname(p)); let near;
  for (let d = start, i = 0; i < 12 && !broad(d); i++) { if (fs.existsSync(path.join(d, ".git"))) return d; if (!near && MARKS.some((m) => fs.existsSync(path.join(d, m)))) near = d; const up = path.dirname(d); if (up === d) break; d = up; }
  const r = near || start; return broad(r) ? undefined : r;
}
// Caminhos completos citados no pedido, que existem no computador. Aceita espaço no nome.
function paths(text) {
  const out = new Set(), t = String(text || ""), re = win ? /(?<![A-Za-z0-9])[A-Za-z]:[\\/](?=[^\s\\/])/g : /(?<![\w./:~-])\/(?=[\w.])/g; for (const m of [...t.matchAll(re)].slice(0, 20)) { let s = t.slice(m.index, m.index + 260).split(/[\n\r"'`<>|?*]/)[0]; const next = win ? s.slice(3).search(/[A-Za-z]:[\\/]/) : -1; if (next >= 0) s = s.slice(0, next + 3); for (let i = 0; i < 40 && s.length > 3; i++) { const x = s.replace(/[\s,.;:)\]}]+$/, ""); if (x.length > 3 && fs.existsSync(x)) { out.add(path.resolve(x)); break; } const c = Math.max(...[" ", ",", ";", ")", ":"].map((y) => x.lastIndexOf(y))); if (c < 3) break; s = x.slice(0, c); } } return [...out];
}
module.exports = { broad, folderOf, paths, within, origin, own, ignored, hides, skips, allowed, badAllow, blocked };
