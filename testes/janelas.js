// Tarefa pela metade e conversa aberta em duas janelas do Venom.
const a = require("assert"), fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process"), { Store, cut } = require("../extensao/store.js"), B = path.join(os.tmpdir(), "venom-jan"); fs.rmSync(B, { recursive: true, force: true });
const s = new Store(B, "/x"); s.begin("faça algo"); s.add({ t: "user", v: "faça algo" }); s.started("faça algo"); a.ok(!cut(s.cur), "sou eu que estou rodando"); a.ok(!s.elsewhere());
const disk = (pid) => { for (const f of [s.file(s.cur.id), path.join(s.dir, "lista.json")]) fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/"pid":\d+/g, `"pid":${pid}`)); }, id = s.cur.id;
// Gravar por cima do que a outra janela fez apagaria a conversa dela.
{ const A = new Store(B, "/y"); A.begin("um"); A.add({ t: "user", v: "um" }); A.save(); const k = A.cur.id, W = new Store(B, "/y"); W.open(k); A.add({ t: "user", v: "pergunta nova" }); A.save(); a.ok(W.outdated()); W.cur.title = "velho"; W.save(true); const d = W.peek(); a.ok(JSON.stringify(d).includes("pergunta nova") && d.title !== "velho"); W.fresh(); a.ok(!W.outdated()); W.add({ t: "user", v: "tres" }); W.save(); a.ok(A.outdated() && A.peek().events.length === 3); }
const other = cp.spawn(process.execPath, ["-e", "setTimeout(()=>{},60000)"]); disk(other.pid); const w = new Store(B, "/x"); w.open(id); a.ok(w.elsewhere(), "outra janela viva"); a.ok(!cut(w.cur)); w.cur.title = "estraguei"; w.save(true); a.ok(!fs.readFileSync(w.file(id), "utf8").includes("estraguei"), "não grava por cima");
other.once("exit", () => { const x = new Store(B, "/x"); x.open(id); a.ok(cut(x.cur), "o Venom fechou no meio"); a.ok(!x.elsewhere()); a.equal(x.cur.run.v, "faça algo"); a.ok(cut(x.list()[0])); x.ended(); a.ok(!x.list()[0].run && !x.peek().run); tela().then(() => console.log("PASSOU")); }); other.kill("SIGKILL");

// A tela de agentes em uma janela só: a segunda chama a primeira; se ela morrer, a segunda pode abrir.
async function tela() {
  const { Only } = require("../extensao/janela.js"), D = path.join(B, "tela"), J = JSON.stringify(require.resolve("../extensao/janela.js")), o = { every: 50, wait: 1500 };
  const p = cp.spawn(process.execPath, ["-e", `const {Only}=require(${J});const x=new Only(${JSON.stringify(D)},{every:50});console.log(x.take((v)=>console.log("CHAMOU "+v.root)));setInterval(()=>{},1000)`]); let out = ""; p.stdout.on("data", (d) => (out += d)); while (!out.includes("true")) await new Promise((k) => setTimeout(k, 20));
  const w = new Only(D, o); a.ok(w.owner()); a.equal(w.take(), false); a.equal(await w.ring({ root: "/p" }), true); a.ok(out.includes("CHAMOU /p")); p.kill("SIGKILL"); await new Promise((k) => p.once("exit", k)); a.equal(w.owner(), null); a.equal(await w.ring({}), false); a.equal(w.take(), true); a.ok(w.mine()); w.drop(); a.ok(!w.mine());
}
