"use strict";
// Pedidos pequenos e rápidos para o Tab, nas nuvens que você já conectou. Nunca usa provedor pago por uso.
// Na primeira vez cronometra cada modelo com uma edição fácil e fica com o mais rápido que acertar.
const crypto = require("node:crypto"), others = require("./providers.js"), cloud = require("./cloud.js");
const SYS = `Você prevê a próxima edição de um programador. Recebe o arquivo, as mudanças recentes e um trecho com linhas numeradas; <|cursor|> marca o cursor.
Diga a edição mais provável: terminar o que ele está digitando no cursor, ou repetir em outras linhas do trecho a mesma mudança que ele começou. Se a mudança se repete, dê um bloco por linha, no máximo 6.
Troque só o que se refere à mesma coisa: um parâmetro ou uma variável local com o mesmo nome antigo continua como está, e quem usa esse parâmetro também.
Formato de cada bloco, sem mais nada:
L12-L13
<texto novo que substitui da linha 12 à 13, com a indentação certa>
Exemplo: se a linha 7 é "7|  return preco;" e ele trocou preco por valor na linha 5, a resposta é:
L7
  return valor;
Para inserir linhas depois da linha 12 sem trocar nada, use L12+ na primeira linha.
Nunca desfaça o que ele acabou de mudar. Não explique, não use crases e não copie os números das linhas. Se nada for claramente necessário, responda só: nada`;
const TRY = "Arquivo: conta.js\n\nMudanças recentes:\nconta.js, linha 1\n- function soma(total) {\n+ function soma(valor) {\n\nTrecho:\n1|function soma(valor<|cursor|>) {\n2|  return total + 1;\n3|}";
const lite = (n) => /flash-lite/.test(n) && !/preview|exp|\d{3}$/.test(n), ver = (n) => Number(/gemini-([\d.]+)/.exec(n)?.[1] || 0);
// Pedidos por minuto e por dia que o Tab pode gastar em cada plano, para sobrar cota para o agente.
const CAP = { gemini: [8, 300], opencode: [60, 4000], zai: [10, 400] };

class Fast {
  constructor(h) { Object.assign(this, h); this.off = new Map(); this.used_ = new Map(); this.plain = new Set(); this.session = crypto.randomUUID(); }
  async all() {
    const key = await this.gemini(), out = []; if (key) { if (this.gk !== key || !this.names) { this.names = await cloud.models(key).catch(() => null); this.gk = key; } for (const m of (this.names || []).filter(lite).sort((a, b) => ver(b) - ver(a)).slice(0, 2)) out.push({ id: "gemini", model: m, name: m, key }); }
    const more = await this.extra(), go = more.find((x) => /^opencode\//.test(x.model)); for (const x of more) { const s = others.split(x.model); if ((s.id === "opencode" && /flash/.test(s.model)) || s.id === "zai") out.push({ id: s.id, model: s.model, name: x.model, key: x.key }); }
    if (go && !out.some((x) => x.model === "hy4-flash")) out.push({ id: "opencode", model: "hy4-flash", name: "opencode/hy4-flash", key: go.key }); return out;
  }
  room(c) { const [min, day] = CAP[c.id], now = Date.now(), l = (this.used_.get(c.name) || []).filter((t) => now - t < 864e5); this.used_.set(c.name, l); return (this.off.get(c.name) || 0) < now && l.length < day && l.filter((t) => now - t < 60000).length < min; }
  async one(c, sys, text, signal, ms = 6000) {
    const t0 = Date.now(), sig = AbortSignal.any([signal, AbortSignal.timeout(ms)].filter(Boolean)); this.used_.set(c.name, [...(this.used_.get(c.name) || []), t0]); const { body } = cloud.scrub(JSON.stringify([sys, text]), this.secrets()), [s, u] = JSON.parse(body); let r, t;
    for (let i = 0; i < 2; i++) {
      const bare = this.plain.has(c.name); if (c.id === "gemini") r = await fetch(`${cloud.host()}/v1beta/models/${c.model}:generateContent`, { method: "POST", signal: sig, headers: { "content-type": "application/json", "x-goog-api-key": c.key }, body: JSON.stringify({ systemInstruction: { parts: [{ text: s }] }, contents: [{ role: "user", parts: [{ text: u }] }], generationConfig: { temperature: 0, maxOutputTokens: 1200, ...(bare ? {} : { thinkingConfig: { thinkingLevel: "minimal" } }) } }) });
      else r = await fetch(others.URLS[c.id] + "/chat/completions", { method: "POST", signal: sig, redirect: "error", headers: others.head(c.key, c.id === "opencode" ? this.session : ""), body: JSON.stringify({ model: c.model, messages: [{ role: "system", content: s }, { role: "user", content: u }], max_tokens: 1200, stream: false, ...(bare ? {} : /^glm-5/.test(c.model) ? { reasoning_effort: "low" } : { thinking: { type: "disabled" } }) }) });
      t = await r.text(); if (r.status === 400 && !bare) { this.plain.add(c.name); continue; } break;
    }
    if (!r.ok) { const day = /per.?day|daily|weekly|monthly|usage limit/i.test(t); this.off.set(c.name, Date.now() + (r.status === 429 && !day ? 60000 : 3600000)); this.log(`tab: ${c.name} respondeu ${r.status}`); throw new Error(`respondeu ${r.status}: ${others.said(t).slice(0, 120)}`); }
    const j = JSON.parse(t), g = c.id === "gemini", m = j.usageMetadata, w = j.usage, out = g ? (j.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("") : String(j.choices?.[0]?.message?.content || "").replace(/^\s*<think>[\s\S]*?<\/think>/, "");
    this.used({ model: c.name, in: g ? m?.promptTokenCount : w?.prompt_tokens, cached: g ? m?.cachedContentTokenCount : w?.prompt_tokens_details?.cached_tokens, out: g ? (m?.candidatesTokenCount || 0) + (m?.thoughtsTokenCount || 0) : w?.completion_tokens, ms: Date.now() - t0 }); return { text: out, ms: Date.now() - t0 };
  }
  // Mede uma vez por dia. Guarda só o nome do modelo e o tempo.
  async rank(again) {
    const list = await this.all(), id = list.map((c) => c.name).join(), old = this.memory(); if (!again && old?.id === id && Date.now() - old.at < 864e5) return list.filter((c) => old.ms[c.name]).sort((a, b) => old.ms[a.name] - old.ms[b.name]);
    return (this.testing ??= (async () => { const ms = {}, bad = {}, fine = (r) => { const e = parseAll(r.text)[0]; return e?.from === 2 && /return valor \+ 1/.test(e.lines.join()); }; await Promise.all(list.map(async (c) => { try { const r = await this.one(c, SYS, TRY, null, 9000); if (!fine(r)) { bad[c.name] = `errou o teste em ${(r.ms / 1000).toFixed(1).replace(".", ",")} s, com ${JSON.stringify(r.text.trim().slice(0, 60))}`; this.log(`tab: ${c.name} errou em ${r.ms} ms: ${JSON.stringify(r.text.slice(0, 120))}`); return; } const again = await this.one(c, SYS, TRY, null, 9000).catch(() => r); ms[c.name] = Math.min(r.ms, again.ms); this.log(`tab: ${c.name} acertou em ${r.ms} e ${again.ms} ms`); } catch (e) { bad[c.name] = e.name === "TimeoutError" ? "passou de 9 s" : String(e.message).slice(0, 160); this.log(`tab: ${c.name} não serviu (${String(e.message).slice(0, 80)})`); } })); await this.memory({ id, at: Date.now(), ms, bad }); return list.filter((c) => ms[c.name]).sort((a, b) => ms[a.name] - ms[b.name]); })().finally(() => (this.testing = null)));
  }
  // Sem medição ainda: começa a medir e, enquanto isso, o Tab segue sem a nuvem.
  async ready() { const list = await this.all(), old = this.memory(), id = list.map((c) => c.name).join(); if (old?.id === id && Date.now() - old.at < 864e5) return Object.keys(old.ms).length > 0; this.rank().catch(() => {}); return false; }
  async ask(text, signal) {
    let last; for (const c of await this.rank()) { if (!this.room(c)) continue; if (signal.aborted) break; try { const r = await this.one(c, SYS, text, signal); this.last = { name: c.name, ms: r.ms }; this.log(`tab ${c.name} ${r.ms} ms`); return r.text; } catch (e) { if (signal.aborted) throw e; last = e; if (e.name === "TimeoutError") this.off.set(c.name, Date.now() + 120000); } }
    throw last || new Error("nenhuma nuvem rápida disponível agora");
  }
}
// Lê "L12-L13" ou "L12+" e o texto novo. Aceita também "L12: texto" e linhas devolvidas com o número na frente.
function parse(t) {
  const l = String(t || "").replace(/\r/g, "").replace(/<\|cursor\|>/g, "").split("\n").filter((x) => !/^\s*```/.test(x)); while (l.length && !l[0].trim()) l.shift(); while (l.length && !l.at(-1).trim()) l.pop(); if (!l.length || /^\s*nada\.?\s*$/i.test(l[0])) return null;
  const num = (x) => /^\s*L?(\d+)\|(.*)$/.exec(x), rows = l.map(num); if (rows.every(Boolean) && rows.every((r, i) => +r[1] === +rows[0][1] + i)) return { from: +rows[0][1], to: +rows.at(-1)[1], lines: rows.map((r) => r[2]) };
  const k = l.slice(0, 3).findIndex((x) => /^\s*(?:linhas?\s+)?L?\d+\s*(?:\+|(?:-|–|a)\s*L?\d+)?\s*:?\s*$/i.test(x)); if (k < 0) { const m = /^\s*L(\d+): ?(.*)$/.exec(l[0]); return m && l.length === 1 ? { from: +m[1], to: +m[1], lines: [m[2]] } : null; }
  const m = /L?(\d+)\s*(?:(\+)|(?:-|–|a)\s*L?(\d+))?\s*:?\s*$/i.exec(l[k]); let lines = l.slice(k + 1); if (lines.length && lines.every(num)) lines = lines.map((x) => num(x)[2]); const from = +m[1]; return m[2] ? { from, plus: true, lines } : { from, to: +(m[3] || m[1]), lines };
}
// Vários blocos seguidos: separa pelos cabeçalhos "L8". Blocos que se cruzam ou fora de ordem são ignorados.
function parseAll(t) {
  const l = String(t || "").replace(/\r/g, "").split("\n"), out = []; let cur = []; const push = () => { const e = parse(cur.join("\n")); if (e && !out.some((o) => e.from <= (o.to || o.from) && (e.to || e.from) >= o.from)) out.push(e); cur = []; };
  for (const x of l) { if (/^\s*L\d+\s*(\+|(-|–)\s*L?\d+)?\s*:?\s*$/.test(x) && cur.some((y) => y.trim())) push(); cur.push(x); } push(); return out.slice(0, 8);
}
// Aplica a edição no trecho e devolve o trecho inteiro, no formato que o leitor de edições já conhece.
function apply(e, win, s) { if (!e) return null; const a = e.from - 1 - s; if (a < 0 || a >= win.length) return null; if (e.plus) return e.lines.length ? [...win.slice(0, a + 1), ...e.lines, ...win.slice(a + 1)].join("\n") : null; const b = e.to - 1 - s; if (b < a || b >= win.length) return null; return [...win.slice(0, a), ...e.lines, ...win.slice(b + 1)].join("\n"); }
// De baixo para cima, para uma edição não mudar o número da linha das outras.
function applyAll(list, win, s) { let w = win.join("\n"), any = false; for (const e of [...list].sort((a, b) => b.from - a.from)) { const r = apply(e, w.split("\n"), s); if (r !== null) { w = r; any = true; } } return any ? w : null; }
module.exports = { Fast, SYS, parse, parseAll, apply, applyAll };
