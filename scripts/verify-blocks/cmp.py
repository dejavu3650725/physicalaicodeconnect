import json,re,difflib,sys
mine=json.load(open('out/mine.json')); real=json.load(open('out/real.json'))
def mtext(b):
    dds=[]
    def rep(m):
        p=b['params'].get(m.group(1))
        if not p: return ''
        if p['kind']=='dropdown': dds.append([o[0] for o in p['options'] or []]); return '▽'
        return '□'
    s=re.sub(r'%([A-Z_0-9]+)',rep,b['tpl']); 
    return re.sub(r'\s+',' ',s.replace('▼','')).strip(), dds
def nz(s): return re.sub(r'\s+','',s)
seen=set(); res={'ok':0,'text':[],'dd':[],'none':[]}
which=sys.argv[1:] or ['entry-hamster','entry-hamster-s','entry-tory']
for pk in which:
    for b in mine[pk]:
        if b['id'] in seen: continue
        seen.add(b['id']); t,dds=mtext(b)
        r=real.get(b['id']); how='id'
        if not r:
            pool={k:v for k,v in real.items()}
            best=max(pool.items(),key=lambda kv: difflib.SequenceMatcher(None,nz(t),nz(kv[1]['text'])).ratio())
            ratio=difflib.SequenceMatcher(None,nz(t),nz(best[1]['text'])).ratio()
            if ratio<0.55: res['none'].append((pk,b['id'],t,best[0],best[1]['text'],round(ratio,2))); continue
            r=best[1]; how=best[0]+f'({ratio:.2f})'
        rt=r['text']
        if nz(rt)!=nz(t): res['text'].append((b['id'],how,t,rt,r['dds']))
        else:
            rd=[d for d in r['dds']]
            bad=[(a,c) for a,c in zip(dds,rd) if c!=['(목록)'] and [x for x in a if x not in c]]
            if bad or len(dds)!=len(rd): res['dd'].append((b['id'],how,t,dds,rd))
            else: res['ok']+=1
print('일치',res['ok'],'| 문구 다름',len(res['text']),'| 보기 다름',len(res['dd']),'| 원본에서 못 찾음',len(res['none']))
print('\n== 문구 다름')
for x in res['text']: print(f"{x[0]} [{x[1]}]\n   내것: {x[2]}\n   원본: {x[3]}  {json.dumps(x[4],ensure_ascii=False)[:300]}")
print('\n== 보기 다름')
for x in res['dd']: print(f"{x[0]} [{x[1]}] {x[2]}\n   내것: {json.dumps(x[3],ensure_ascii=False)[:400]}\n   원본: {json.dumps(x[4],ensure_ascii=False)[:400]}")
print('\n== 못 찾음')
for x in res['none']: print(f"{x[0]} {x[1]} | {x[2]}  ~ {x[3]}: {x[4]} ({x[5]})")
