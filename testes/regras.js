const a=require("assert"),fs=require("fs"),path=require("path"),os=require("os"),{execFileSync:x}=require("child_process"),R=require("../extensao/regras.js"),P=require("../extensao/project.js");
const D=fs.mkdtempSync(path.join(os.tmpdir(),"venom-regras-")),w=(f,t="x")=>{f=path.join(D,f);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,t)};
for(const f of ["src/a.js","clientes/lista.js","src/clientes/b.js","dados/x.csv","config/producao.php","config/producao.exemplo.php","sub/raiz.md","raiz.md","logs/a/b.txt","Segredo.TXT"])w(f);
w(".venomignore","\ufeff# nota\r\nclientes/\r\n*.csv\r\nconfig/producao.*\r\n!config/producao.exemplo.php\r\n/raiz.md\r\nlogs/**\r\nsegredo.txt\r\n");
(async()=>{
  a.deepEqual((await P.walk(D)).sort(),[".venomignore","config/producao.exemplo.php","src/a.js","sub/raiz.md"]);
  a.deepEqual(await P.walk(path.join(D,"src"),100,D),["a.js"]); // pasta citada com @ também respeita
  a.ok(R.hides(D,path.join(D,"clientes")));a.ok(!R.hides(D,path.join(D,"src/a.js")));a.ok(!R.hides(D,path.join(D,"..","fora.csv")));
  w(".venomignore","src/\n");a.ok(R.hides(D,path.join(D,"src/a.js")));fs.unlinkSync(path.join(D,".venomignore"));a.ok(!R.hides(D,path.join(D,"src/a.js")));
  // Cópia de trabalho: vale o arquivo do original, mesmo fora do Git
  const G=path.join(D,"g");fs.mkdirSync(G);const git=(...k)=>x("git",["-c","user.name=a","-c","user.email=a@a.a",...k],{cwd:G,stdio:"pipe"});git("init","-q");fs.writeFileSync(path.join(G,"b.csv"),"1");git("add",".");git("commit","-qm","a");fs.writeFileSync(path.join(G,".venomignore"),"*.csv\n");const C=path.join(D,"copia");git("worktree","add","-q",C);a.ok(R.hides(C,path.join(C,"b.csv")));
  const L=["npm run dev","npm run test *","git fetch *"];
  for(const c of ["npm run dev","  npm  run   dev ","npm run test","npm run test src/a.js","npm run dev && git fetch origin","npm run test 2>&1"])a.ok(R.allowed(c,L),c);
  for(const c of ["npm run devil","npm run dev; rm x","npm run dev && curl x","npm run test $(rm x)","npm run test `x`","npm run test > a.js","npm run test & x","npm run test\nrm x","git push","","npm run test $X","npm run test < a"])a.ok(!R.allowed(c,L),c);
  a.ok(!R.allowed("rm -r x",["* "]));a.ok(!R.allowed("node x.js",["node *"]));
  for(const p of ["*","node *","bash *","npm *","git *","npm run *x","npx *","a && b","/usr/bin/bash *","PowerShell.exe *",""])a.ok(R.badAllow(p),p);
  for(const p of ["npm run dev","npm run test *","php artisan route:list *","node servidor.js","pytest *"])a.equal(R.badAllow(p),"",p);
  for(const c of ["npm publish","npm  publish --x","cd a && npm publish","(npm publish)","npm.cmd publish",'npm "publish"',"NPM Publish"])a.ok(R.blocked(c,["npm publish"]),c);
  for(const c of ["npm publisher","xnpm publish","npm run publish"])a.ok(!R.blocked(c,["npm publish"]),c);a.ok(R.blocked("docker push x",["docker *"]));
  fs.rmSync(D,{recursive:true,force:true});console.log("PASSOU");
})().catch(e=>{console.log("FALHOU",e);process.exit(1)});
