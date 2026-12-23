const a=require("assert"),pagos=require("./pagos.js"),others=require("../extensao/providers.js"),{Bridge}=require("../extensao/cloud.js");
others.setUrl("anthropic","http://localhost:11602/a");others.setUrl("openai","http://localhost:11602/o");others.setUrl("opencode","http://localhost:1");
const TOOLS=[{functionDeclarations:[{name:"write",description:"x",parametersJsonSchema:{type:"object",properties:{path:{type:"string"}}}}]}];
async function run(id,key="chave-boa",extra=[],mutate){const notes=[],used=[];const model={anthropic:"claude-sonnet-5-6",openai:"gpt-6.3-astra"}[id];const b=new Bridge({key:async()=>"",extra:async()=>[{model:id+"/"+model,key,first:true},...extra],model:()=>"gemini-flash-latest",root:()=>"/tmp",allowed:()=>true,note:(x)=>notes.push(x),used:(x)=>used.push(x)});const u=await b.start();
 const c=[{role:"user",parts:[{text:"crie"}]}],post=async(m="gemini-flash-latest",t=TOOLS)=>{const r=await fetch(`${u}/models/${m}:streamGenerateContent?alt=sse`,{method:"POST",body:JSON.stringify({systemInstruction:{parts:[{text:"sis"}]},tools:t,contents:c})}),x=await r.text();return x.startsWith("data:")?JSON.parse(x.slice(5)):JSON.parse(x)};
 const out=[];for(let i=0;i<4;i++){const x=await post();if(x.error){out.push("ERRO "+x.error.message);break}const p=x.candidates[0].content;c.push(p);const f=p.parts.filter(y=>y.functionCall);out.push(f.length?"acao":p.parts.at(-1).text);c.push({role:"user",parts:f.length?f.map(y=>({functionResponse:{name:y.functionCall.name,response:{output:"ok"}}})):[{text:"mais"}]});if(mutate&&i===1)mutate(c)}
 b.stop();return{out,notes,used}}
(async()=>{await new Promise(r=>setTimeout(r,200));const log=async()=>(await(await fetch("http://localhost:11602/log")).json());
 for(const id of["anthropic","openai"]){let n=(await log()).length;const r=await run(id);console.log(id,r.out,r.notes);const l=(await log()).slice(n);console.log(l);a.ok(r.out[0]==="acao"&&/Pronto/.test(r.out[1])&&r.out[2]==="acao"&&/Pronto/.test(r.out[3]));a.ok(!l.some(x=>x.startsWith("400"))&&/pensou=3/.test(l[3]));a.equal(r.used[0].in,100);a.ok(r.used[0].cached>0);
  n=(await log()).length;const m=await run(id,"chave-boa",[],(c)=>{c[0].parts[0].text="mudou o começo"});console.log("prefixo mudou:",m.out,(await log()).slice(n));a.equal(m.out.length,4);
  const s=await run(id,"semcredito-1");console.log("sem crédito:",s.out,s.notes);a.ok(/sem crédito/.test(s.out[0]));
  const k=await others.paid(id,"chave-boa");console.log(k);await a.rejects(others.paid(id,"ruim"),/recusou a chave/)}
 // pago não escolhido nunca entra
 console.log("PASSOU");process.exit()})().catch(e=>{console.error(e);process.exit(1)});
