// Um "onkeydown" que devolve false cancela a tecla: o campo fica sem aceitar digitação. Já aconteceu na 0.24.0.
const a=require("assert"),fs=require("fs"),path=require("path"),D=path.join(__dirname,"../extensao/media");let n=0;
for(const f of fs.readdirSync(D).filter(f=>f.endsWith(".js")))for(const m of fs.readFileSync(path.join(D,f),"utf8").matchAll(/\.on(?:keydown|keypress|beforeinput|paste|wheel|mousedown)\s*=\s*\(?\w*\)?\s*=>\s*([^\s])/g)){n++;a.equal(m[1],"{",`${f}: use chaves no evento, para não devolver false: ${m[0]}`)}
a.ok(n>3);console.log("PASSOU");
