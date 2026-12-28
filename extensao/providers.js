"use strict";
// Outros provedores grátis, no formato da OpenAI. O agente fala só o formato do Gemini; aqui se traduz ida e volta.
const URLS = { opencode: "https://opencode.ai/inference/go/openai/v1", opencodeInfo: "https://opencode.ai/inference/go/v1", zai: "https://api.z.ai/api/paas/v4", openrouter: "https://openrouter.ai/api/v1", anthropic: "https://api.anthropic.com/v1", openai: "https://api.openai.com/v1", xai: "https://api.x.ai/v1", deepseek: "https://api.deepseek.com/v1", mistral: "https://api.mistral.ai/v1", custom: "" };
const { KIND } = require("./native.js");
const setUrl = (id, u) => (URLS[id] = u); // usado só nos testes
const LIST = {
  opencode: { name: "OpenCode Go", site: "opencode.ai/console", about: "assinatura paga; mais estável que os grátis" },
  zai: { name: "Z.ai", site: "z.ai/manage-apikey/apikey-list", about: "modelo GLM Flash grátis, um pedido por vez" },
  openrouter: { name: "OpenRouter", site: "openrouter.ai/settings/keys", about: "vários modelos grátis, 50 pedidos por dia" },
  // Pagos por uso: só entram quando você escolhe um deles como principal. Nunca viram reserva sozinhos.
  anthropic: { name: "Anthropic", paid: true }, openai: { name: "OpenAI", paid: true }, xai: { name: "xAI", paid: true }, deepseek: { name: "DeepSeek", paid: true }, mistral: { name: "Mistral", paid: true }, custom: { name: "Outro serviço", paid: true },
};
const setCustom = (c) => { URLS.custom = c?.url || ""; LIST.custom.name = c?.url ? new URL(c.url).host : "Outro serviço"; };
const split = (model) => { const m = /^(opencode|zai|openrouter|anthropic|openai|xai|deepseek|mistral|custom)\/(.+)$/.exec(model); return m ? { id: m[1], model: m[2] } : null; };
const label = (model) => { const s = split(model); return s ? `${s.model.replace(/^.*\//, "").replace(/:free$/, "")} (${LIST[s.id].name})` : model; };
const head = (key, session) => ({ "content-type": "application/json", "user-agent": "venom-ide/1.0", authorization: `Bearer ${key}`, ...(session ? { "x-opencode-session": session } : {}) });
const said = (t) => { try { const e = JSON.parse(t); return String(e.error?.message || e.message || e.msg || t); } catch { return t; } };

// Modelos de um provedor pago que servem para o agente, com o melhor equilíbrio de preço e qualidade na frente.
const ver = (n) => Number(/(\d+(?:[.-]\d{1,2})?)(?!\d)/.exec(n)?.[1].replace("-", ".") || 0);
const FIT = {
  anthropic: { ok: /^claude-/, best: /sonnet/ }, openai: { ok: /^(gpt-\d|o\d)/, best: /sol|terra/ }, xai: { ok: /^grok-/, best: /code|fast/ }, deepseek: { ok: /./, best: /chat|flash/ }, mistral: { ok: /./, best: /devstral|codestral|medium/ }, custom: { ok: /./, best: /coder|code|glm|qwen/ },
};
const NOT = /embed|audio|image|imagin|video|realtime|transcri|tts|whisper|moderat|search|ocr|rerank|chat-latest|guard|voxtral|instruct-0|-\d{4}-\d\d-\d\d$/i;
async function paid(id, key) {
  if (!URLS[id]) throw new Error("Informe o endereço do serviço."); let r, t; try { r = await fetch(URLS[id] + "/models" + (id === "anthropic" ? "?limit=100" : ""), { headers: KIND[id] ? KIND[id].headers(key) : head(key), signal: AbortSignal.timeout(20000) }); t = await r.text(); } catch (e) { throw new Error(`Não consegui falar com ${LIST[id].name}: ${e.cause?.code || e.message}`); }
  if (r.status === 401 || r.status === 403) throw new Error(`${LIST[id].name} recusou a chave.`); if (!r.ok) throw new Error(`${LIST[id].name} respondeu ${r.status}: ${said(t).slice(0, 160)}`);
  let j; try { j = JSON.parse(t); } catch { throw new Error("O endereço respondeu, mas não parece uma API compatível. Confira se ele termina em /v1."); } const f = FIT[id], all = (j.data || j.models || []).map((x) => ({ id: String(x.id || x.name || x), at: x.created_at ? Date.parse(x.created_at) : (x.created || 0) * 1000 })).filter((x) => f.ok.test(x.id) && !NOT.test(x.id));
  const list = all.sort((a, b) => b.at - a.at || ver(b.id) - ver(a.id) || a.id.localeCompare(b.id)).map((x) => x.id).slice(0, 60); if (!list.length) throw new Error("Esta chave não dá acesso a nenhum modelo que sirva para o agente."); return { list, best: list.find((x) => f.best.test(x)) || list[0] };
}
// Quais modelos usar e em que ordem: a sua escolha, se ainda existir; senão, os três primeiros.
function arrange(list, choice) { const on = (choice || []).filter((x) => list.includes(x)); return on.length ? on : list.slice(0, 3); }
// Confere a chave e devolve os modelos grátis que servem para o agente.
async function check(id, key) {
  if (id === "opencode") {
    const info = async (p) => { const r = await fetch(URLS.opencodeInfo + p, { headers: head(key), signal: AbortSignal.timeout(30000) }); return { r, t: await r.text() }; }, u = await info("/usage");
    if (u.r.status === 401) throw new Error("O OpenCode recusou a chave."); if (u.r.status === 403) throw new Error("Esta chave não tem uma assinatura Go ativa. Sem ela, os modelos grátis do OpenCode só funcionam no próprio OpenCode."); if (!u.r.ok) throw new Error(`O OpenCode respondeu ${u.r.status}: ${said(u.t).slice(0, 160)}`);
    const m = await info("/models"); if (!m.r.ok) throw new Error(`O OpenCode respondeu ${m.r.status}.`); const j = JSON.parse(m.t), ids = (Array.isArray(j) ? j : j.data || j.models || []).map((x) => x.id || x);
    const pick = ["glm-5.3", "glm-5.3-flash", "kimi-k3.2-flash", "hy4-flash"].filter((x) => ids.includes(x)); if (!pick.length) throw new Error("Não achei no OpenCode Go um modelo que o Venom conheça."); return pick;
  }
  const get = async (p, o) => { const r = await fetch(URLS[id] + p, { ...o, headers: head(key), signal: AbortSignal.timeout(45000) }), t = await r.text(); return { r, t }; };
  if (id === "zai") {
    const { r, t } = await get("/chat/completions", { method: "POST", body: JSON.stringify({ model: "glm-4.7-flash", max_tokens: 1, messages: [{ role: "user", content: "oi" }] }) });
    if (!r.ok && r.status !== 429) throw new Error(r.status === 401 || r.status === 403 ? "A Z.ai recusou a chave." : `A Z.ai respondeu ${r.status}: ${said(t).slice(0, 160)}`); return ["glm-4.7-flash"];
  }
  const k = await get("/key"); if (!k.r.ok) throw new Error(k.r.status === 401 || k.r.status === 403 ? "O OpenRouter recusou a chave." : `O OpenRouter respondeu ${k.r.status}: ${said(k.t).slice(0, 160)}`);
  const m = await get("/models"); if (!m.r.ok) throw new Error(`O OpenRouter respondeu ${m.r.status}.`);
  const rank = (n) => { const i = [/particle/, /nemotron-3-ultra/, /glm/, /qwen.*coder|devstral|codestral/, /gemma-4-31b/, /nemotron/].findIndex((re) => re.test(n)); return i < 0 ? 9 : i; };
  const ids = JSON.parse(m.t).data.filter((x) => /:free$/.test(x.id) && !/^~/.test(x.id) && x.supported_parameters?.includes("tools") && x.context_length >= 100000 && !/lfm|toolcall|nano|guard|omni/.test(x.id)).map((x) => x.id).sort((a, b) => rank(a) - rank(b)).slice(0, 6);
  if (!ids.length) throw new Error("O OpenRouter não tem agora um modelo grátis que sirva para o agente."); return ids;
}
const schema = (s) => (Array.isArray(s) ? s.map(schema) : s && typeof s === "object" ? Object.fromEntries(Object.entries(s).map(([k, v]) => [k, k === "type" && typeof v === "string" ? v.toLowerCase() : schema(v)])) : s);
function toOpenAI(body, model, big, notes) {
  const j = JSON.parse(body), messages = [], text = (ps) => (ps || []).filter((p) => p.text && !p.thought).map((p) => p.text).join("\n"), open = []; let n = 0;
  const sys = text(j.systemInstruction?.parts); if (sys) messages.push({ role: "system", content: sys });
  for (const c of j.contents || []) {
    const calls = (c.parts || []).filter((p) => p.functionCall), res = (c.parts || []).filter((p) => p.functionResponse), t = text(c.parts);
    if (c.role === "model") { if (!calls.length && !t) continue; const m = { role: "assistant", content: t || "" }; if (calls.length) m.tool_calls = calls.map(({ functionCall: f }) => { const id = "call" + String(++n).padStart(5, "0"); open.push({ id, name: f.name }); return { id, type: "function", function: { name: f.name, arguments: JSON.stringify(f.args || {}) } }; }); const r = notes?.get(noteKey(calls.map((x) => x.functionCall), t)); if (r) m.reasoning_content = r; messages.push(m); continue; }
    for (const { functionResponse: f } of res) { const i = open.findIndex((o) => o.name === f.name), o = i < 0 ? null : open.splice(i, 1)[0]; if (o) messages.push({ role: "tool", tool_call_id: o.id, content: String(f.response?.output ?? f.response?.error ?? JSON.stringify(f.response || {})) }); }
    const pics = (c.parts || []).filter((x) => x.inlineData); if (pics.length) { messages.push({ role: "user", content: [...(t ? [{ type: "text", text: t }] : []), ...pics.map((x) => ({ type: "image_url", image_url: { url: `data:${x.inlineData.mimeType};base64,${x.inlineData.data}` } }))] }); continue; }
    if (t) { for (const o of open.splice(0)) messages.push({ role: "tool", tool_call_id: o.id, content: "(sem resultado)" }); messages.push({ role: "user", content: t }); }
  }
  const tools = (j.tools || []).flatMap((t) => t.functionDeclarations || []).map((f) => ({ type: "function", function: { name: f.name, description: f.description, parameters: schema(f.parametersJsonSchema || f.parameters || { type: "object", properties: {} }) } }));
  return JSON.stringify({ model, messages, ...(tools.length ? { tools, tool_choice: "auto" } : {}), ...(big && /^glm-5/.test(model) ? { reasoning_effort: effort(j) } : {}), max_tokens: Math.min(j.generationConfig?.maxOutputTokens || 16384, big ? 32768 : 16384), stream: true, stream_options: { include_usage: true } });
}
// O DeepSeek exige de volta o raciocínio das mensagens que chamaram ferramentas.
const noteKey = (calls, t) => JSON.stringify([t || "", calls.map((c) => [c.name, c.args || {}])]);
// Alguns modelos repetem os campos em um item só ({text, files, text, files}) em vez de abrir outro item.
// O JSON.parse guardaria apenas o último e perderia os outros; aqui cada repetição vira um item da lista.
function parseArgs(s) {
  const plain = JSON.parse(s); let i = 0, split = false;
  const ws = () => { while (/\s/.test(s[i] || "")) i++; };
  const str = () => { const a = i++; while (s[i] !== '"') i += s[i] === "\\" ? 2 : 1; return JSON.parse(s.slice(a, ++i)); };
  const val = (inList) => {
    ws();
    if (s[i] === '"') return str();
    if (s[i] === "[") { const out = []; i++; for (ws(); s[i] !== "]"; ws()) { const v = val(true); if (v instanceof Many) out.push(...v.all); else out.push(v); ws(); if (s[i] === ",") i++; } i++; return out; }
    if (s[i] === "{") {
      const all = [{}]; i++;
      for (ws(); s[i] !== "}"; ws()) { const k = str(); ws(); i++; const v = val(false); if (inList && Object.hasOwn(all.at(-1), k)) all.push({}); Object.defineProperty(all.at(-1), k, { value: v, enumerable: true, configurable: true, writable: true }); ws(); if (s[i] === ",") i++; }
      i++; if (all.length === 1) return all[0]; split = true; return new Many(all);
    }
    const a = i; while (i < s.length && !/[\s,\]}]/.test(s[i])) i++; return JSON.parse(s.slice(a, i));
  };
  const v = val(false); return split ? v : plain;
}
class Many { constructor(all) { this.all = all; } }
// O padrão do GLM é pensar no máximo, e tarefas pequenas levavam minutos. Pensa bem ao receber o pedido e pouco depois que já começou a mexer nos arquivos.
function effort(j) {
  if (j.generationConfig?.thinkingConfig?.thinkingLevel === "low") return "low"; const c = j.contents || []; let from = 0; c.forEach((x, i) => { if (x.role === "user" && (x.parts || []).some((p) => p.text)) from = i; });
  return c.slice(from).some((x) => (x.parts || []).some((p) => /^(edit|write|submit_plan)$/.test(p.functionCall?.name || ""))) ? "low" : "high";
}
// Junta a resposta que chega aos pedaços e devolve um único pedaço no formato do Gemini.
async function toGemini(res, beat, notes) {
  let buf = "", text = "", think = "", why = "", usage = null, raw = ""; const calls = [], dec = new TextDecoder();
  const eat = (l) => {
    if (!l.startsWith("data:")) return; const d = l.slice(5).trim(); if (!d || d === "[DONE]") return; const j = JSON.parse(d); if (j.error) throw new Error(said(d)); if (j.usage) usage = j.usage;
    const c = j.choices?.[0]; if (!c) return; if (c.finish_reason) why = c.finish_reason; const m = c.delta || c.message || {}; text += m.content || ""; think += m.reasoning_content || m.reasoning || "";
    for (const t of m.tool_calls || []) { const x = (calls[t.index ?? calls.length] ??= { name: "", args: "" }); if (t.function?.name) x.name = t.function.name; x.args += typeof t.function?.arguments === "string" ? t.function.arguments : t.function?.arguments ? JSON.stringify(t.function.arguments) : ""; }
  };
  for await (const c of res.body) { beat(); const s = dec.decode(c, { stream: true }); raw = (raw + s).slice(0, 300); buf += s; const ls = buf.split(/\r?\n/); buf = ls.pop(); ls.forEach(eat); beat({ name: calls.filter(Boolean).at(-1)?.name, act: calls.reduce((n, c) => n + (c?.args.length || 0), 0), text: text.length, think: think.length }); } if (buf) eat(buf);
  const parts = []; if (think.trim()) parts.push({ text: think, thought: true }); if (text) parts.push({ text });
  for (const c of calls.filter(Boolean)) { let args; try { args = parseArgs(c.args || "{}"); } catch { if (why === "length") continue; throw new Error("o modelo devolveu uma ação incompleta"); } parts.push({ functionCall: { name: c.name, args } }); }
  if (why === "length" && !parts.some((p) => !p.thought)) parts.push({ text: "(resposta cortada)" });
  if (why === "error" || !parts.some((p) => !p.thought)) throw new Error("resposta vazia" + (raw.startsWith("data") ? "" : ": " + said(raw).slice(0, 120)));
  if (notes && think) notes.set(noteKey(parts.filter((p) => p.functionCall).map((p) => p.functionCall), text), think);
  const cached = usage?.prompt_tokens_details?.cached_tokens || usage?.prompt_cache_hit_tokens || 0, p = usage?.prompt_tokens || 0, o = usage?.completion_tokens || 0;
  return { candidates: [{ content: { role: "model", parts }, finishReason: why === "length" ? "MAX_TOKENS" : "STOP", index: 0 }], usageMetadata: { cachedContentTokenCount: cached, promptTokenCount: p, candidatesTokenCount: o, totalTokenCount: p + o } };
}
module.exports = { arrange, paid, setCustom, LIST, URLS, setUrl, split, label, check, toOpenAI, toGemini, parseArgs, head, said };
