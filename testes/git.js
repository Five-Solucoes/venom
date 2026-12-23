const {Git}=require("../extensao/git.js"),a=require("assert"),fs=require("fs"),cp=require("child_process"),path=require("path");(async()=>{
const r=fs.mkdtempSync("/tmp/git é "),g=new Git(),w=(f,s)=>{fs.mkdirSync(path.dirname(path.join(r,f)),{recursive:true});fs.writeFileSync(path.join(r,f),s)};
a.equal(await g.changes(r),null);await g.run(r,["init"]);w("a.js","1");w("ação nova.js","2");w(".env","S=1");w("k.js","x='AIza"+"a".repeat(35)+"'");w("sub/[b].js","b");
let c=await g.changes(r);await g.inspect(c.top,c.files);console.log(c.files.map(f=>[f.file,f.state,f.secret,f.warn]));
await g.run(r,["config","user.name","T"]);await g.run(r,["config","user.email","t@t"]);const ok=c.files.filter(f=>!f.secret&&!f.warn);const h=await g.commit(c.top,ok,'Cria "projeto"');
a.equal(cp.execSync("git ls-files | wc -l",{cwd:r}).toString().trim(),"3");await g.undo(c.top,h);a.equal((await g.changes(r)).files.length,5);const h1=await g.commit(c.top,(await g.changes(r)).files.filter(f=>!f.secret&&f.file!=="k.js"),"um");
fs.unlinkSync(r+"/a.js");w("sub/[b].js","b2");cp.execSync('git mv "ação nova.js" outra.js',{cwd:r});c=await g.changes(r);console.log(c.files.map(f=>[f.file,f.old,f.state]));
cp.execSync("git add -f .env",{cwd:r});const h2=await g.commit(c.top,c.files.filter(f=>f.state!=="novo"),"dois");console.log(cp.execSync("git show --stat --format=%s HEAD; git status --short",{cwd:r}).toString());a.ok(!cp.execSync("git ls-tree -r HEAD --name-only",{cwd:r}).toString().includes(".env"));
await a.rejects(g.undo(c.top,h1));c=await g.changes(r+"/sub");a.equal(c.sub,"sub");a.equal(c.files.length,0);
cp.execSync("git init --bare -q '"+r+"-srv' && git remote add origin '"+r+"-srv'",{cwd:r});let m=await g.remote(r);console.log(m);await g.push(r,m);m=await g.remote(r);a.equal(m.fresh,false);await a.rejects(g.undo(r,h2),/já foi enviado/);console.log("PASSOU")})().catch(e=>{console.error(e);process.exit(1)});
