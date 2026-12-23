// Dublê rigoroso da Anthropic (/a) e da OpenAI (/o): confere chave, ordem das mensagens e raciocínio devolvido igual.
const http=require("http"),crypto=require("crypto");const hash=(x)=>crypto.createHash("md5").update(JSON.stringify(x,(k,v)=>k==="cache_control"?undefined:v)).digest("hex");
const log=[];let n=0;
const srv=http.createServer((q,r)=>{let b="";q.on("data",d=>b+=d).on("end",()=>{
 const J=(c,o)=>{r.writeHead(c,{"content-type":"application/json"});r.end(JSON.stringify(o))};const bad=(m,c=400)=>{log.push("400 "+m);J(c,{type:"error",error:{type:"invalid_request_error",message:m}})};
 const A=q.url.startsWith("/a"),key=A?q.headers["x-api-key"]:(q.headers.authorization||"").replace("Bearer ","");if(q.url==="/log"){return J(200,log)}
 if(/ruim/.test(key||"ruim"))return bad("invalid x-api-key",401);
 if(/\/models/.test(q.url))return J(200,{data:A?[{id:"claude-opus-5-6",created_at:"2026-11-01T00:00:00Z"},{id:"claude-sonnet-5-6",created_at:"2026-11-01T00:00:00Z"},{id:"claude-haiku-5-5",created_at:"2026-08-01T00:00:00Z"}]:[{id:"gpt-6.3-astra",created:9},{id:"gpt-6.2-sol",created:8},{id:"gpt-image-3",created:9},{id:"text-embedding-3",created:1}]});
 const j=JSON.parse(b);if(/semcredito/.test(key))return A?bad("Your credit balance is too low to access the Anthropic API."):J(429,{error:{message:"You exceeded your current quota",code:"insufficient_quota"}});
 r.writeHead.bind(r);const ev=(o)=>r.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`);
 if(A){
  if(q.headers["anthropic-version"]!=="2023-06-01")return bad("version");if("temperature" in j)return bad("temperature");
  let pend=null;for(let i=0;i<j.messages.length;i++){const m=j.messages[i];if(i===0&&m.role!=="user")return bad("first message");for(const x of m.content){if(x.type==="text"&&!x.text.trim())return bad("text content blocks must be non-empty");if(x.type==="thinking"){const h=hash([j.system,j.tools,j.messages.slice(0,i)]);if(x.signature!==h)return bad("thinking: The block is bound to a different conversation")}}
   if(pend){const got=m.content.filter(x=>x.type==="tool_result").map(x=>x.tool_use_id).sort().join();if(got!==pend)return bad("tool_use ids were found without tool_result blocks: "+pend+" / "+got)}
   const t=m.content.filter(x=>x.type==="tool_use").map(x=>x.id).sort().join();pend=m.role==="assistant"&&t?t:null}
  const last=j.messages.at(-1),done=last.content.some(x=>x.type==="tool_result"),th=j.messages.flatMap(m=>m.content).filter(x=>x.type==="thinking").length;log.push(`a ${j.model} msgs=${j.messages.length} pensou=${th} esforco=${j.output_config?.effort}`);
  r.writeHead(200,{"content-type":"text/event-stream"});ev({type:"message_start",message:{usage:{input_tokens:10,cache_read_input_tokens:90,cache_creation_input_tokens:0}}});const sig=hash([j.system,j.tools,j.messages]);
  ev({type:"content_block_start",index:0,content_block:{type:"thinking",thinking:"",signature:""}});ev({type:"content_block_delta",index:0,delta:{type:"thinking_delta",thinking:"pensando"}});ev({type:"content_block_delta",index:0,delta:{type:"signature_delta",signature:sig}});ev({type:"content_block_stop",index:0});
  const has=(x)=>j.tools?.some(t=>t.name===x);
  if(!done&&has("write")){ev({type:"content_block_start",index:1,content_block:{type:"tool_use",id:"toolu_"+(++n),name:"write",input:{}}});const s=JSON.stringify({path:"claude.txt",content:"feito pelo claude\n"});ev({type:"content_block_delta",index:1,delta:{type:"input_json_delta",partial_json:s.slice(0,9)}});ev({type:"content_block_delta",index:1,delta:{type:"input_json_delta",partial_json:s.slice(9)}});ev({type:"content_block_stop",index:1});ev({type:"message_delta",delta:{stop_reason:"tool_use"},usage:{output_tokens:20}})}
  else{ev({type:"content_block_start",index:1,content_block:{type:"text",text:""}});ev({type:"content_block_delta",index:1,delta:{type:"text_delta",text:"Pronto, resposta do Claude."}});ev({type:"content_block_stop",index:1});ev({type:"message_delta",delta:{stop_reason:"end_turn"},usage:{output_tokens:9}})}
  ev({type:"message_stop"});return r.end();
 }
 if(q.url!=="/o/responses")return bad("Function tools are not supported in chat completions; use /v1/responses");if(j.store!==false)return bad("store");
 const calls=new Set(),outs=new Set();for(const x of j.input){if(x.type==="function_call")calls.add(x.call_id);if(x.type==="function_call_output"){if(!calls.has(x.call_id))return bad("No tool call found for "+x.call_id);outs.add(x.call_id)}}for(const c of calls)if(!outs.has(c))return bad("No tool output found for "+c);
 const rs=j.input.filter(x=>x.type==="reasoning");if(rs.some(x=>x.encrypted_content!=="cifrado"))return bad("reasoning encrypted_content");log.push(`o ${j.model} itens=${j.input.length} pensou=${rs.length} esforco=${j.reasoning?.effort}`);
 const done=j.input.at(-1).type==="function_call_output",out=[{type:"reasoning",id:"rs_"+(++n),encrypted_content:"cifrado",summary:[{type:"summary_text",text:"pensando"}]}];
 out.push(!done&&j.tools?.length?{type:"function_call",id:"fc_"+n,call_id:"call_x"+n,name:"write",arguments:JSON.stringify({path:"gpt.txt",content:"feito pelo gpt\n"}),status:"completed"}:{type:"message",id:"m_"+n,role:"assistant",status:"completed",content:[{type:"output_text",text:"Pronto, resposta do GPT.",annotations:[]}]});
 r.writeHead(200,{"content-type":"text/event-stream"});out.forEach((item,i)=>ev({type:"response.output_item.done",output_index:i,item}));ev({type:"response.completed",response:{status:"completed",usage:{input_tokens:100,input_tokens_details:{cached_tokens:60},output_tokens:9}}});r.end();
})});srv.listen(11602);module.exports=srv;
