"use strict";
// Senha digitada no chat: percebe antes de sair do computador e guarda no .env, sem mandar o valor para a nuvem.
const fs = require("node:fs"), path = require("node:path");
const WORD = "senha|password|passwd|passphrase|pwd|pass|token|secret|segredo|chave(?: de| da)? (?:api|acesso)|api[ _-]?key|client[ _-]?secret|\\bpin";
// Primeiro com sinal ("a senha do ssh é X", "password: X", ou X na linha de baixo). Sem sinal ("senha X"), só as palavras logo depois.
const HEAD = `(?<![\\w$.])((?:[A-Z][A-Z0-9_]*_)?(?:${WORD}))(?![\\w(])["'\`]?`;
const STRONG = new RegExp(`${HEAD}((?:[ \\t]+(?!(?:é|eh|is|ser[áa])[ \\t])[\\p{L}\\d.()/]{1,20}){0,5}?)[ \\t]*(?:[:=]|=>|→|->|[ \\t](?:é|eh|is|ser[áa])[ \\t]|\\r?\\n)[ \\t]*(["'\`]?)([^\\s"'\`,;]{3,200})`, "giu"), WEAK = new RegExp(`${HEAD}((?:[ \\t]+[^\\s"'\`,;]{1,200}){1,6})`, "giu");
const FILL = /^(e|eh|era|foi|ser[áa]|agora|nova|novo|atual|sendo|seria|d[oae]s?|n[oa]|para?|for|of|the|to|ssh|s?ftp|vps|servidor|server|certificado|banco|root|admin|usu[áa]rio|user|e-?mail|pfx|a1|login|acesso|mysql|postgres|db|api|wifi|painel|cpanel)$/i;
const KEYS = [/\bsk-(?:or-v1-|ant-)?[\w-]{20,}/g, /\bxai-[\w-]{20,}/g, /\bnvapi-[\w-]{20,}/g, /\bAIza[\w-]{30,}/g, /\bAQ\.[\w-]{30,}/g, /\bgh[pousr]_\w{30,}/g, /\bgithub_pat_\w{30,}/g, /\bAKIA[A-Z0-9]{16}\b/g, /\bglpat-[\w-]{18,}/g, /\bxox[abp]-[\w-]{20,}/g, /\bya29\.[\w-]{30,}/g, /\bAPP_USR-[\w-]{20,}/g];
const URLS = /\b[a-z][a-z\d+.-]{1,20}:\/\/[^\s:/@]*:([^\s@/]{3,})@/gi, SSHPASS = /\bsshpass\s+-p\s*(["']?)([^\s"']{3,})\1/g;
const CODE = /^(string|number|boolean|null|undefined|true|false|none|nil|varchar|text|required|obrigat\p{L}*|opcional|optional|bcrypt|hash|env|input|field|label|senha|password|token|secret|errad\p{L}*|incorret\p{L}*|inv[áa]lid\p{L}*|esquec\p{L}*|novas?|atual|aqui|abaixo|acima|sua|minha|dele|forte|fraca|localhost)(?:\(.*|[.:;)\]!?]*)$/iu;
// Parece uma senha de verdade, e não uma palavra da frase ou um pedaço de código?
function real(v, sign) {
  if (/^[*•x.\-_]+$/i.test(v) || /^(\$|\{|<|\[|%|#\{|process\.|import\.|os\.|config\(|https?:|\.{0,2}\/)|\/.*\/|\/[\w.-]+\.\w{1,5}$|^[A-Za-z_$][\w$.]*\(.*\)|=>|\[SEGREDO|^\[/i.test(v) || CODE.test(v)) return false;
  const n = /\d/.test(v), l = /\p{L}/u.test(v), s = /[^\p{L}\d.,:;!?)]/u.test(v) || /[!?@#$%&*+=^~][^\s]/.test(v), mixed = /\p{Ll}/u.test(v) && /\p{Lu}/u.test(v.slice(1));
  if (/^\d+$/.test(v)) return !!sign && v.length >= 4; // PIN e senha de certificado costumam ser só números
  if (/^[\w.-]+\.(js|ts|tsx|jsx|php|py|vue|css|html|json|md|env|pfx|pem|com|br|io|dev)(\.\w+)?[:.]?$/i.test(v)) return false; // nome de arquivo ou site
  if (/^\p{L}+([-_]\p{L}+)+$/u.test(v) && !mixed) return false; // reset-password, nova_senha
  return v.length >= 5 && ((n && l) || s || (sign && v.length >= 6 && (mixed || sign === "aspas")));
}
// O nome da variável, pelas palavras em volta.
const NAMES = [[/ssh|servidor|server|vps|root@|sftp|deploy/i, "SSH_PASSWORD"], [/certificad|pfx|p12|\ba1\b/i, "CERT_PASSWORD"], [/banco|database|\bdb\b|mysql|postgres|maria|redis|sql/i, "DB_PASSWORD"], [/ftp/i, "FTP_PASSWORD"], [/e-?mail|smtp|imap/i, "MAIL_PASSWORD"]];
function nameOf(word, near, v, at) {
  if (/^[A-Z][A-Z0-9_]*$/.test(word) && word.includes("_")) return word; const key = /token/i.test(word) ? "TOKEN" : /chave|key/i.test(word) ? "API_KEY" : /secret|segredo/i.test(word) ? "SECRET" : "";
  if (/^gh[pousr]_|^github_pat/.test(v)) return "GITHUB_TOKEN"; if (/^AIza|^AQ\./.test(v)) return "GEMINI_API_KEY"; if (key) return key; let best = "SENHA", d = Infinity; for (const [re, n] of NAMES) for (const m of near.matchAll(new RegExp(re.source, "gi"))) { const x = Math.abs(at - m.index) + (m.index > at ? 40 : 0) + (near.slice(Math.min(m.index, at), Math.max(m.index, at)).includes("\n") ? 200 : 0); if (x < d) { d = x; best = n; } } return best; // a palavra mais perto decide
}
// Procura de novo a partir da palavra seguinte, porque uma frase pode ter mais de uma "senha".
function* again(re, t) { re.lastIndex = 0; let m; while ((m = re.exec(t))) { const at = m.index + m[1].length; yield m; re.lastIndex = at; } }
// Devolve cada segredo achado: { value, name, at }. Nunca mostra nem grava nada sozinho.
function find(text) {
  const t = String(text || "").replace(/\[SEGREDO REMOVIDO\]/g, (x) => " ".repeat(x.length)), out = []; if (t.length > 200000) return out;
  const add = (value, at, word) => { if (!value || out.some((x) => x.value === value || (at < x.at + x.value.length && at + value.length > x.at))) return; const a = Math.max(0, at - 90), line = t.slice(Math.max(a, t.lastIndexOf("\n\n", at) + 1), at + value.length + 25); let name = nameOf(word || "", line.replace(value, " ".repeat(value.length)), value, at - Math.max(a, t.lastIndexOf("\n\n", at) + 1)); const base = name; for (let i = 2; out.some((x) => x.name === name); i++) name = `${base}_${i}`; out.push({ value, name, at }); };
  for (const re of KEYS) for (const m of t.matchAll(re)) add(m[0], m.index, "chave");
  for (const m of t.matchAll(URLS)) if (!/^[<{$*]/.test(m[1])) add(m[1], m.index + m[0].lastIndexOf(m[1] + "@"), "senha");
  for (const m of t.matchAll(SSHPASS)) if (!m[2].startsWith("$")) add(m[2], m.index + m[0].lastIndexOf(m[2]), "SSH_PASSWORD");
  const trim = (v) => (/[^.!?:)][.:?)]$/.test(v) && !/\([^)]*\)$/.test(v) ? v.slice(0, -1) : v);
  for (const m of again(STRONG, t)) { const v = m[3] ? m[4] : trim(m[4]); if (real(v, m[3] ? "aspas" : "sinal")) add(v, m.index + m[0].length - m[4].length, m[1]); }
  for (const m of again(WEAK, t)) { let prev = "", at = m.index + m[0].length - m[2].length; for (const w of m[2].match(/[ \t]+[^ \t]+/g)) { const raw = w.trim(), v = trim(raw), here = at + w.length - raw.length; at += w.length; const num = /^\d{4,}$/.test(v) && !/pin/i.test(m[1]) && !/^\s*(caract|d[ií]git|vez|min|seg|dia|hora|usu|ms\b|bytes|px)/i.test(t.slice(at)); const field = prev === "e" && /^\p{Ll}+\d{0,2}$/u.test(v); prev = raw.toLowerCase(); /* "senha e email1" são nomes de campos */ if (num || (!field && real(v, ""))) { add(v, here, m[1]); break; } if (!FILL.test(raw)) break; } }
  return out.sort((a, b) => a.at - b.at);
}
const hide = (text, list, to) => list.reduce((s, x) => s.split(x.value).join(to(x)), text);
// Mostra só o começo, para você reconhecer.
const mask = (v) => (v.length < 8 ? "•".repeat(6) : v.slice(0, 2) + "••••••");
const quote = (v) => (/^[\w.\-/:@+]+$/.test(v) ? v : !v.includes("'") ? `'${v}'` : `"${v.replace(/(["\\$])/g, "\\$1")}"`);
// Valores que já estão no .env do projeto, com o nome de lá.
function known(root, list) {
  let t = ""; try { t = fs.readFileSync(path.join(root, ".env"), "utf8"); } catch { return []; } const have = entries(t); return list.flatMap((x) => { const k = have.find(([, v]) => v === x.value); return k ? [{ ...x, name: k[0] }] : []; });
}
const entries = (t) => [...t.matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)[ \t]*=[ \t]*(.*?)[ \t\r]*$/gm)].map((m) => [m[1], m[2].replace(/^(["'])(.*)\1$/, "$2")]);
// Grava no .env do projeto. Nunca troca um valor que já existe: usa outro nome. E garante que o .env fique fora do Git.
function save(root, list) {
  const f = path.join(root, ".env"); let t = ""; try { if (fs.lstatSync(f).isSymbolicLink()) throw new Error("O .env deste projeto é um atalho para outro lugar."); t = fs.readFileSync(f, "utf8"); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const nl = t.includes("\r\n") ? "\r\n" : "\n", have = new Map(entries(t)), done = []; let add = "";
  for (const x of list) { const old = [...have].find(([k, v]) => v === x.value && (k === x.name || k.startsWith(x.name + "_"))); if (old) { done.push({ ...x, name: old[0] }); continue; } let name = x.name; for (let i = 2; have.has(name) && have.get(name) !== ""; i++) name = `${x.name}_${i}`; if (have.has(name)) t = t.replace(new RegExp(`^(\\s*(?:export\\s+)?${name}\\s*=).*$`, "m"), (_, k) => k + quote(x.value)); else add += `${name}=${quote(x.value)}${nl}`; have.set(name, x.value); done.push({ ...x, name }); }
  fs.writeFileSync(f, (t && !t.endsWith("\n") && add ? t + nl : t) + add, { mode: 0o600 });
  const g = path.join(root, ".gitignore"); let ig = ""; try { ig = fs.readFileSync(g, "utf8"); } catch {} const last = ig.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^!?\/?\.env(\*|\.\*)?$/.test(l)).at(-1); if (!last || last.startsWith("!")) fs.writeFileSync(g, ig + (ig && !ig.endsWith("\n") ? "\n" : "") + ".env\n");
  return done;
}
module.exports = { find, hide, mask, save, known, quote };
