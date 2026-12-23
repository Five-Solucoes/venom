"use strict";
// Processo separado que transcreve. Recebe uma linha JSON por pedido e fecha sozinho depois de 10 minutos parado.
const path = require("node:path"), readline = require("node:readline"), fs = require("node:fs"), os = require("node:os"), [, , dir, model] = process.argv;
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n"); let ctx, idle; const rest = () => { clearTimeout(idle); idle = setTimeout(() => process.exit(0), 600000); };
async function load() { const w = require(path.join(dir, "node_modules", "@fugood", "whisper.node")); for (const useGpu of [true, false]) try { ctx = await w.initWhisper({ filePath: model, useGpu }, "vulkan"); return useGpu; } catch (e) { if (!useGpu) throw e; } }
// Som do arquivo WAV gravado, no formato que o Whisper pede: 16 kHz, mono, 16 bits. Alguns microfones gravam em outro, então confere o cabeçalho.
// Devolve também o volume máximo original e aumenta a gravação baixa.
function pcm(file) {
  const b = fs.readFileSync(file); let i = 12, d, ch = 1, hz = 16000, bits = 16;
  while (i + 8 <= b.length) { const n = b.readUInt32LE(i + 4), k = b.toString("ascii", i, i + 4); if (k === "fmt ") { ch = b.readUInt16LE(i + 10) || 1; hz = b.readUInt32LE(i + 12) || 16000; bits = b.readUInt16LE(i + 22) || 16; } if (k === "data") { d = b.subarray(i + 8, Math.min(b.length, i + 8 + n)); break; } i += 8 + n + (n % 2); }
  if (!d) throw new Error("gravação vazia"); if (bits !== 8 && bits !== 16) throw new Error(`formato de ${bits} bits não aceito`);
  const w = (bits / 8) * ch, len = Math.floor(d.length / w), at = (k) => { let v = 0; for (let c = 0; c < ch; c++) v += bits === 8 ? (d[k * w + c] - 128) * 256 : d.readInt16LE(k * w + c * 2); return v / ch; };
  const n = Math.floor((len * 16000) / hz), o = new Int16Array(n); let sum = 0, top = 0; for (let k = 0; k < len; k++) sum += at(k); const mid = len ? sum / len : 0;
  for (let k = 0; k < n; k++) { const p = (k * hz) / 16000, a = Math.floor(p), z = at(a), y = a + 1 < len ? at(a + 1) : z, v = z + (y - z) * (p - a) - mid; o[k] = Math.max(-32768, Math.min(32767, Math.round(v))); top = Math.max(top, Math.abs(o[k])); }
  const up = top >= 250 && top < 16000 ? Math.min(20, 20000 / top) : 1; if (up > 1) for (let k = 0; k < n; k++) o[k] = Math.max(-32768, Math.min(32767, Math.round(o[k] * up)));
  return { d: o.buffer, top, s: n / 16000, hz, bits, ch };
}
if (require.main === module) {
  const ready = load().then((gpu) => out({ t: "ready", gpu }), (e) => { out({ t: "dead", v: e.message }); process.exit(1); }); rest(); let line = Promise.resolve();
  readline.createInterface({ input: process.stdin }).on("line", (l) => { line = line.then(async () => { const m = JSON.parse(l); rest(); await ready; try { const a = pcm(m.file); if (a.s < 0.4 || a.top < 250) return out({ id: m.id, quiet: true, top: a.top, s: a.s }); const t0 = Date.now(), r = await ctx.transcribeData(a.d, { language: "pt", temperature: 0, maxThreads: Math.max(2, Math.min(8, os.cpus().length >> 1)), prompt: m.hint }).promise; out({ id: m.id, v: r.result, ms: Date.now() - t0, s: a.s, top: a.top, fmt: `${a.hz}/${a.bits}/${a.ch}` }); } catch (e) { out({ id: m.id, error: e.message }); } }); }).on("close", () => process.exit(0));
}
module.exports = { pcm };
