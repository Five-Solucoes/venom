"use strict";
// Processo separado que transcreve. Recebe uma linha JSON por pedido e fecha sozinho depois de 10 minutos parado.
const path = require("node:path"), readline = require("node:readline"), fs = require("node:fs"), os = require("node:os"), [, , dir, model] = process.argv;
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n"); let ctx, idle; const rest = () => { clearTimeout(idle); idle = setTimeout(() => process.exit(0), 600000); };
async function load() { const w = require(path.join(dir, "node_modules", "@fugood", "whisper.node")); for (const useGpu of [true, false]) try { ctx = await w.initWhisper({ filePath: model, useGpu }, "vulkan"); return useGpu; } catch (e) { if (!useGpu) throw e; } }
// Som do arquivo WAV gravado: 16 kHz, mono, 16 bits. Devolve também o volume máximo.
function pcm(file) { const b = fs.readFileSync(file); let i = 12, d; while (i + 8 <= b.length) { const n = b.readUInt32LE(i + 4); if (b.toString("ascii", i, i + 4) === "data") { d = b.subarray(i + 8, Math.min(b.length, i + 8 + n)); break; } i += 8 + n + (n % 2); } if (!d) throw new Error("gravação vazia"); let top = 0; for (let k = 0; k + 1 < d.length; k += 2) top = Math.max(top, Math.abs(d.readInt16LE(k))); return { d: d.buffer.slice(d.byteOffset, d.byteOffset + d.length - (d.length % 2)), top, s: d.length / 32000 }; }
if (require.main === module) {
  const ready = load().then((gpu) => out({ t: "ready", gpu }), (e) => { out({ t: "dead", v: e.message }); process.exit(1); }); rest(); let line = Promise.resolve();
  readline.createInterface({ input: process.stdin }).on("line", (l) => { line = line.then(async () => { const m = JSON.parse(l); rest(); await ready; try { const a = pcm(m.file); if (a.s < 0.4 || a.top < 250) return out({ id: m.id, quiet: true, top: a.top }); const t0 = Date.now(), r = await ctx.transcribeData(a.d, { language: "pt", temperature: 0, maxThreads: Math.max(2, Math.min(8, os.cpus().length >> 1)), prompt: m.hint }).promise; out({ id: m.id, v: r.result, ms: Date.now() - t0, s: a.s }); } catch (e) { out({ id: m.id, error: e.message }); } }); }).on("close", () => process.exit(0));
}
module.exports = { pcm };
