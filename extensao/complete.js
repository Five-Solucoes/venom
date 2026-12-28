"use strict";
// Sugestão enquanto você digita. Vem da nuvem liberada no projeto; sem ela, do modelo do PC. Tab aceita.
const vscode = require("vscode"), { SECRET, hides } = require("./project.js");
// Corta o que o modelo repetiu do texto que já vem depois do cursor.
function trim(text, after) {
  let t = text.replace(/\r/g, "").replace(/\s+$/, ""); if (!t.trim()) return ""; const rest = after.split("\n")[0].trim(), next = after.split("\n").slice(1).find((l) => l.trim())?.trim();
  if (rest) { t = t.split("\n")[0]; if (t.trim() === rest) return ""; for (let n = Math.min(t.length, rest.length); n > 0; n--) if (t.endsWith(rest.slice(0, n))) { t = t.slice(0, -n); break; } }
  const extra = (t.match(/[)}\]]/g) || []).length > (t.match(/[({[]/g) || []).length;
  if (next && (next.length > 2 || extra)) { const l = t.split("\n"), i = l.findIndex((x, k) => k > 0 && x.trim() === next); if (i > 0) t = l.slice(0, i).join("\n").replace(/\s+$/, ""); else if (l.length === 1 && l[0].trim() === next) return ""; } return t;
}
// Sem texto depois do cursor, o Ollama trataria o pedido como conversa. Nos modelos Qwen Coder o formato de completar vai pronto.
const fim = (model, a, b) => (/qwen.*coder/i.test(model) ? { prompt: `<|fim_prefix|>${a}<|fim_suffix|>${b}<|fim_middle|>`, raw: true } : { prompt: a, suffix: b || "\n" });
class Complete {
  constructor(h) { this.h = h; this.last = null; this.fail = 0; this.hot = 0; }
  // Carrega o modelo na placa de vídeo sem prazo curto. Enquanto carrega, não sugere nada.
  warm() { return (this.load ??= this.h.ollama("/api/generate", { model: this.h.cfg().get("autocomplete.model"), keep_alive: "30m", options: { num_ctx: 1536 } }, AbortSignal.timeout(90000)).then(() => { this.hot = Date.now(); }, (e) => { this.fail = Date.now() + 60000; this.h.log("autocompletar: modelo não carregou"); }).finally(() => { this.load = null; })); }
  async provideInlineCompletionItems(doc, pos, c, token) {
    const { cfg, ollama } = this.h, mode = cfg().get("autocomplete.mode"), auto = c.triggerKind === vscode.InlineCompletionTriggerKind.Automatic; if (mode === "off" || (auto && mode !== "auto") || SECRET.test(doc.fileName) || hides(vscode.workspace.getWorkspaceFolder(doc.uri)?.uri.fsPath, doc.fileName)) return;
    // Com a lista do editor aberta, a sugestão precisa continuar o item escolhido nela.
    const pick = c.selectedCompletionInfo, all = doc.getText(), at = doc.offsetAt(pos), before = pick ? all.slice(0, doc.offsetAt(pick.range.start)) + pick.text : all.slice(0, at), after = all.slice(at), line = doc.lineAt(pos).text, rest = line.slice(pos.character), give = (t) => [new vscode.InlineCompletionItem((pick?.text || "") + t, pick ? pick.range : new vscode.Range(pos, pos))];
    // Continua digitando o que já estava sugerido: mostra o resto na hora, sem chamar o modelo.
    const l = this.last; if (l && l.uri === String(doc.uri) && before.startsWith(l.before) && after === l.after) { const typed = before.slice(l.before.length); if (l.text.startsWith(typed) && l.text.length > typed.length) return give(l.text.slice(typed.length)); }
    // Com o modelo de próxima edição instalado, ele responde primeiro. Sem mudanças recentes para se basear, segue o autocompletar comum.
    const nx = this.h.next, from = nx ? await nx.from(doc) : ""; if (from === "far" && auto && !nx.hist.list.length && !nx.hist.last && (/[\w$]/.test(rest) || !before.trim() || !line.trim())) return; if (from && (from === "far" || !(auto && this.h.busy()))) {
      await new Promise((ok) => { const k = setTimeout(ok, !auto ? 0 : from === "far" ? 300 : 130); token.onCancellationRequested(() => { clearTimeout(k); ok(); }); }); if (token.isCancellationRequested) return;
      try {
        // A conta continua mesmo se o editor desistir do pedido (a lista de sugestões abre e fecha a toda hora). Quando sai, ele pede de novo.
        const f = nx.fly(doc, pos, from === "far"), gone = new Promise((ok) => token.onCancellationRequested(() => ok("gone"))), r = await Promise.race([f.p, gone]);
        if (r === "gone") { if (!f.told) { f.told = true; f.p.then((x) => { const e = vscode.window.activeTextEditor; if (x && nx.fl === f && e?.document === doc && e.selection.isEmpty && e.selection.active.isEqual(pos)) vscode.commands.executeCommand("editor.action.inlineSuggest.trigger"); }, () => {}); } return; }
        if (pick) return; if (r) { if (r.ghost !== undefined) this.last = { uri: String(doc.uri), before, after, text: r.ghost }; return [nx.item(doc, r)]; } if (from === "far" || nx.hist.list.length || nx.hist.last) return;
      } catch (e) { if (/abort/i.test(e.name + e.message)) return; if (from === "far") nx.farFail = Date.now() + 60000; else nx.fail = Date.now() + 60000; this.h.log("tab: " + e.message.slice(0, 120)); if (!auto) vscode.window.showWarningMessage("Venom, Tab: " + e.message); return; }
    }
    if (auto) { if (/[\w$]/.test(rest) || this.h.busy() || Date.now() < this.fail) return; if (!line.slice(0, pos.character).trim() && !before.trimEnd()) return; await new Promise((ok) => { const k = setTimeout(ok, 220); token.onCancellationRequested(() => { clearTimeout(k); ok(); }); }); if (token.isCancellationRequested) return; if (Date.now() - this.hot > 28 * 60000) { await this.warm(); if (token.isCancellationRequested || !this.hot) return; } }
    const ac = new AbortController(), sub = token.onCancellationRequested(() => ac.abort()), t0 = Date.now(), k = setTimeout(() => { this.hot = 0; ac.abort(); }, auto ? 6000 : 60000);
    try {
      const r = await ollama("/api/generate", { model: cfg().get("autocomplete.model"), ...fim(cfg().get("autocomplete.model"), before.slice(-2400), after.slice(0, 700)), stream: false, keep_alive: "30m", options: { num_predict: auto ? 48 : 128, temperature: 0, num_ctx: 1536, stop: rest.trim() ? ["\n"] : ["\n\n", "<|endoftext|>", "<|file_sep|>", "<|fim_pad|>", "<|fim_prefix|>", "<|repo_name|>"] } }, ac.signal);
      this.hot = Date.now(); this.h.log(`autocompletar ${((Date.now() - t0) / 1000).toFixed(2)} s`); const text = trim(r.response || "", after.replace(/\r/g, "")); if (!text || token.isCancellationRequested) return; this.last = { uri: String(doc.uri), before, after, text }; return give(text);
    } catch (e) { if (ac.signal.aborted) return; this.fail = Date.now() + 60000; if (!auto) vscode.window.showWarningMessage("Venom autocompletar: " + e.message); } finally { clearTimeout(k); sub.dispose(); }
  }
}
module.exports = { Complete, trim, fim };
