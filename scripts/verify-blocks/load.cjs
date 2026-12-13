const vm=require('vm');const fs=require('fs');const path=require('path');
const L=require('./ent.cjs');
const mk=()=>new Proxy(function(){}, {get:(t,k)=>{ if(k===Symbol.toPrimitive) return ()=>''; if(k==='toString'||k==='valueOf') return ()=>''; if(typeof k==='symbol') return undefined; if(!(k in t)||k==='name'||k==='length') { if(k==='name'||k==='length'){ if(!Object.prototype.hasOwnProperty.call(t,'__'+k)) return mk(); return t['__'+k]; } t[k]=mk(); } return t[k]; }, set:(t,k,v)=>{ if(k==='name'||k==='length') t['__'+k]=v; else t[k]=v; return true; }, apply:()=>mk(), construct:()=>mk()});
const ROOT=(process.env.ENTRYJS || './entryjs') + '/src/playground/blocks/';
function load(file, getter){
  let src=fs.readFileSync(ROOT+file,'utf8');
  src=src.replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm,'').replace(/^import\s+['"][^'"]+['"];?\s*$/gm,'').replace(/^export\s+default\s+/gm,'module.exports = ').replace(/^export\s+/gm,'');
  const Entry=mk(); const ctx={Entry,EntryStatic:mk(),Lang:L,module:{exports:{}},require:()=>mk(),console,window:mk(),document:mk(),navigator:mk(),_ :mk(),$:mk(),Promise,setTimeout,Math,JSON,Object,Array,String,Number,parseInt,parseFloat,isNaN,Date,RegExp,Error,Set,Map,GEHelper:mk(),VideoUtils:mk(),MediaPipeUtils:mk(),clamp:mk(),_clamp:mk(),keyInputList:mk(),flipState:mk(),PromiseManager:mk()};
  ctx.exports=ctx.module.exports; vm.createContext(ctx);
  try{ vm.runInContext(src,ctx,{timeout:8000}); }catch(e){ console.error('LOADERR',file,String(e).slice(0,200)); }
  let m=getter?getter(ctx):ctx.module.exports; let blocks={}, tmpl={}, extra={};
  try{ const s=m.setLanguage&&m.setLanguage(); if(s&&s.ko){ tmpl=s.ko.template||{}; extra=s.ko.Blocks||{}; Object.assign(L.Blocks,extra); Object.assign(L.template,tmpl); } }catch(e){ console.error('LANGERR',file,String(e).slice(0,120)); }
  try{ blocks=m.getBlocks(); }catch(e){ console.error('GETERR',file,String(e).slice(0,200)); }
  return {blocks,tmpl,extra};
}
function render(id,def,tmpl){
  let t=(def.template&&typeof def.template==='string'?def.template:null)||tmpl[id]||L.template[id];
  const ps=Array.isArray(def.params)?def.params:[];
  if(!t) t=ps.map((_,i)=>'%'+(i+1)).join(' ');
  const dds=[];
  let s=String(t).replace(/%(\d+)/g,(m,n)=>{const p=ps[n-1]; if(!p) return ''; const ty=typeof p.type==='string'?p.type:'';
    if(ty==='Text') return typeof p.text==='string'?p.text:'';
    if(ty==='Indicator'||ty==='LineBreak') return '';
    if(ty==='Dropdown'){ const o=(Array.isArray(p.options)?p.options:[]).map(x=>Array.isArray(x)?String(typeof x[0]==='string'||typeof x[0]==='number'?x[0]:'?'):'?'); dds.push(o); return '▽'; }
    if(/Dropdown/.test(ty)){ dds.push(['(목록)']); return '▽'; }
    return '□'; });
  return {text:s.replace(/\s+/g,' ').trim(), dds, cat:typeof def.class==='string'?def.class:'', skeleton:typeof def.skeleton==='string'?def.skeleton:''};
}
module.exports={load,render,L};
if(require.main===module){
  const files=process.argv.slice(2);
  for(const f of files){ const [file,g]=f.split('@'); const {blocks,tmpl}=load(file, g?(ctx)=>g.split('.').reduce((a,k)=>a[k],ctx.Entry):null);
    const ids=Object.keys(blocks); console.log('##',file,ids.length);
    for(const id of ids){ const r=render(id,blocks[id],tmpl); console.log(id,'|',r.skeleton,'|',r.text,'|',JSON.stringify(r.dds)); } }
}
