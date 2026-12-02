// Test #106: Trend sepetinde oynaklık tahmincisi (23 Kasım taraması; Harvey vd. 2018, Johansson–Boyd 2024).
// Canlı kod (src/trend.js; test102 döngüsü, taker + kayma, fonlama yok). Yalnız oynaklık tahmincisi değişir:
//   bugün : son 30 günlük log getirinin örneklem sapması × √365 (trVol)
//   EWMA h: sıfır ortalamalı üstel ağırlıklı varyans, yarı ömür h ∈ {10, 20, 60} gün (önceden, veride seçilmedi), son 500 gün, × √365
// Ağırlık = puan × min(cap, tv / oynaklık) ÷ coin sayısı, BTC SMA50 kapısı ve puan aynı.
// Ölçüler: yıllık %, düşüş %, Sharpe, oynaklığın oynaklığı (21 g kayan gerçekleşen oynaklığın sapması ÷ ortalaması), en kötü %5 takvim ayı, devir.
// Kesimler: python3 tests/test100-kesim-veri.py <kök>. Kullanım: node tests/test106-trend-oynaklik.js <kök> → tests/test106-trend-oynaklik-report.md
const fs=require('fs'), path=require('path'); const ROOT=process.argv[2]; const DAY=864e5;
const {loadEngine}=require('./engine-node.js'); const E=loadEngine(); const SYMS=E.TREND_DEF.syms; const CUTS=[0,4,8,12,16,20];
const ewv=(a,hl)=>{ const lam=Math.pow(0.5,1/hl); let s=0,w=0,x=1; for(let i=a.length-1;i>=1&&i>=a.length-500;i--){ const r=Math.log(a[i].c/a[i-1].c); s+=x*r*r; w+=x; x*=lam; } return w>0?Math.sqrt(s/w*365):null; };
const VO={'bugün (30 g basit)':null,'EWMA yarı ömür 10 g':a=>ewv(a,10),'EWMA yarı ömür 20 g':a=>ewv(a,20),'EWMA yarı ömür 60 g':a=>ewv(a,60)};
function load(h){ const D={}, ix={}; for(const s of SYMS){ D[s]=fs.readFileSync(path.join(ROOT,'k'+String(h).padStart(2,'0'),'data','arch','1d',s+'.csv'),'utf8').trim().split('\n').map(l=>{ const a=l.split(',').map(Number); return {t:a[0],o:a[1],h:a[2],l:a[3],c:a[4]}; }); ix[s]=new Map(D[s].map((b,i)=>[b.t,i])); } return {D,ix}; }
function run({D,ix},vf){ const s=E.trendNew({}); const out=new Map(); let turn=0; const T1=D.BTCUSDT[D.BTCUSDT.length-1].t+DAY;
  for(let t=Date.UTC(2020,5,1);t<T1;t+=DAY){ const data={}, long={}, px={}, close={};
    for(const k of SYMS){ const a=D[k]; let i=ix[k].get(t); if(i==null){ i=a.findIndex(b=>b.t>=t); if(i<0) i=a.length; } data[k]=a.slice(Math.max(0,i-130),i); long[k]=a.slice(Math.max(0,i-501),i); if(a[i]&&a[i].t===t){ px[k]=a[i].o; close[k]=a[i].c; } }
    E.trendMark(s,px,t,null); const tg=E.trendTargets(data,s.cfg);
    if(vf){ const act=SYMS.filter(k=>tg.w[k].score!=null).length; for(const k of SYMS){ const w=tg.w[k]; if(w.score==null){ w.w=0; continue; } const v=vf(long[k]); w.vol=v; w.w=tg.btcOk&&v>0?w.score*Math.min(s.cfg.cap,s.cfg.tv/v)/act:0; } }
    const eq0=E.trendEq(s,px); const evs=E.trendRebalance(s,tg,px,t)||[]; for(const ev of evs) if(ev&&ev.usd) turn+=ev.usd/eq0;
    E.trendMark(s,close,t+DAY-1,null); out.set(t,E.trendEq(s,close)/s.start); }
  return {eq:out,turn}; }
function stats(eq,from,to){ const ks=[...eq.keys()].filter(t=>t>=from&&t<to).sort((a,b)=>a-b); let pk=eq.get(ks[0]),dd=0; const r=[];
  for(let i=1;i<ks.length;i++){ const a=eq.get(ks[i-1]), b=eq.get(ks[i]); r.push(b/a-1); pk=Math.max(pk,b); dd=Math.min(dd,b/pk-1); }
  const m=r.reduce((x,y)=>x+y,0)/r.length, sd=Math.sqrt(r.reduce((x,y)=>x+(y-m)**2,0)/r.length);
  const rv=[]; for(let i=21;i<=r.length;i++){ const w=r.slice(i-21,i), mm=w.reduce((x,y)=>x+y,0)/21; rv.push(Math.sqrt(w.reduce((x,y)=>x+(y-mm)**2,0)/21)); } const rvm=rv.reduce((x,y)=>x+y,0)/rv.length, vov=Math.sqrt(rv.reduce((x,y)=>x+(y-rvm)**2,0)/rv.length)/rvm;
  const mo={}; for(const t of ks){ const k=new Date(t).toISOString().slice(0,7); (mo[k]=mo[k]||[]).push(eq.get(t)); } const mr=Object.values(mo).map(v=>v[v.length-1]/v[0]-1).sort((a,b)=>a-b); const w5=mr[Math.floor(0.05*(mr.length-1))];
  return {cagr:((eq.get(ks[ks.length-1])/eq.get(ks[0]))**(365/r.length)-1)*100,dd:dd*100,sh:sd>0?m/sd*Math.sqrt(365):0,vov,w5:w5*100}; }
const f=(x,d=0)=>(x>=0?'+':'')+x.toFixed(d).replace('.',','), g=x=>x.toFixed(2).replace('.',',');
const DATA={}; for(const h of CUTS) DATA[h]=load(h);
const R={}; for(const [nm,vf] of Object.entries(VO)){ R[nm]={}; for(const h of CUTS) R[nm][h]=run(DATA[h],vf); console.log(nm); }
const base=Object.keys(VO)[0]; const ks=[...R[base][0].eq.keys()].sort((a,b)=>a-b); const T0=ks[0], T1=ks[ks.length-1]+1, TM=Math.round((T0+T1)/2/DAY)*DAY, L12=T1-365*DAY, yrs=(T1-T0)/365/DAY;
const per=[['tümü',T0,T1],['1. yarı',T0,TM],['2. yarı',TM,T1],['son 12 ay',L12,T1]];
const L=['# Test #106: Trend sepetinde oynaklık tahmincisi\n',`Canlı kod (src/trend.js, tv ${String(E.TREND_DEF.tv).replace('.',',')}, cap ${E.TREND_DEF.cap}), BTC·ETH·SOL·BNB, ${new Date(T0).toISOString().slice(0,10)} → ${new Date(T1).toISOString().slice(0,10)}. Yalnız oynaklık tahmincisi değişir; yarı ömürler önceden. Hücre: yıllık % / düşüş % / Sharpe.\n`,
 '## 00 UTC kesimi\n','| Tahminci | devir (yılda ×özkaynak) | oynaklığın oynaklığı | en kötü %5 ay | tümü | 1. yarı | 2. yarı | son 12 ay |','|---|---|---|---|---|---|---|---|'];
for(const nm in R){ const x=R[nm][0]; const z0=stats(x.eq,T0,T1); L.push(`| ${nm} | ${(x.turn/yrs).toFixed(1).replace('.',',')} | ${g(z0.vov)} | ${f(z0.w5,1)} % | ${per.map(([,a,b])=>{ const z=stats(x.eq,a,b); return `${f(z.cagr)} / ${f(z.dd)} / ${g(z.sh)}`; }).join(' | ')} |`); }
L.push('','## Altı kesim saatinde Sharpe (en kötü – ortanca – en iyi) ve en kötü %5 ay\n','| Tahminci | tümü | 1. yarı | 2. yarı | son 12 ay | en kötü %5 ay (ortanca) | kesimlerde bugünü geçme (Sharpe) |','|---|---|---|---|---|---|---|');
for(const nm in R){ const cells=per.map(([,a,b])=>{ const v=CUTS.map(h=>stats(R[nm][h].eq,a,b).sh).sort((x,y)=>x-y); return `${g(v[0])} – ${g((v[2]+v[3])/2)} – ${g(v[5])}`; });
  const w5=CUTS.map(h=>stats(R[nm][h].eq,T0,T1).w5).sort((x,y)=>x-y); const wins=CUTS.filter(h=>stats(R[nm][h].eq,T0,T1).sh>stats(R[base][h].eq,T0,T1).sh).length;
  L.push(`| ${nm} | ${cells.join(' | ')} | ${f((w5[2]+w5[3])/2,1)} % | ${nm===base?'—':wins+'/6'} |`); }
fs.writeFileSync(path.join(__dirname,'test106-trend-oynaklik-report.md'),L.join('\n')+'\n'); console.log(L.join('\n'));
