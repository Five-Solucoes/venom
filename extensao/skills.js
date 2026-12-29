"use strict";
// Skills: tarefas prontas que você chama com /nome. Hooks: comandos que rodam sozinhos depois do agente.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto"), { own } = require("./regras.js");
const READY = {
  revisar: ["Procura erros nas mudanças ainda não salvas no Git", "Revise as mudanças ainda não salvas no Git deste projeto. Veja git status e git diff e leia o arquivo inteiro quando o trecho não bastar. Aponte só problemas reais: erros de lógica, casos que quebram, falhas de segurança e código esquecido. Para cada um, diga o arquivo, a linha, o que acontece e como corrigir, do mais grave para o menos. Não altere nada. Se estiver tudo certo, diga isso em uma frase."],
  testes: ["Cria testes para o que você indicar", "Crie testes para o que foi indicado, ou para as mudanças recentes se nada foi indicado. Siga a ferramenta, as pastas e o estilo de teste que o projeto já usa; se não houver nenhum, use o recurso que já vem com a linguagem, sem instalar nada. Cubra o caso comum, os limites e os erros. Rode os testes. Se um teste mostrar um erro de verdade no código, não mude o código: explique."],
  explicar: ["Explica um arquivo, uma função ou o projeto", "Explique o que foi indicado, ou o projeto inteiro se nada foi indicado, para quem vai mexer nele pela primeira vez. Comece pelo que faz, em duas frases. Depois mostre o caminho principal, passo a passo, com arquivos e linhas. Termine com o que costuma confundir. Não altere nada."],
  limpar: ["Simplifica o código sem mudar o que ele faz", "Simplifique o que foi indicado, ou os arquivos com mudanças recentes se nada foi indicado. O comportamento não pode mudar. Tire repetição, código morto e camadas que não ajudam, e melhore nomes confusos. Siga o estilo do projeto. Rode os testes, se houver. No fim, diga em poucas linhas o que ficou diferente."],
};
READY.interface = ["Melhora o visual e o uso de uma tela", `Melhore a tela indicada, ou as telas principais do projeto se nada foi indicado. Suba o servidor, abra cada tela com a ferramenta page em desktop e em mobile, veja o que está ruim e refaça. Não mude o que o sistema faz.\n\n${require("./interface.js").GUIDE}`];
const NAME = /^[\p{L}\d][\p{L}\d_-]{0,40}$/u, home = () => path.join(os.homedir(), ".venom", "skills");
const folders = (root) => [...(root ? [".venom", ".agents", ".claude"].map((d) => own(root, path.join(d, "skills"))) : []), home()];
function parse(t) { t = t.replace(/^\uFEFF/, ""); const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(t), get = (k) => new RegExp(`^${k}:\\s*(.+)$`, "mi").exec(m?.[1] || "")?.[1].trim().replace(/^(["'])(.*)\1$/, "$2") || ""; return { about: get("description").slice(0, 300), body: (m ? t.slice(m[0].length) : t).trim() }; }
// A do projeto vale mais que a sua, e a sua vale mais que a pronta.
function list(root) {
  const out = new Map();
  for (const d of folders(root)) { let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch {} const mine = d === home();
    for (const e of l) { if (!e.isDirectory() || !NAME.test(e.name) || out.has(e.name.toLowerCase())) continue; const f = path.join(d, e.name, "SKILL.md"); try { if (fs.lstatSync(f).isSymbolicLink() || fs.statSync(f).size > 200000) continue; const p = parse(fs.readFileSync(f, "utf8")); if (p.body) out.set(e.name.toLowerCase(), { name: e.name, about: p.about, body: p.body.slice(0, 30000), file: f, from: mine ? "sua" : "projeto" }); } catch {} } }
  for (const [name, [about, body]] of Object.entries(READY)) if (!out.has(name)) out.set(name, { name, about, body, from: "pronta" });
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}
const find = (root, name) => list(root).find((s) => s.name.toLowerCase() === String(name || "").toLowerCase());
// "/testes src/a.js" → a skill testes. Texto comum que começa com barra continua sendo texto.
function called(root, text) { const m = /^\/([\p{L}\d_-]+)(?=\s|$)/u.exec(String(text || "").trim()); return m ? find(root, m[1]) : undefined; }
const hint = (s) => `\n\n[O usuário chamou a skill "${s.name}". O que vem depois de /${s.name} no pedido é o alvo. Siga estas instruções:]\n${s.body}`;
function create(root, name, mine) {
  name = String(name || "").trim().replace(/^\//, "").replace(/\s+/g, "-"); if (!NAME.test(name)) throw new Error("Use só letras, números e traço no nome."); if (!mine && !root) throw new Error("Abra uma pasta de projeto primeiro.");
  const d = path.join(mine ? home() : path.join(root, ".venom", "skills"), name), f = path.join(d, "SKILL.md"); if (fs.existsSync(f)) return f; fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(f, `---\nname: ${name}\ndescription: Diga em uma frase o que esta skill faz e quando usar\n---\n\nEscreva aqui o passo a passo, como se explicasse a uma pessoa nova no time.\n\n1. Primeiro passo.\n2. Segundo passo.\n\nDiga também como conferir que ficou certo.\n`, { flag: "wx" }); return f;
}

const EVENTS = { depoisDeEditar: "Depois de editar", aoTerminar: "Ao terminar" }, FILE = path.join(".venom", "hooks.json");
function hooks(root) { let j = {}; try { j = JSON.parse(fs.readFileSync(own(root, FILE), "utf8").replace(/^\uFEFF/, "")); } catch (e) { if (e.code !== "ENOENT") return { bad: "O arquivo .venom/hooks.json está com erro de escrita." }; } const o = {}; for (const k of Object.keys(EVENTS)) if (typeof j?.[k] === "string" && j[k].trim()) o[k] = j[k].trim().slice(0, 1000); return o; }
// Um projeto baixado pode trazer hooks. Nenhum roda antes de você liberar aquele texto exato.
const stamp = (event, cmd) => crypto.createHash("sha256").update(event + "\0" + cmd).digest("hex").slice(0, 24);
function saveHook(root, event, cmd) { if (!EVENTS[event]) throw new Error("Hook desconhecido."); const f = path.join(root, FILE), h = hooks(root); if (h.bad) throw new Error(h.bad); if (cmd) h[event] = cmd; else delete h[event]; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(h, null, 2) + "\n"); }
// {arquivo} vira o caminho entre aspas; {arquivo:js,ts} limita aos tipos. Nome com caractere especial fica de fora: ele viraria parte do comando.
const SPOT = /["']?\{arquivo(?::([\w.,\s]+))?\}["']?/g;
function lines(cmd, files) { const m = [...cmd.matchAll(SPOT)]; if (!m.length) return [cmd]; const ext = m[0][1]?.split(",").map((x) => "." + x.trim().replace(/^\./, "").toLowerCase()).filter((x) => x.length > 1); return files.filter((f) => /^[\p{L}\p{N} ._\-/()[\]@+,=]+$/u.test(f) && !/(^|\/)-/.test(f) && (!ext?.length || ext.some((x) => f.toLowerCase().endsWith(x)))).slice(0, 30).map((f) => cmd.replace(SPOT, () => `"${f}"`)); }
module.exports = { list, find, called, hint, create, hooks, stamp, saveHook, lines, EVENTS, FILE };
