// Tab: histórico de edições, formato do pedido e leitura da resposta.
const assert = require("node:assert/strict"), { History, ask, read, elsewhere, hunks, MODELS } = require("../extensao/nextedit.js");
const src = "class Pedido {\n  constructor(total) {\n    this.total = total;\n  }\n\n  comDesconto(p) {\n    return this.total * (1 - p);\n  }\n\n  resumo() {\n    const a = 1;\n    const b = 2;\n    const c = 3;\n    const d = 4;\n    const e = 5;\n    const f = 6;\n    return `Total: ${this.total}`;\n  }\n}\n";
let t = 0; const h = new History(() => t), u = "file:///p.js"; h.see(u, src);
const v2 = src.replace("this.total = total;", "this.valor = total;"); t = 1000; h.change(u, "p.js", v2, 2);
let r = h.recent(u, "p.js"); assert.equal(r.all.length, 1); assert.deepEqual(r.live.old, ["    this.total = total;"]); assert.deepEqual(r.live.now, ["    this.valor = total;"]);
const d = h.docs.get(u), small = ask(MODELS.small, d, "p.js", 2, 14, r.all), big = ask(MODELS.big, d, "p.js", 2, 14, r.all);
assert.match(small.text, /^<\|file_sep\|>p\.js\nclass Pedido/); assert.match(small.text, /<\|file_sep\|>p\.js:3:3\noriginal:\n {2}constructor\(total\) \{\n {4}this\.total = total;\n {2}\}\nupdated:/); assert.match(small.text, /this\.valor<\|cursor\|> = total;/); assert.match(small.text, /<\|file_sep\|>original\/p\.js:3:11\nclass Pedido[\s\S]*this\.total = total;/); assert.match(small.text, /updated\/p\.js:3:11\n$/);
assert.ok(!big.text.includes("<|cursor|>")); assert.match(big.text, /<\|file_sep\|>p\.js\.diff\noriginal:/); assert.match(big.text, /updated\/p\.js$/); assert.equal(big.s, 0);
// Muda a outra linha da janela: vira edição fora do cursor.
let a = read(small.win.join("\n").replace("return this.total", "return this.valor"), small, 2, 14, r.live); assert.deepEqual([a.edit, a.line, a.end, a.text], [true, 6, 7, "    return this.valor * (1 - p);"]);
assert.equal(read(small.win.join("\n"), small, 2, 14, r.live), null, "sem mudança"); assert.equal(read(small.win.join("\n").replace("this.valor", "this.total"), small, 2, 14, r.live), null, "não desfaz o que você fez"); assert.equal(read("", small, 2, 14, r.live), null); assert.equal(read(small.win.slice(0, 2).join("\n"), small, 2, 14, r.live), null, "não apaga um bloco");
// Completa a linha do cursor: texto cinza comum.
const k = { win: ["const a = 1;", "const b = "], s: 0 }; assert.deepEqual(read("const a = 1;\nconst b = 2;", k, 1, 10, null), { ghost: "2;", line: 1, ch: 10 }); assert.deepEqual(read("const a = 1;\nconst b = \nconst c = 3;", { win: k.win, s: 0 }, 1, 10, null)?.edit ?? "ghost", "ghost");
assert.deepEqual(read("a();\nb();\nc();", { win: ["a();", "c();"], s: 4 }, 4, 4, null), { ghost: "\nb();", line: 4, ch: 4 });
// O mesmo nome longe do cursor.
assert.equal(elsewhere(d, r.live, 2, 5), 16); assert.equal(elsewhere(d, null, 2, 5), -1);
// Outra região fecha o trecho; formatar o arquivo inteiro não conta como edição.
t = 2000; const v3 = v2.replace("const f = 6;", "const f = 7;"); h.change(u, "p.js", v3, 15); assert.equal(h.list.length, 1); assert.equal(h.recent(u, "p.js").all.length, 2); h.change(u, "p.js", v3 + "x\n".repeat(400), 20); assert.equal(h.recent(u, "p.js").live, null);
assert.equal(hunks(["a", "b", "c", "d"], ["a", "x", "c", "y"]).length, 2); console.log("proxima ok");
// Renomear no meio da linha também pede sugestão à nuvem; sem mudança recente, só no fim da linha.
{ const Module = require("node:module"), load = Module._load; class R { constructor(...a) { this.a = a; } } Module._load = (n, ...a) => (n === "vscode" ? { workspace:{getWorkspaceFolder:()=>undefined},InlineCompletionTriggerKind: { Automatic: 1 }, Range: R, Position: R, InlineCompletionItem: class { constructor(t, r) { this.insertText = t; this.range = r; } }, window: {}, commands: {} } : load(n, ...a));
  const { Complete } = require("../extensao/complete.js"), doc = { uri: "u", fileName: "/p/a.ts", getText: () => "  valor: number;\n", offsetAt: () => 7, lineAt: () => ({ text: "  valor: number;" }) }, tk = { isCancellationRequested: false, onCancellationRequested: () => ({ dispose() {} }) }; let asked = 0;
  const nx = { from: async () => "far", hist: { list: [], last: "u" }, fly: () => (asked++, { p: Promise.resolve({ edit: true }) }), item: () => "ITEM" }, c = new Complete({ next: nx, busy: () => false, log: () => {}, cfg: () => ({ get: (k) => (k === "autocomplete.mode" ? "auto" : "") }) });
  (async () => { const go = () => c.provideInlineCompletionItems(doc, { line: 0, character: 7 }, { triggerKind: 1 }, tk); require("node:assert/strict").deepEqual(await go(), ["ITEM"]); nx.hist.last = undefined; require("node:assert/strict").equal(await go(), undefined); require("node:assert/strict").equal(asked, 1); console.log("tab no meio da linha ok"); })(); }
