const {parseArgs:p}=require("../extensao/providers.js"),a=require("assert");
a.deepEqual(p('{"steps":[{"text":"s","files":["a"],"text":"i","files":["b"],"text":"t"}],"n":1}'),{steps:[{text:"s",files:["a"]},{text:"i",files:["b"]},{text:"t"}],n:1});
a.deepEqual(p('{"edits":[{"oldText":"a\\"}{","newText":"\\\\"},{"oldText":"x","newText":""}]}'),{edits:[{oldText:'a"}{',newText:"\\"},{oldText:"x",newText:""}]});
a.deepEqual(p('{"a":1,"a":2,"b":[ ],"c":{ },"d":-1.5e3,"e":null}'),{a:2,b:[],c:{},d:-1500,e:null});
a.deepEqual(p(' [ {"a":{"k":1},"a":{"k":2}} , true ] '),[{a:{k:1}},{a:{k:2}},true]);
a.throws(()=>p('{"a":'));for(let k=0;k<3000;k++){const g=d=>{const r=Math.random();return r<.3||d>4?["á\n\"\\",1.5,true,null,"{[,]}"][Math.random()*5|0]:r<.6?Array.from({length:3},()=>g(d+1)):Object.fromEntries(["x","y","z"].map(q=>[q,g(d+1)]))};const o=[g(0),{q:1,q2:g(1)}],s=JSON.stringify(o);const s2=s.replace('{"q":1','{"q":0,"q":1');a.deepEqual(p(s),o);a.deepEqual(p(s2),[o[0],{q:0},o[1]])}
console.log("PASSOU");
