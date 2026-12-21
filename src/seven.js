;(()=>{
'use strict';
const el=id=>document.getElementById('x'+id),day=i=>'D'+(i+1),put=(p,t,s,c='')=>{let q=document.createElement(t);p.appendChild(q);if(s!=null)q.textContent=s;if(c)q.className=c;return q};
let inputs=[],result=null;
function status(s,warn=false){el('Info').textContent=s;el('Info').classList.toggle('amber',warn)}
const fail=s=>{throw new Error(s)};
function run(label,fn){return task(label,async()=>{try{await fn()}catch(e){status(e.message||String(e),true)}})}
function reset(){result=null;el('Save').disabled=true;el('Result').replaceChildren();status('请核对顺序、每帧标定及拍摄时间后开始筛选。')}
function mini(c,w,h){
 const r=cv(w,h),k=ctx(r);k.imageSmoothingQuality='high';k.drawImage(c,0,0,w,h);return r
}
const thumb=(c,w)=>mini(c,Math.min(c.width,w),Math.max(1,Math.round(c.height*Math.min(1,w/c.width))));
const hex=a=>[...new Uint8Array(a)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function read(f){
 const raw=await f.arrayBuffer(),v=new DataView(raw);
 if(v.byteLength<33||v.getUint32(0)!==0x89504e47||v.getUint8(24)!==8||![0,2,6,4].includes(v.getUint8(25)))fail('请使用 8 位 RGB 或灰度 PNG 纯裁图。');
 for(let a=8;a+12<=v.byteLength;a+=12+v.getUint32(a))if([0x6163544c,0x65584966].includes(v.getUint32(a+4)))fail('含动画或 EXIF 方向信息的 PNG 请先核对。');
 const w=v.getUint32(16),h=v.getUint32(20);
 if(w*h>20000000||Math.max(w,h)>10000)fail('七图模式要求单帧不超过 2000 万像素，且各边不超过 10000 像素。大图请使用下方拼接大图模式。');
 const digest=hex(await crypto.subtle.digest('SHA-256',raw));
 const img=await createImageBitmap(new Blob([raw],{type:'image/png'}),{colorSpaceConversion:'none'}),c=cv(w,h);
 const k=ctx(c);k.drawImage(img,0,0);img.close();
 const data=k.getImageData(0,0,w,h).data;
 for(let i=3;i<data.length;i+=4)if(data[i]!==255)fail('检测到透明或补边区域，请选择无补边的纯裁图。');
 return {f,c,digest,w,h,um:'',time:''}
}
function paint(){
 const g=el('Grid');g.replaceChildren();inputs.forEach((a,i)=>{
 const z=put(g,'div',null,'cell');put(z,'b',day(i)+'　'+a.w+' × '+a.h);z.appendChild(thumb(a.c,300));
 put(z,'span',a.f.name).title=a.f.name;put(z,'span','请核实标定与日序');
 const u=put(put(z,'label','µm / px'),'input');u.type='number';u.min='0.001';u.step='any';u.value=a.um;
 const t=put(put(z,'label','拍摄时间（选填）'),'input');t.type='text';t.value=a.time;t.placeholder='年月日T时分秒';t.title=a.time||'如 2024-01-01T09:30:00';
 a.u=u;a.t=t;u.oninput=()=>{reset();a.um=u.value};t.oninput=()=>{reset();a.time=t.value.trim()};
 for(const d of [-1,1]){const b=put(z,'button',d<0?'←':'→','sm');b.disabled=!inputs[i+d];b.onclick=()=>{reset();[inputs[i],inputs[i+d]]=[inputs[i+d],inputs[i]];paint()}}
 })
}
el('Pick').onclick=()=>el('Files').click();
el('Files').onchange=()=>run('核对七张图',async()=>{
 const ff=[...el('Files').files].sort(compareName);el('Files').value='';reset();inputs=[];el('Grid').replaceChildren();el('Go').disabled=true;
 if(ff.length!==7)fail('请选择同一视野正好 7 张图。');
 const set=[];let px=0;
 for(const [i,f]of ff.entries()){progress('核对图像与标定',day(i),i/7);let a=await read(f);set.push(a);px+=a.w*a.h;if(px>70000000)fail('七张合计超过 7000 万像素，请选用较小同视野组。')}
 if(new Set(set.map(a=>a.digest)).size<7)fail('有重复文件，请逐张核对。');

 inputs=set;paint();el('Go').disabled=false;

 status('请核对文件顺序并填写全部 7 帧标定。')
});
for(const k of ['Side','Top','Method'])el(k).oninput=reset;
const num=(x,n=2)=>Number.isFinite(x)?x.toFixed(n):'—';
const diag=(a,b)=>a>0&&b>0?(b/a-1)*100:null;
const rel=(d,b)=>b>0&&d>0?d/b*100:null;
const dtTime=t=>t&&/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(t)?Date.parse(t+'Z')/3600000:null;
const step=x=>x<=.6?.25:x<=1.3?.5:1;
const ring=(c,r,i)=>{
 const q=r.days[i],p=q.m?.poly;if(!p?.length)return;
 const k=ctx(c);k.beginPath();p.forEach(([x,y],j)=>k[j?'lineTo':'moveTo'](x-q.left,y-q.top));k.closePath();k.strokeStyle='#07faab';k.lineWidth=Math.max(1,c.width/370);k.stroke();
};
function bars(c,q){
 const n=c.width,h=Math.max(32,Math.ceil(n*.125)),bar=cv(n,n+h),k=ctx(bar);
 k.fillStyle='white';k.fillRect(0,n,n,h);k.drawImage(c,0,0);
 k.fillStyle='#102d2f';k.font='bold '+Math.min(Math.round(n*.105),Math.round(h*.4))+'px Arial';k.textAlign='center';k.textBaseline='middle';
 k.fillText(q.bar+' µm',n/2,n+h*.35);k.fillRect(Math.floor((n-q.barpx)/2),n+Math.round(h*.68),q.barpx,Math.max(2,Math.ceil(h*.09)));
 return bar
}
function crop(a,q){return mkCanvas(a.c,q,q.px)}
function ratio(d,i){
 const a=d[i-1],q=d[i];q.rate=diag(a?.d,q.d);q.relative=rel(q.d,d[0].d);
 q.hours=q.time!=null&&a?.time!=null?q.time-a.time:null;
 q.r24=q.hours>0&&q.rate!=null?100*Math.expm1(Math.log1p(q.rate/100)*24/q.hours):null;
}
function reject(r,s){r.why.push(s)}

function normMap(f){
 const {w,h,g}=f, stride=w+1,acc=new Float64Array((h+1)*stride);
 for(let y=0;y<h;y++){let sum=0;for(let x=0,i=y*w;x<w;x++){sum+=g[i+x];acc[(y+1)*stride+x+1]=acc[y*stride+x+1]+sum}}
 function mean(x,y,r){
  const x1=Math.max(x-r,0),x2=Math.min(w,x+r+1),y1=Math.max(y-r,0),y2=Math.min(h,y+r+1);
  return (acc[y2*stride+x2]-acc[y2*stride+x1]-acc[y1*stride+x2]+acc[y1*stride+x1])/((x2-x1)*(y2-y1))
 }
 const high=new Float32Array(w*h),sample=[];
 f.band=new Float32Array(w*h);
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
  const clean=.7*g[i]+.3*mean(x,y,1);
  high[i]=clean-mean(x,y,37);
  f.band[i]=Math.tanh((mean(x,y,2)-mean(x,y,13))/12);
  if(i%37===0)sample.push(Math.abs(high[i]));
 }
 sample.sort((a,b)=>a-b);
 const gain=clamp(25/(sample[Math.floor(sample.length*.85)]+2),.8,2.8),rgba=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<high.length;i++){const v=150+95*Math.tanh(high[i]*gain/95);rgba[i*4]=rgba[i*4+1]=rgba[i*4+2]=v;rgba[i*4+3]=255}
 const out=Tracker.inspect(w,h,rgba);out.gain=gain;return out
}
function ringTest(f,b,p,q,t){
 const r=Math.max(11,Math.max(p.r,q.r)*1.60),end=Math.min(120,Math.max(58,r*2.4)),c=Math.cos(t.a),s=Math.sin(t.a);
 if(end-r<12)return {ok:false,reason:'邻域过窄'};
 const points=[];let all=0;
 for(let y=-end;y<=end;y+=3)for(let x=-end;x<=end;x+=3){
  const d=x*x+y*y;if(d<r*r||d>end*end)continue;all++;
  const u=Math.round(p.x+x),v=Math.round(p.y+y);
  if(u<3||v<3||u>=f.w-3||v>=f.h-3)continue;
  points.push([f.band[u+v*f.w],Math.round(q.x+x*c-y*s),Math.round(q.y+x*s+y*c),(x>=0?1:0)+(y>=0?2:0)])
 }
 const search=(dx,dy)=>{
  const a=Array.from({length:5},()=>[0,0,0,0,0,0]);
  for(let k=0;k<points.length;k++){
   const [aa,u,v,l]=points[k],x=u+dx,y=v+dy;
   if(x<3||y<3||x>=b.w-3||y>=b.h-3)continue;
   const z=b.band[x+y*b.w];
   for(let j=0;j<2;j++){const rec=a[j?4:l];rec[0]+=aa;rec[1]+=z;rec[2]+=aa*aa;rec[3]+=z*z;rec[4]+=aa*z;rec[5]++}
  }
  const corr=([x,y,u,v,xy,n])=>n>=36&&u-x*x/n>n*.001&&v-y*y/n>n*.001?(xy-x*y/n)/Math.sqrt((u-x*x/n)*(v-y*y/n)):-1;
  const peak=corr(a[4]),quads=a.slice(0,4).map(corr);
  return {peak,coverage:a[4][5]/all,dx,dy,quads,support:quads.filter(z=>z>=.15).length}
 };
 let best=search(0,0);
 for(let x=-4;x<=4;x+=2)for(let y=-4;y<=4;y+=2){
  const k=search(x,y);
  if(k.peak-.006*Math.hypot(x,y)>best.peak-.006*Math.hypot(best.dx,best.dy))best=k
 }
 best.ok=best.peak>=.21&&best.support>=2&&best.coverage>=.55;
 return best;
}
function chipTracking(fs,side){
 const orig=Tracker.analyze(fs),extraFrames=fs.map(normMap),alt=Tracker.analyze(extraFrames);
 const rows=[],seen=[];
 for(const [series,frames,route,prefix] of [[orig,fs,'原始','T'],[alt,extraFrames,'局部对比','C']]){
  const {graph,pool}=series;
  const ranks=Tracker.rank(frames,pool,side,true);
  for(const [k,t] of pool.entries()){
   t.uid=prefix+pad(k+1);
   const r0=ranks.find(r=>r.tr===t);
   const r={tr:t,id:t.uid,score:t.sharpness,old:r0?.why||t.reason||'',route,identity:'III',identityReason:'',days:[],why:[],pair:[],geometry:'未测'};
   rows.push(r);
   if(t.count!==7||!t.points.every(p=>p&&p.status!=='review'&&p.status!=='skip')){r.identityReason='缺帧或反查未确认';continue}
   if(!t.zone||graph.main.length!==7){r.identityReason='同一局部区证据不足';continue}
   if(!Number.isFinite(t.similarity)||t.similarity<.56||t.coreAvg<.26||Math.min(...t.coreSeq)<-.08||t.coreDirect<.08){r.identityReason='目标中心纹理不符';continue}
   if(!Tracker.auditDirections(frames,graph,t)){r.identityReason='逐对正反查不符';continue}
   if(prefix==='C'){
    t.points.forEach((q,i)=>q.optics=Tracker.nativeFocus(fs[i],q));
    Tracker.focusSeries(t,fs);r.score=t.sharpness;
   }
   for(let i=1;i<7;i++){
    const tr=Tracker.paths(graph,i-1).trans[i];
    const p=t.points[i-1],q=t.points[i];
    const pair=ringTest(fs[i-1],fs[i],p,q,tr);
    const proj=Tracker.project(fs[i-1],fs[i],tr,p);
    pair.delta=Math.hypot(proj.x-q.x,proj.y-q.y);
    if(pair.delta>Math.max(5,.55*q.r))pair.ok=false;
    r.pair.push(pair)
   }
   r.ok=r.pair.filter(q=>q.ok).length;
   r.identity=r.ok>=4?'I':'II';
   r.identityReason=(r.identity==='I'?'双向及邻域支持':'双向通过，邻域证据较弱')+' '+r.ok+'/6';
  }
 }
 const eligible=rows.filter(r=>r.identity!=='III').sort((a,b)=>(a.route!=='原始'||!!a.old)-(b.route!=='原始'||!!b.old)||a.identity.length-b.identity.length||b.ok-a.ok||b.score-a.score);
 for(const r of eligible){
  const other=seen.find(z=>Tracker.ambiguousFrame(z.tr,r.tr)||Tracker.samePath(z.tr,r.tr));
  if(other){r.identity='III';r.identityReason='重合，保留 '+other.id;r.duplicate=other.id}
  else seen.push(r)
 }
 return {rows:rows.sort((a,b)=>b.score-a.score),graph:orig.graph,aux:alt.graph,gains:extraFrames.map(f=>f.gain)}
}
function classify(r){
 const d=r.days.map(q=>q.d);
 r.present=d.filter(v=>v>0).length;
 r.rise=r.present===7&&d.every((v,i)=>!i||v>d[i-1]);
 r.quality=r.why.filter(s=>!/ 下降$| 持平$/.test(s));
 r.caution=r.days.flatMap((q,i)=>[q.m?.warning,q.jump].filter(Boolean).map(s=>day(i)+' '+s));
 if(r.identity==='III'){r.geometry='未测';return}
 r.geometry=r.quality.length?'Q3':r.old||r.caution.length?'Q2':'Q1';
}

function allowImage(r,n){return !!r.rank&&r.rank<=n&&r.geometry!=='Q3'}
function rank7(x){
 const mode=el('Filter').value;
 x.mode=mode;
 for(const r of x.rows)delete r.rank;
 x.passed=x.rows.filter(r=>{
  if(r.identity==='III')return false;
  if(mode==='review')return true;
  if(r.geometry==='Q3')return false;
  if(mode==='strict')return r.rise;
  if(mode==='priority')return r.identity==='I'&&r.geometry==='Q1';
  return true;
 });
 x.passed.forEach((r,i)=>r.rank=i+1);
 el('Result').replaceChildren();drawScreen(x);
}
el('Filter').onchange=()=>{if(result)rank7(result)};
function plot(r){
 const pts=r.days.map(q=>q.d),mx=Math.max(1,...pts.filter(v=>v>0))*1.22,y=v=>300-v*260/mx;
 let trace='',dots='';
 pts.forEach((v,i)=>{
  const x=92+i*100;
  if(v>0)trace+=(i&&pts[i-1]>0?' L':' M')+x+' '+y(v);
  dots+='<g transform="translate('+x+' 0)" text-anchor="middle">'+(v>0?'<circle cy="'+y(v)+'" r="5" fill="#007468"/><text y="'+(y(v)-12)+'">'+num(v)+'</text>':'<text y="250">NA</text>')+'<text y="332">'+day(i)+'</text></g>';
 });
 return '<svg xmlns="http://www.w3.org/2000/svg" width="770" height="370" viewBox="0 0 770 370" style="width:100%;max-width:710px;height:auto;display:block;margin:auto"><rect width="100%" height="100%" fill="white"/><g font-family="Arial" font-size="18" fill="#163533"><text x="24" y="30">'+r.id+' · Diameter (µm) · '+r.identity+' / '+r.geometry+'</text><path d="M50 44 V300 H742" stroke="#a5b7b7" fill="none"/><text x="27" y="307">0</text><path stroke="#007468" fill="none" stroke-width="3" d="'+trace+'"/>'+dots+'</g></svg>'
}

el('Go').onclick=()=>run('分析同一视野',async()=>{
 reset();const src=inputs,method=el('Method').value,n=+el('Top').value,side=+el('Side').value;
 if(!src.length||![el('Top'),el('Side')].every(x=>x.value&&x.checkValidity()))fail('核对裁图边长和导出名次。');
 const W=Math.min(...src.map(a=>a.w)),H=Math.min(...src.map(a=>a.h));
 if(src.some(a=>!(a.um>0&&a.u.checkValidity())))fail('每帧都需要正数标定值。');
 let last=-Infinity;
 for(const a of src){
  a.time0=dtTime(a.time);if(a.time&&!(Number.isFinite(a.time0)&&a.time0>last))fail('核对采集时间格式与先后顺序，例如 2024-01-01T09:30:00。');
  if(a.time)last=a.time0;
  if(Math.max(...['w','h'].map(k=>Math.abs(a.um*a[k]/(src[0].um*src[0][k])-1)))>.001||Math.abs(a.w*H/(a.h*W)-1)>.001)fail('物理宽高或长宽比相差超过 0.1%，请先核对标定与对应视野。');
  a.px=Math.round(side/a.um);
  if(a.px>Math.min(a.w,a.h,6000)||a.px<64)fail('裁窗应在 64–6000 像素，且不能超过任一帧短边。建议短边上限 '+Math.floor(Math.min(...src.map(x=>Math.min(x.w,x.h,6000)*x.um)))+' µm。');
 }
 const fs=src.map(a=>{const c=mini(a.c,W,H),f=Tracker.inspect(W,H,ctx(c).getImageData(0,0,W,H).data);c.width=1;return f});
 progress('配准视野、局部与单个目标','按对焦质量排序',.12);await delay(20);
 const {graph,aux,gains,rows}=chipTracking(fs,Math.round(side*W/(src[0].w*src[0].um)));

 const frames=src.map((a,i)=>({...fs[i],w0:a.w,h0:a.h,s:fs[i].s*a.w/W}));
 const bar=[500,200,100,50,20].find(x=>x<=side*.32);
 for(const [k,r]of rows.entries()){
  const t=r.tr,meas=r.identity!=='III';
  if(!meas)reject(r,r.identityReason);
  const sharp=t.points.map(p=>p?.optics?.clarity).filter(Number.isFinite).sort((a,b)=>a-b),floor=Math.max(.23,.6*(sharp[3]||0));
  const boxes=frames.map((f,i)=>Tracker.region(frames,t,src[i].px,true)[i]),record={tr:t,boxes};
  for(let i=0;i<7;i++){
   const a=src[i],um=+a.um,g={frames,um,px:a.px},q=boxes[i],v={px:g.px,um,bar,barpx:Math.round(bar/um),time:a.time0,focus:q?.p?.optics?.clarity};
   r.days.push(v);if(!q)continue;v.x=q.x;v.y=q.y;
   if(!meas)continue;
   progress('核对七次测量',r.id+' · '+day(i),.24+.74*(k+i/7)/rows.length);
   if(!i)await delay(4);
   const mag=method==='star'?step(um):null;
   const m=mag?await measure(a.c,q,g,i,mag):fittedOuter(a.c,q,g,i);
   q.p.measure=m;
   const opt=q.p.optics,centre=opt?.centre;
   if(centre)opt.centre={...centre,dx:centre.dx*a.w/W,dy:centre.dy*a.h/H};
   centerCrop(g,record,i);if(centre)opt.centre=centre;
   const left=clamp(q.left,0,a.w-g.px),top=clamp(q.top,0,a.h-g.px);
   const d=diameter(g,m);
   Object.assign(v,{left,top,m,d,mag});
   if(!Number.isFinite(v.focus)||v.focus<floor)reject(r,day(i)+' 清晰度低');
   if(!(d>0&&Number.isFinite(d)))reject(r,day(i)+' 缺测');
   if(m.needsReview)reject(r,day(i)+' 双层待核');
   if(wouldClip(g,{left,top},m))reject(r,day(i)+' 裁窗截断');
   if(i&&d>0&&r.days[i-1].d>0&&d<=r.days[i-1].d)reject(r,day(i)+(d===r.days[i-1].d?' 持平':' 下降'));
   ratio(r.days,i);if(Math.abs(v.rate)>25)v.jump='变化超过 25%';v.frameFlags=r.why.filter(s=>s.startsWith(day(i)+' '));
  }
 }
 rows.forEach(classify);

 result={src,W,H,side,method,rows,auxMain:aux.main,auxZones:aux.zones.length,gains,edges:graph.links,altEdges:aux.links,n,main:graph.main,zones:graph.zones.length,name:'同视野'};
 rank7(result);el('Save').disabled=false;
});

function fullLabel(x,r,i){
 const q=r.days[i],a=x.src[i],c=thumb(a.c,1500),k=ctx(c),s=c.width/a.w;
 k.font='bold '+Math.max(13,c.width/45)+'px Arial';k.strokeStyle='#12ffbd';k.lineWidth=Math.max(2,c.width/420);
 k.strokeRect(q.left*s,q.top*s,q.px*s,q.px*s);k.fillStyle='#12ffbd';const tx=Math.max(0,Math.min(q.left*s,c.width-57)),ty=Math.max(0,q.top*s-28);
 k.fillRect(tx,ty,56,27);k.fillStyle='#072826';k.fillText(r.id,tx+3,ty+21,49);return c
}
function drawScreen(x){
 const page=el('Result'),display=x.passed.slice(0,x.n);
  status(x.name+'　'+(x.method==='outer'?'独立外缘':'StarDist')+'　原配准 '+x.main.length+'/7 · 补充配准 '+x.auxMain.length+'/7 · 位置候选 '+x.rows.filter(r=>r.identity!=='III').length+' 条 · 当前筛选 '+x.passed.length+' 条 · 可导出 '+display.filter(r=>allowImage(r,x.n)).length+' 条');
  put(page,'p','位置 I 为邻域支持较多，II 邻域较弱。Q1 无软件提醒，Q2 有提醒，Q3 仅供排查。清晰度用于排序，变化方向不参与定位。','helper');
 if(!display.length)put(page,'p',x.rows.some(r=>r.identity!=='III')?'当前筛选条件无合格对象。切换到「全部已定位」查看缺测和原因。':'未找到七次可靠定位的目标。可导出全轨迹核查，或在下方常规模块手动查阅。','amber');
 for(const r of display){
  const block=put(page,'div',null,'result');
   put(block,'b',pad(r.rank)+'　'+r.id+'　位置 '+r.identity+' · 轮廓 '+r.geometry+'　清晰度 '+num(r.score*100,1)+'　D7 对 D1 净变化 '+(r.days[6].relative==null?'—':num(r.days[6].relative-100)+'%'));
   put(block,'div',r.route+' · '+r.identityReason+' · '+(r.rise?'六段递增':r.present===7?'含持平或下降':'有效 '+r.present+'/7 帧')+(r.old?' · 初筛提醒 '+r.old:''),'helper');
   if(r.quality.length)put(block,'div',r.quality.join('　'),'amber');
  const grid=put(block,'div',null,'grid7');
  const det=put(block,'details');put(det,'summary','查看七日在视野中的位置与边缘判断');const global=put(det,'div',null,'grid7');
  const warns=[];
  for(const [i,q]of r.days.entries()){
   const a=x.src[i],z=put(grid,'div',null,'cell');put(z,'b',day(i)+' · '+num(q.focus*100,1)+' 分');
   const c=crop(a,q);z.appendChild(thumb(bars(c,q),360));
    put(z,'b',num(q.d)+' µm');put(z,'span',i?'相邻 '+(q.rate==null?'—':num(q.rate)+'%'):q.d>0?'基线 100%':'基线缺测');
   put(z,'span','相对 '+(q.relative!=null?num(q.relative)+'%':'—'));put(z,'span','24 h '+(q.r24==null?'—':num(q.r24)+'%'));
   put(z,'span',q.px+' px · '+num(q.px*25.4/300,1)+' mm¹');
   const b=put(global,'div',null,'cell');b.appendChild(thumb(fullLabel(x,r,i),380));ring(c,r,i);b.appendChild(thumb(c,420));
   for(const flag of [q.m.warning,q.jump])if(flag)warns.push(day(i)+'　'+flag)
  }
  if(warns.length)put(block,'div',warns.join('　·　'),'amber');  if(r.geometry!=='Q3'){const chart=put(block,'div');chart.innerHTML=plot(r)}else put(block,'div','仅供排查 · 此处数字不可作独立单体曲线','amber');
  put(block,'small','¹ 单张纯裁图按 300 ppi 排版时的最大宽度。浏览器显示使用缩略图。')
 }
 const d=put(page,'details');put(d,'summary','逐轨迹筛选记录　'+x.rows.length+' 条');
 for(const r of x.rows)put(d,'div',r.id+'　清晰 '+num(100*r.score,1)+'　'+r.identity+' / '+r.geometry+'　'+(r.rank?'当前第 '+r.rank+' 名':r.identityReason)+'　'+[r.old,r.why.join('、')].filter(Boolean).join(' · ')+'　'+r.days.map(q=>num(q.d,2)).join(' / '),'helper');
}

el('Save').onclick=()=>run('生成七图结果',async()=>{
 const x=result;if(!x)fail('请先分析。');
 const z=new LocalZip(),header=['母视野','局部ID','入选名次','图像导出','清晰度_100','定位相似度_100','局部区','入选与排除原因','方法','时点','输入文件','拍摄时间','间隔_h','标定_um每px','跟踪中心X_px','跟踪中心Y_px','裁图左_px','裁图上_px','裁图边长_px','裁图实际边长_um','标尺标称_um','标尺像素_px','标尺实际_um','单帧清晰度_100','直径_um','相邻变化_um','相邻增长率_pct','相对D1_pct','净增长_pct','折合24h增长率_pct','提示','300ppi纯图最大宽_mm','600ppi纯图最大宽_mm','推理倍率','输入SHA256','位置级别','位置判定','邻域支持对数','配准通道','轮廓级别','初筛诊断','可读帧数','数值六段递增','轨迹尺寸核查','帧核查','相邻环带NCC','邻域有效比例','支持象限','整体预测残差_分析px','图像复核','复核说明','同位编号','单体导出限制'];
 const table=[header],selected=[header],contours=[];
 for(const [j,r]of x.rows.entries()){
  const chosen=allowImage(r,x.n),folder=pad(r.rank||0)+'_'+r.id,lines=[header];
  for(const [i,q]of r.days.entries()){
   const a=x.src[i],m=q.m,prev=r.days[i-1];
   // Preserve the three empty review columns for compatibility with 3.8 CSV readers.
   const row=[x.name,r.id,r.rank,chosen?'是':'否',r.score*100,r.tr.similarity*100,r.tr.zone,r.geometry==='Q3'?'仅复核':r.rank?'当前筛选':r.identity==='III'?r.identityReason:r.why.join('、')||'当前筛选外',x.method==='outer'?'独立外缘圆径':'StarDist 等效径',day(i),a.f.name,a.time,q.hours,q.um,q.x,q.y,q.left,q.top,q.px,q.px*q.um,q.bar,q.barpx,q.barpx*q.um,q.focus!=null?q.focus*100:null,q.d,q.rate!=null?q.d-prev.d:null,q.rate,q.relative,q.relative==null?null:q.relative-100,q.r24,[m?.warning,q.jump].filter(Boolean).join('，'),q.px*25.4/300,q.px*25.4/600,q.mag,a.digest,r.identity,r.identityReason,r.ok,r.route,r.geometry,r.old,r.present,r.present===7?(r.rise?'是':'否'):'',r.why.join('、'),q.frameFlags?.join('、'),r.pair[i-1]?.peak,r.pair[i-1]?.coverage,r.pair[i-1]?.support,r.pair[i-1]?.delta,'','','',(r.geometry==='Q3'?'Q3 仅复核':r.identity==='III'?'定位不足':'需核对是否独立单体')];
   table.push(row);
   if(m)contours.push({track:r.id,day:i+1,selected:chosen,measurement:m});
   if(!chosen)continue;
   progress('打包七日裁图、标尺和复核图',r.id+' · '+day(i),(j+i/7)/x.rows.length);
   selected.push(row);lines.push(row);
   const c=crop(a,q),fn='/'+day(i)+'.png';
   await z.add(folder+'/纯裁图'+fn,await png(c));
   await z.add(folder+'/图外标尺'+fn,await png(bars(c,q)));
   ring(c,r,i);await z.add(folder+'/轮廓核对'+fn,await png(c));
   await z.add(folder+'/视野定位预览'+fn,await png(fullLabel(x,r,i)));
  }
  if(chosen){await z.add(folder+'/逐日直径与变化.csv',csv(lines));await z.add(folder+'/七次直径.svg',plot(r))}
 }
 await z.add('入选导出.csv',csv(selected));await z.add('全轨迹逐帧.csv',csv(table));await z.add('轮廓与掩膜.json',JSON.stringify(contours));  await z.add('局部配准核验.json',JSON.stringify({standard:x.edges,auxiliary:x.altEdges,series:x.rows.map(r=>({id:r.id,identity:r.identity,reason:r.identityReason,profile:r.route,geometry:r.geometry,prior:r.old,support:r.ok,pairs:r.pair,quality:r.quality,alerts:r.caution}))}));
 await z.add('视野与参数.json',JSON.stringify({version:'微序 Weixu 3.8.0',display:x.mode,auxMain:x.auxMain.map(i=>i+1),auxZones:x.auxZones,gains:x.gains,located:x.rows.filter(r=>r.identity!=='III').length,field:x.name,method:x.method,analysisPixels:[x.W,x.H],side_um:x.side,mainDays:x.main.map(i=>i+1),zones:x.zones,tracks:x.rows.length,pass:x.passed.length,exported:x.passed.filter(r=>allowImage(r,x.n)).length,excluded:[],inputs:x.src.map(a=>({filename:a.f.name,sha256:a.digest,umPerPixel:+a.um,source:'手填',time:a.time,width:a.w,height:a.h}))},null,2));
 await z.add('读我.txt','同一视野逐帧标定。仅配准、识别和对焦使用同采样副本。测量在各帧输入像素上进行，StarDist 内部推理按 ≤0.6、≤1.3、>1.3 µm/px 分别取 0.25×、0.5×、1×。外缘拟合输出圆径，StarDist 按掩膜面积计算等效径。定位状态与增长方向分别判定。默认保留七日可读的 Q1、Q2，严增模式额外要求逐次增大。Q3 记录仅供复核，不输出独立单体图片或曲线文件。全轨迹表保留排查数值，请查看最后一列限制。I、II 仅表示位置追踪，III 未纳入测量。局部相关仅提供邻域证据，轨迹重合保留一条。视野之间未去重。\r\n图外标尺在底部白边内，长度取整，表中给出实际值。纯裁图为原像素 PNG，视野定位图是缩略预览。轮廓与掩膜坐标对应输入视野。日期间距不一定为一天，增长率按相邻两次直径之比减一。折合 24 h 率按实测时差取 24/小时数 次幂后减一。无拍摄时间时后者留空。\r\n核查时须检查身份、边缘和对焦。未通过定位核查的轨迹不测量，缺测留空。筛选结果用于展示，不宜推断组间差异。');
 download(z.finish(),x.name+'_'+x.method+'_七图追踪.zip');
});
})();
