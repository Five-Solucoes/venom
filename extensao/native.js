"use strict";
// Anthropic (Messages) e OpenAI (Responses) no formato próprio de cada uma, traduzidos de e para o formato do Gemini.
// O raciocínio que elas devolvem é cifrado e precisa voltar igual no próximo pedido. Fica só na memória, preso ao começo exato da conversa.
const crypto = require("node:crypto");
const said = (t) => { try { const e = JSON.parse(t); return String(e.error?.message || e.message || t); } catch { return t; } };
const textOf = (ps) => (ps || []).filter((p) => p.text && !p.thought).map((p) => p.text).join("\n");
const strip = (c) => ({ role: c.role, parts: (c.parts || []).filter((p) => !p.thought).map((p) => (p.functionCall ? { c: p.functionCall.name, a: p.functionCall.args || {} } : p.functionResponse ? { r: p.functionResponse.response } : p.inlineData ? { i: p.inlineData.data?.length } : { t: p.text })) });
// Uma chave por posição da conversa: muda se qualquer coisa antes dela mudar.
function chain(j, model) { let h = crypto.createHash("sha256").update(model + JSON.stringify(j.systemInstruction || "") + JSON.stringify(j.tools || "")).digest("hex"); return (c) => (h = crypto.createHash("sha256").update(h + JSON.stringify(strip(c))).digest("hex")); }
class Memory { constructor() { this.m = new Map(); } get(k) { return this.m.get(k); } set(k, v) { if (this.m.size > 600) this.m.clear(); this.m.set(k, v); } clear() { this.m.clear(); } }
const schema = (s) => (Array.isArray(s) ? s.map(schema) : s && typeof s === "object" ? Object.fromEntries(Object.entries(s).map(([k, v]) => [k, k === "type" && typeof v === "string" ? v.toLowerCase() : schema(v)])) : s);
const toolsOf = (j) => (j.tools || []).flatMap((t) => t.functionDeclarations || []).map((f) => ({ name: f.name, description: f.description || "", schema: schema(f.parametersJsonSchema || f.parameters || { type: "object", properties: {} }) }));
// Percorre a conversa e casa cada resultado com a chamada que o pediu.
function walk(j, model, mem, on) {
  const step = chain(j, model), open = []; let n = 0; const flush = () => { for (const o of open.splice(0)) on.result(o.id, "(sem resultado)"); };
  for (const c of j.contents || []) {
    const parts = c.parts || [], calls = parts.filter((p) => p.functionCall), t = textOf(parts);
    if (c.role === "model") { flush(); const old = mem?.get(step(c)); if (!old && !calls.length && !t) continue; const got = old ? on.replay(old) : on.model(t, calls.map((p) => ({ id: "call_" + String(++n).padStart(6, "0"), name: p.functionCall.name, args: p.functionCall.args || {} }))); open.push(...got); continue; }
    step(c); on.turn?.(); for (const { functionResponse: f } of parts.filter((p) => p.functionResponse)) { const i = open.findIndex((o) => o.name === f.name), o = i < 0 ? null : open.splice(i, 1)[0]; if (o) on.result(o.id, String(f.response?.output ?? f.response?.error ?? JSON.stringify(f.response || {})), !!f.response?.error); }
    const pics = parts.filter((p) => p.inlineData).map((p) => p.inlineData); if (t || pics.length) { flush(); on.user(t, pics); }
  }
  flush(); return (c) => step(c);
}
const level = (j) => (j.generationConfig?.thinkingConfig?.thinkingLevel === "low" ? "low" : "medium");
const old45 = (m) => /-(?:opus|sonnet|haiku)-4-[0-5](?:-|$)|claude-3/.test(m);
const ANTH = {
  headers: (key) => ({ "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" }), path: "/messages",
  body(j, model, { mem, plain }) {
    const messages = [], put = (role, block) => { const l = messages.at(-1); if (l?.role === role) l.content.push(block); else messages.push({ role, content: [block] }); };
    const next = walk(j, model, plain ? null : mem, {
      replay: (b) => { messages.push({ role: "assistant", content: structuredClone(b) }); return b.filter((x) => x.type === "tool_use").map((x) => ({ id: x.id, name: x.name })); },
      model: (t, calls) => { if (t.trim()) put("assistant", { type: "text", text: t.trimEnd() }); for (const c of calls) put("assistant", { type: "tool_use", id: c.id, name: c.name, input: c.args }); return calls; },
      result: (id, v, bad) => put("user", { type: "tool_result", tool_use_id: id, content: v || "(vazio)", ...(bad ? { is_error: true } : {}) }),
      user: (t, pics) => { for (const p of pics) put("user", { type: "image", source: { type: "base64", media_type: p.mimeType, data: p.data } }); if (t.trim()) put("user", { type: "text", text: t }); },
    });
    // Marca o que se repete, para a parte já lida sair bem mais barata no próximo pedido.
    const last = messages.at(-1)?.content.at(-1); if (last && messages.at(-1).role === "user") last.cache_control = { type: "ephemeral" }; const sys = textOf(j.systemInstruction?.parts), tools = toolsOf(j).map((t) => ({ name: t.name, description: t.description, input_schema: t.schema }));
    return { next, body: { model, max_tokens: Math.min(j.generationConfig?.maxOutputTokens || 32000, old45(model) ? 8192 : 32000), stream: true, messages, ...(sys ? { system: [{ type: "text", text: sys, cache_control: { type: "ephemeral" } }] } : {}), ...(tools.length ? { tools } : {}), ...(plain || old45(model) ? {} : { thinking: { type: "adaptive", display: "summarized" }, output_config: { effort: level(j) } }) } };
  },
  reader() {
    const blocks = [], u = { in: 0, cached: 0, out: 0 }; let why = "";
    return { eat(d) {
      if (d.type === "error") throw new Error(d.error?.message || "erro"); if (d.type === "message_start") { const x = d.message?.usage || {}; u.cached = x.cache_read_input_tokens || 0; u.in = (x.input_tokens || 0) + u.cached + (x.cache_creation_input_tokens || 0); }
      if (d.type === "content_block_start") blocks[d.index] = { ...d.content_block, ...(d.content_block.type === "tool_use" ? { args: "" } : {}) }; const b = blocks[d.index], x = d.delta;
      if (d.type === "content_block_delta" && b) { if (x.type === "text_delta") b.text += x.text; else if (x.type === "thinking_delta") b.thinking += x.thinking; else if (x.type === "signature_delta") b.signature = (b.signature || "") + x.signature; else if (x.type === "input_json_delta") b.args += x.partial_json; }
      if (d.type === "message_delta") { why = x?.stop_reason || why; if (d.usage?.output_tokens) u.out = d.usage.output_tokens; }
    }, peek: () => ({ name: blocks.filter((b) => b?.type === "tool_use").at(-1)?.name, act: blocks.reduce((n, b) => n + (b?.args?.length || 0), 0), text: blocks.reduce((n, b) => n + (b?.text?.length || 0), 0) }),
    end() {
      const all = blocks.filter(Boolean), cut = why === "max_tokens"; if (!why) throw new Error("a resposta veio pela metade"); const keep = all.filter((b) => !(b.type === "text" && !b.text)).map(({ args, ...b }) => { if (b.type !== "tool_use") return b; try { return { ...b, input: JSON.parse(args || "{}") }; } catch { if (cut) return null; throw new Error("o modelo devolveu uma ação incompleta"); } }).filter(Boolean);
      return { cut, usage: u, refused: why === "refusal", keep: cut ? null : keep, think: keep.filter((b) => b.type === "thinking").map((b) => b.thinking).join("\n"), text: keep.filter((b) => b.type === "text").map((b) => b.text).join("\n"), calls: keep.filter((b) => b.type === "tool_use").map((b) => ({ name: b.name, args: b.input })) };
    } };
  },
};
const OPEN = {
  headers: (key) => ({ "content-type": "application/json", authorization: `Bearer ${key}` }), path: "/responses",
  body(j, model, { mem, plain, session }) {
    const input = []; const next = walk(j, model, plain ? null : mem, {
      replay: (b) => { input.push(...structuredClone(b)); return b.filter((x) => x.type === "function_call").map((x) => ({ id: x.call_id, name: x.name })); },
      model: (t, calls) => { if (t) input.push({ role: "assistant", content: t }); for (const c of calls) input.push({ type: "function_call", call_id: c.id, name: c.name, arguments: JSON.stringify(c.args) }); return calls; },
      result: (id, v) => input.push({ type: "function_call_output", call_id: id, output: v || "(vazio)" }),
      user: (t, pics) => input.push({ role: "user", content: [...(t ? [{ type: "input_text", text: t }] : []), ...pics.map((p) => ({ type: "input_image", image_url: `data:${p.mimeType};base64,${p.data}` }))] }),
    });
    const sys = textOf(j.systemInstruction?.parts), tools = toolsOf(j).map((t) => ({ type: "function", name: t.name, description: t.description, parameters: t.schema, strict: false }));
    return { next, body: { model, input, stream: true, store: false, max_output_tokens: Math.min(j.generationConfig?.maxOutputTokens || 32000, 32000), ...(session ? { prompt_cache_key: session } : {}), ...(sys ? { instructions: sys } : {}), ...(tools.length ? { tools } : {}), ...(plain ? {} : { reasoning: { effort: level(j), summary: "auto" } }) } };
  },
  reader() {
    const items = []; let text = 0, act = 0, name, fin = null;
    return { eat(d) {
      if (d.type === "error") throw new Error(d.message || d.error?.message || "erro"); if (d.type === "response.failed") throw new Error(d.response?.error?.message || "falhou");
      if (d.type === "response.output_text.delta") text += d.delta.length; else if (d.type === "response.function_call_arguments.delta") act += d.delta.length; else if (d.type === "response.output_item.added" && d.item?.type === "function_call") name = d.item.name; else if (d.type === "response.output_item.done") items[d.output_index] = d.item; else if (d.type === "response.completed" || d.type === "response.incomplete") fin = d.response;
    }, peek: () => ({ name, act, text }),
    end() {
      if (!fin) throw new Error("a resposta veio pela metade"); const all = items.filter(Boolean), cut = fin.status === "incomplete", u = fin.usage || {}, msg = all.filter((x) => x.type === "message").flatMap((x) => x.content || []);
      const calls = all.filter((x) => x.type === "function_call").flatMap((x) => { try { return [{ name: x.name, args: JSON.parse(x.arguments || "{}") }]; } catch { if (cut) return []; throw new Error("o modelo devolveu uma ação incompleta"); } });
      return { cut, usage: { in: u.input_tokens || 0, cached: u.input_tokens_details?.cached_tokens || 0, out: u.output_tokens || 0 }, refused: msg.some((x) => x.type === "refusal"), keep: cut ? null : all, think: all.filter((x) => x.type === "reasoning").flatMap((x) => x.summary || []).map((x) => x.text).join("\n"), text: msg.map((x) => x.text || x.refusal || "").join("\n"), calls };
    } };
  },
};
const KIND = { anthropic: ANTH, openai: OPEN };
// Lê a resposta aos pedaços e entrega inteira, no formato do Gemini.
async function read(id, res, beat, next, mem) {
  const r = KIND[id].reader(), dec = new TextDecoder(); let buf = ""; const eat = (l) => { if (!l.startsWith("data:")) return; const d = l.slice(5).trim(); if (d && d !== "[DONE]") r.eat(JSON.parse(d)); };
  for await (const c of res.body) { beat(); buf += dec.decode(c, { stream: true }); const ls = buf.split(/\r?\n/); buf = ls.pop(); ls.forEach(eat); beat(r.peek()); } if (buf) eat(buf);
  const o = r.end(), parts = []; if (o.think.trim()) parts.push({ text: o.think, thought: true }); if (o.text) parts.push({ text: o.text }); for (const c of o.calls) parts.push({ functionCall: { name: c.name, args: c.args } });
  if (!o.text && !o.calls.length) { if (o.refused) parts.push({ text: "O modelo recusou este pedido." }); else if (o.cut) parts.push({ text: "(resposta cortada)" }); else throw new Error("resposta vazia"); }
  if (o.keep) mem.set(next({ role: "model", parts }), o.keep);
  return { candidates: [{ content: { role: "model", parts }, finishReason: o.cut ? "MAX_TOKENS" : "STOP", index: 0 }], usageMetadata: { cachedContentTokenCount: o.usage.cached, promptTokenCount: o.usage.in, candidatesTokenCount: o.usage.out, totalTokenCount: o.usage.in + o.usage.out } };
}
module.exports = { KIND, Memory, read, said };
