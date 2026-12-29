// O que vira aviso, e o texto sem caracteres que quebram o aviso.
const a = require("assert"), A = require("../extensao/avisos.js"), ago = Date.now() - 60000;
a.match(A.says({ t: "approve", kind: "command", command: "npm publish" }).text, /npm publish/); a.match(A.says({ t: "questions", v: [{ q: "Qual banco?" }] }).text, /Qual banco/); a.ok(A.says({ t: "cloud" }).ask); a.ok(A.says({ t: "plan" }).ask);
a.match(A.says({ t: "busy", v: false }, ago).text, /Terminou/); a.match(A.says({ t: "busy", v: false, failed: true }, ago).text, /erro/); a.equal(A.says({ t: "busy", v: false, stopped: true }, ago), null); a.equal(A.says({ t: "busy", v: false }, Date.now()), null); a.equal(A.says({ t: "busy", v: true }, ago), null); a.equal(A.says({ t: "note" }, ago), null);
a.equal(A.clean("a\n\u0001b\ud800c  d", 99), "a bc d"); a.equal(A.clean("x".repeat(500), 160).length, 160);
if (process.platform !== "win32") A.toast({}).then((r) => { a.equal(r, false); console.log("PASSOU"); }); else console.log("PASSOU");
