// O Venom reconhece quando o projeto aponta para produção, também em subpastas.
const fs = require("fs"), a = require("assert"), path = require("path"), os = require("os"), { risky } = require("../extensao/project.js"), D = path.join(os.tmpdir(), "venom-prod");
const t = (txt, dir = "") => { fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(path.join(D, dir), { recursive: true }); if (txt !== null) fs.writeFileSync(path.join(D, dir, ".env"), txt); return risky(D); };
for (const x of [null, "", "APP_ENV=local\nDB_HOST=127.0.0.1", 'DATABASE_URL="file:./dev.sqlite"', "DATABASE_URL=postgresql://u:p@localhost:5432/x", "NFSE_AMBIENTE=homologacao", "INTER_AMBIENTE=sandbox", "NFE_AMBIENTE=2", "# APP_ENV=production", "PRODUTO=producao"]) a.equal(t(x, "server"), "", String(x));
for (const x of ["APP_ENV=production", "NODE_ENV=production", "NFSE_AMBIENTE=producao", "NFE_AMBIENTE=1", "TPAMB=1", 'EMISSOR_ENV="producao"']) a.match(t(x, "server"), /server\/\.env diz.*produção/, x);
for (const x of ["DB_HOST=db.site.com", "DATABASE_URL=postgresql://u:p@db.site.com:5432/x", "MONGO_URI=mongodb+srv://u:p@c.mongodb.net/x"]) a.match(t(x), /^o \.env aponta/, x);
console.log("PASSOU");
