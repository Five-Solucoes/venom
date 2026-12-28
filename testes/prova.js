// A prova do agente precisa reprovar o projeto original e aprovar a solução certa.
const Module = require("node:module"), load = Module._load; Module._load = (n, ...a) => (n === "vscode" ? {} : load(n, ...a));
const assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { list, check, put, report } = require("../extensao/prova.js"), sol = require("./provas-solucoes.json");
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "prova-"))), talk = { explicar: "Ele devolve ok: false e, em espera, quanto falta." }; let n = 0;
for (const p of list()) { const a = path.join(base, p.id + "-antes"), b = path.join(base, p.id + "-depois"); put(a, p.files); put(b, { ...p.files, ...sol[p.id] }); assert.notEqual(check(p, a, "", process.execPath), "", p.id + " passou sem solução"); assert.equal(check(p, b, talk[p.id] || "", process.execPath), "", p.id); n++; }
assert.equal(n, 10); assert.match(report({ v: "1", at: 0, ms: 61000, rows: [{ title: "A", ok: true, why: "", ms: 1000, tokens: 1500, model: "m" }] }, []), /1 de 1[\s\S]*2 mil/); fs.rmSync(base, { recursive: true, force: true }); console.log("prova ok");
