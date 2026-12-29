// O guia de interface entra quando o pedido é de tela, e a página sem estilo é percebida.
const fs = require("fs"), a = require("assert"), path = require("path"), os = require("os"), I = require("../extensao/interface.js"), D = path.join(os.tmpdir(), "venom-ui");
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D + "/web", { recursive: true }); const none = path.join(D, "nada"); fs.mkdirSync(none);
a.equal(I.visual(none), false); a.equal(I.fits("corrija o cálculo do frete", none), false); a.equal(I.fits("crie uma tela de login", none), true); a.equal(I.fits("como funciona o menu?", none), false);
fs.writeFileSync(D + "/web/package.json", '{"dependencies":{"react":"19"}}'); a.equal(I.visual(D), true); a.equal(I.fits("termine o MVP", D), true); a.equal(I.fits("mude a cor do botão", D), true); a.equal(I.fits("otimize a consulta SQL", D), false); a.equal(I.visual("/nao/existe"), false);
a.ok(I.GUIDE.length < 5000); a.ok(require("../extensao/skills.js").find(null, "interface").body.includes("Tailwind"));
// Na página de verdade, se houver navegador nesta máquina.
(async () => { let pw; try { pw = require("playwright"); } catch { return console.log("PASSOU"); } let b; try { b = await pw.chromium.launch(); } catch { return console.log("PASSOU"); }
  const p = await b.newPage(); await p.setContent("<h1>Oi</h1><input><button>Ir</button>"); const x = await p.evaluate(I.PLAIN); a.equal(x.length, 3, x.join()); await p.setContent("<style>*{font-family:Inter,sans-serif}input,button{border:1px solid #ccc;height:40px}</style><h1>Oi</h1><label>Nome<input></label><button>Ir</button>"); a.deepEqual(await p.evaluate(I.PLAIN), []); await b.close(); console.log("PASSOU"); })();
