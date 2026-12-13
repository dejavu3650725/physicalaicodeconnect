const vm=require('vm');const fs=require('fs');const ctx={};vm.createContext(ctx);
vm.runInContext(fs.readFileSync((process.env.ENTRYJS || './entryjs') + '/extern/lang/ko.js','utf8').replace(/^.*module\.exports.*$/m,''),ctx);
const L=ctx.Lang; module.exports=L;
if(require.main===module){const mine=JSON.parse(fs.readFileSync(__dirname + '/out/mine.json'));const seen=new Set();
 const norm=s=>String(s).replace(/%[A-Z_0-9]+/g,'□').replace(/%\d+/g,'□').replace(/▼/g,'').replace(/\s+/g,' ').replace(/(□\s*)+$/,'').replace(/\s*□\s*/g,' □ ').replace(/\s+/g,' ').trim();
 for(const pk of ['entry-hamster','entry-hamster-s','entry-tory']) for(const b of mine[pk]){ if(seen.has(b.id)) continue; seen.add(b.id);
  const t=L.template[b.id]; if(t===undefined){console.log('없음  ',pk,b.id,'|',b.tpl);continue;}
  const a=norm(b.tpl+(b.tplElse?' □ '+b.tplElse:'')), c=norm(t);
  if(a!==c && norm(b.tpl)!==c) console.log('다름  ',b.id,'\n   내것:',a,'\n   원본:',c);
 }}
