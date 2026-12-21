;(()=>{
'use strict';
const el=id=>document.getElementById('x'+id),day=i=>'D'+(i+1),put=(p,t,s,c='')=>{let q=document.createElement(t);p.appendChild(q);if(s!=null)q.textContent=s;if(c)q.className=c;return q};
let inputs=[],result=null;
function status(s,warn=false){el('Info').textContent=s;el('Info').classList.toggle('amber',warn)}
const fail=s=>{throw new Error(s)};
function run(label,fn){return task(label,async()=>{try{await fn()}catch(e){status(e.message||String(e),true)}})}
function reset(){result=null;el('Save').disabled=true;el('Result').replaceChildren();status('Check the frame order, calibration and acquisition times before tracking.')}
function mini(c,w,h){
 const r=cv(w,h),k=ctx(r);k.imageSmoothingQuality='high';k.drawImage(c,0,0,w,h);return r
}
const thumb=(c,w)=>mini(c,Math.min(c.width,w),Math.max(1,Math.round(c.height*Math.min(1,w/c.width))));
const hex=a=>[...new Uint8Array(a)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function read(f){
 const raw=await f.arrayBuffer(),v=new DataView(raw);
 if(v.byteLength<33||v.getUint32(0)!==0x89504e47||v.getUint8(24)!==8||![0,2,6,4].includes(v.getUint8(25)))fail('Use unmarked 8-bit RGB or grayscale PNG crops.');
 for(let a=8;a+12<=v.byteLength;a+=12+v.getUint32(a))if([0x6163544c,0x65584966].includes(v.getUint32(a+4)))fail('Check the orientation and save a static PNG without EXIF metadata.');
 const w=v.getUint32(16),h=v.getUint32(20);
 if(w*h>20000000||Math.max(w,h)>10000)fail('Each image must fit within 20 megapixels and 10,000 px per side. For larger images, use the mosaic mode below.');
 const digest=hex(await crypto.subtle.digest('SHA-256',raw));
 const img=await createImageBitmap(new Blob([raw],{type:'image/png'}),{colorSpaceConversion:'none'}),c=cv(w,h);
 const k=ctx(c);k.drawImage(img,0,0);img.close();
 const data=k.getImageData(0,0,w,h).data;
 for(let i=3;i<data.length;i+=4)if(data[i]!==255)fail('The image contains transparent pixels. Choose a crop without transparency or padding.');
 return {f,c,digest,w,h,um:'',time:''}
}
function paint(){
 const g=el('Grid');g.replaceChildren();inputs.forEach((a,i)=>{
 const z=put(g,'div',null,'cell');put(z,'b',day(i)+' · '+a.w+' × '+a.h);z.appendChild(thumb(a.c,300));
 put(z,'span',a.f.name).title=a.f.name;put(z,'span','Check scale and order');
 const u=put(put(z,'label','µm / px'),'input');u.type='number';u.min='0.001';u.step='any';u.value=a.um;
 const t=put(put(z,'label','Time (optional)'),'input');t.type='text';t.value=a.time;t.placeholder='YYYY-MM-DDThh:mm';t.title=a.time||'Example 2024-01-01T09:30:00';
 a.u=u;a.t=t;u.oninput=()=>{reset();a.um=u.value};t.oninput=()=>{reset();a.time=t.value.trim()};
 for(const d of [-1,1]){const b=put(z,'button',d<0?'←':'→','sm');b.disabled=!inputs[i+d];b.onclick=()=>{reset();[inputs[i],inputs[i+d]]=[inputs[i+d],inputs[i]];paint()}}
 })
}
el('Pick').onclick=()=>el('Files').click();
el('Files').onchange=()=>run('Checking seven images',async()=>{
 const ff=[...el('Files').files].sort(compareName);el('Files').value='';reset();inputs=[];el('Grid').replaceChildren();el('Go').disabled=true;
 if(ff.length!==7)fail('Select exactly 7 images of the same field.');
 const set=[];let px=0;
 for(const [i,f]of ff.entries()){progress('Checking images and calibration',day(i),i/7);let a=await read(f);set.push(a);px+=a.w*a.h;if(px>70000000)fail('The seven images exceed 70 megapixels in total. Choose smaller crops of the same field.')}
 if(new Set(set.map(a=>a.digest)).size<7)fail('Duplicate files detected. Check each frame.');

 inputs=set;paint();el('Go').disabled=false;

 status('Check the order and enter the pixel size for each of the 7 frames.')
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
 if(end-r<12)return {ok:false,reason:'Insufficient space around the target'};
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
 for(const [series,frames,route,prefix] of [[orig,fs,'Original','T'],[alt,extraFrames,'Local contrast','C']]){
  const {graph,pool}=series;
  const ranks=Tracker.rank(frames,pool,side,true);
  for(const [k,t] of pool.entries()){
   t.uid=prefix+pad(k+1);
   const r0=ranks.find(r=>r.tr===t);
   const r={tr:t,id:t.uid,score:t.sharpness,old:r0?.why||t.reason||'',route,identity:'III',identityReason:'',days:[],why:[],pair:[],geometry:'Unmeasured'};
   rows.push(r);
   if(t.count!==7||!t.points.every(p=>p&&p.status!=='review'&&p.status!=='skip')){r.identityReason='Missing frame or unconfirmed reverse match';continue}
   if(!t.zone||graph.main.length!==7){r.identityReason='Insufficient support for the same local region';continue}
   if(!Number.isFinite(t.similarity)||t.similarity<.56||t.coreAvg<.26||Math.min(...t.coreSeq)<-.08||t.coreDirect<.08){r.identityReason='Central texture mismatch';continue}
   if(!Tracker.auditDirections(frames,graph,t)){r.identityReason='Inconsistent forward and backward tracking';continue}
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
   r.identityReason=(r.identity==='I'?'Bidirectional match with neighborhood support':'Bidirectional match with weak neighborhood support')+' '+r.ok+'/6';
  }
 }
 const eligible=rows.filter(r=>r.identity!=='III').sort((a,b)=>(a.route!=='Original'||!!a.old)-(b.route!=='Original'||!!b.old)||a.identity.length-b.identity.length||b.ok-a.ok||b.score-a.score);
 for(const r of eligible){
  const other=seen.find(z=>Tracker.ambiguousFrame(z.tr,r.tr)||Tracker.samePath(z.tr,r.tr));
  if(other){r.identity='III';r.identityReason='Duplicate of retained track '+other.id;r.duplicate=other.id}
  else seen.push(r)
 }
 return {rows:rows.sort((a,b)=>b.score-a.score),graph:orig.graph,aux:alt.graph,gains:extraFrames.map(f=>f.gain)}
}
function classify(r){
 const d=r.days.map(q=>q.d);
 r.present=d.filter(v=>v>0).length;
 r.rise=r.present===7&&d.every((v,i)=>!i||v>d[i-1]);
 r.quality=r.why.filter(s=>!/ decreased$| unchanged$/.test(s));
 r.caution=r.days.flatMap((q,i)=>[q.m?.warning,q.jump].filter(Boolean).map(s=>day(i)+' '+s));
 if(r.identity==='III'){r.geometry='Unmeasured';return}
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

el('Go').onclick=()=>run('Analyzing one field',async()=>{
 reset();const src=inputs,method=el('Method').value,n=+el('Top').value,side=+el('Side').value;
 if(!src.length||![el('Top'),el('Side')].every(x=>x.value&&x.checkValidity()))fail('Check the crop size and the number of tracks to export.');
 const W=Math.min(...src.map(a=>a.w)),H=Math.min(...src.map(a=>a.h));
 if(src.some(a=>!(a.um>0&&a.u.checkValidity())))fail('Enter a positive pixel size for each frame.');
 let last=-Infinity;
 for(const a of src){
  a.time0=dtTime(a.time);if(a.time&&!(Number.isFinite(a.time0)&&a.time0>last))fail('Enter acquisition times in chronological order using the format 2024-01-01T09:30:00.');
  if(a.time)last=a.time0;
  if(Math.max(...['w','h'].map(k=>Math.abs(a.um*a[k]/(src[0].um*src[0][k])-1)))>.001||Math.abs(a.w*H/(a.h*W)-1)>.001)fail('Physical dimensions or aspect ratios differ by more than 0.1%. Check the calibration and field of view.');
  a.px=Math.round(side/a.um);
  if(a.px>Math.min(a.w,a.h,6000)||a.px<64)fail('The crop must be 64–6000 px per side and fit every frame. Recommended upper limit '+Math.floor(Math.min(...src.map(x=>Math.min(x.w,x.h,6000)*x.um)))+' µm.');
 }
 const fs=src.map(a=>{const c=mini(a.c,W,H),f=Tracker.inspect(W,H,ctx(c).getImageData(0,0,W,H).data);c.width=1;return f});
 progress('Registering the field and tracking individual targets','Ranking by sharpness',.12);await delay(20);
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
   progress('Checking measurements across seven frames',r.id+' · '+day(i),.24+.74*(k+i/7)/rows.length);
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
   if(!Number.isFinite(v.focus)||v.focus<floor)reject(r,day(i)+' low sharpness');
   if(!(d>0&&Number.isFinite(d)))reject(r,day(i)+' missing measurement');
   if(m.needsReview)reject(r,day(i)+' check double edge');
   if(wouldClip(g,{left,top},m))reject(r,day(i)+' clipped by crop');
   if(i&&d>0&&r.days[i-1].d>0&&d<=r.days[i-1].d)reject(r,day(i)+(d===r.days[i-1].d?' unchanged':' decreased'));
   ratio(r.days,i);if(Math.abs(v.rate)>25)v.jump='Change exceeds 25%';v.frameFlags=r.why.filter(s=>s.startsWith(day(i)+' '));
  }
 }
 rows.forEach(classify);

 result={src,W,H,side,method,rows,auxMain:aux.main,auxZones:aux.zones.length,gains,edges:graph.links,altEdges:aux.links,n,main:graph.main,zones:graph.zones.length,name:'Field'};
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
  status(x.name+' · '+(x.method==='outer'?'Outer-edge fit':'StarDist')+' · Original registration '+x.main.length+'/7 · Local contrast '+x.auxMain.length+'/7 · Located '+x.rows.filter(r=>r.identity!=='III').length+' · Selected '+x.passed.length+' · Eligible for export '+display.filter(r=>allowImage(r,x.n)).length);
  put(page,'p','Position grades I and II indicate stronger and weaker neighborhood support. Q1 has no warnings, Q2 has warnings and Q3 requires review. Sharpness determines rank. Tracking is independent of size trends.','helper');
 if(!display.length)put(page,'p',x.rows.some(r=>r.identity!=='III')?'No tracks meet this filter. Select “All located tracks” to see missing measurements and warnings.':'No target could be reliably located in all seven frames. Export all tracks for review or check the images manually in the workspace below.','amber');
 for(const r of display){
  const block=put(page,'div',null,'result');
   put(block,'b',pad(r.rank)+' · '+r.id+' · Position '+r.identity+' · Contour '+r.geometry+' · Sharpness '+num(r.score*100,1)+' · D7 vs D1 change '+(r.days[6].relative==null?'—':num(r.days[6].relative-100)+'%'));
   put(block,'div',r.route+' · '+r.identityReason+' · '+(r.rise?'Increase in all six intervals':r.present===7?'Includes a plateau or decrease':'Measured in '+r.present+'/7 frames')+(r.old?' · Initial warning · '+r.old:''),'helper');
   if(r.quality.length)put(block,'div',r.quality.join(' · '),'amber');
  const grid=put(block,'div',null,'grid7');
  const det=put(block,'details');put(det,'summary','Review positions and contours across all seven frames');const global=put(det,'div',null,'grid7');
  const warns=[];
  for(const [i,q]of r.days.entries()){
   const a=x.src[i],z=put(grid,'div',null,'cell');put(z,'b',day(i)+' · '+num(q.focus*100,1)+'/100');
   const c=crop(a,q);z.appendChild(thumb(bars(c,q),360));
    put(z,'b',num(q.d)+' µm');put(z,'span',i?'Change '+(q.rate==null?'—':num(q.rate)+'%'):q.d>0?'Baseline 100%':'No baseline');
   put(z,'span','Relative to D1 '+(q.relative!=null?num(q.relative)+'%':'—'));put(z,'span','24 h '+(q.r24==null?'—':num(q.r24)+'%'));
   put(z,'span',q.px+' px · '+num(q.px*25.4/300,1)+' mm¹');
   const b=put(global,'div',null,'cell');b.appendChild(thumb(fullLabel(x,r,i),380));ring(c,r,i);b.appendChild(thumb(c,420));
   for(const flag of [q.m.warning,q.jump])if(flag)warns.push(day(i)+' · '+flag)
  }
  if(warns.length)put(block,'div',warns.join(' · '),'amber');  if(r.geometry!=='Q3'){const chart=put(block,'div');chart.innerHTML=plot(r)}else put(block,'div','Review only. Do not use these measurements as a growth curve for an individual organoid.','amber');
  put(block,'small','¹ Maximum print width of the unmarked crop at 300 ppi. The browser displays thumbnails.')
 }
 const d=put(page,'details');put(d,'summary','Screening log · '+x.rows.length);
 for(const r of x.rows)put(d,'div',r.id+' · Sharpness '+num(100*r.score,1)+' · '+r.identity+' / '+r.geometry+' · '+(r.rank?'Rank '+r.rank:r.identityReason)+' · '+[r.old,r.why.join(', ')].filter(Boolean).join(' · ')+' · '+r.days.map(q=>num(q.d,2)).join(' / '),'helper');
}

el('Save').onclick=()=>run('Preparing the seven-frame export',async()=>{
 const x=result;if(!x)fail('Run the analysis first.');
 const z=new LocalZip(),header=['field','track_id','rank','image_exported','sharpness_100','tracking_similarity_100','local_region','selection_reason','method','day','input_file','acquisition_time','interval_h','calibration_um_per_px','center_x_px','center_y_px','crop_left_px','crop_top_px','crop_side_px','crop_side_um','scale_bar_nominal_um','scale_bar_px','scale_bar_actual_um','frame_sharpness_100','diameter_um','change_um','change_pct','relative_to_D1_pct','net_change_pct','change_per_24h_pct','warnings','max_width_300ppi_mm','max_width_600ppi_mm','inference_scale','input_sha256','position_grade','position_assessment','supported_pairs','registration_source','contour_grade','initial_warning','readable_frames','strictly_increasing','track_flags','frame_flags','adjacent_ring_ncc','neighborhood_coverage','supporting_quadrants','prediction_error_analysis_px','image_review','review_note','duplicate_id','export_restriction'];
 const table=[header],selected=[header],contours=[];
 for(const [j,r]of x.rows.entries()){
  const chosen=allowImage(r,x.n),folder=pad(r.rank||0)+'_'+r.id,lines=[header];
  for(const [i,q]of r.days.entries()){
   const a=x.src[i],m=q.m,prev=r.days[i-1];
   // Keep three empty review fields so the remaining columns stay in their 3.8 order.
   const row=[x.name,r.id,r.rank,chosen?'Yes':'No',r.score*100,r.tr.similarity*100,r.tr.zone,r.geometry==='Q3'?'Review only':r.rank?'Selected':r.identity==='III'?r.identityReason:r.why.join(', ')||'Outside the current filter',x.method==='outer'?'Outer-edge fit diameter':'StarDist equivalent diameter',day(i),a.f.name,a.time,q.hours,q.um,q.x,q.y,q.left,q.top,q.px,q.px*q.um,q.bar,q.barpx,q.barpx*q.um,q.focus!=null?q.focus*100:null,q.d,q.rate!=null?q.d-prev.d:null,q.rate,q.relative,q.relative==null?null:q.relative-100,q.r24,[m?.warning,q.jump].filter(Boolean).join(', '),q.px*25.4/300,q.px*25.4/600,q.mag,a.digest,r.identity,r.identityReason,r.ok,r.route,r.geometry,r.old,r.present,r.present===7?(r.rise?'Yes':'No'):'',r.why.join(', '),q.frameFlags?.join(', '),r.pair[i-1]?.peak,r.pair[i-1]?.coverage,r.pair[i-1]?.support,r.pair[i-1]?.delta,'','','',(r.geometry==='Q3'?'Q3 review only':r.identity==='III'?'Insufficient tracking support':'Verify that the target is an isolated organoid')];
   table.push(row);
   if(m)contours.push({track:r.id,day:i+1,selected:chosen,measurement:m});
   if(!chosen)continue;
   progress('Packaging crops, scale bars and review images',r.id+' · '+day(i),(j+i/7)/x.rows.length);
   selected.push(row);lines.push(row);
   const c=crop(a,q),fn='/'+day(i)+'.png';
   await z.add(folder+'/crops'+fn,await png(c));
   await z.add(folder+'/scale_bars'+fn,await png(bars(c,q)));
   ring(c,r,i);await z.add(folder+'/outlines'+fn,await png(c));
   await z.add(folder+'/field_previews'+fn,await png(fullLabel(x,r,i)));
  }
  if(chosen){await z.add(folder+'/diameters.csv',csv(lines));await z.add(folder+'/diameters.svg',plot(r))}
 }
 await z.add('selected.csv',csv(selected));await z.add('all_tracks.csv',csv(table));await z.add('contours.json',JSON.stringify(contours));  await z.add('registration.json',JSON.stringify({standard:x.edges,auxiliary:x.altEdges,series:x.rows.map(r=>({id:r.id,identity:r.identity,reason:r.identityReason,profile:r.route,geometry:r.geometry,prior:r.old,support:r.ok,pairs:r.pair,quality:r.quality,alerts:r.caution}))}));
 await z.add('parameters.json',JSON.stringify({version:'LUAD Organoid 3.8.1',display:x.mode,auxMain:x.auxMain.map(i=>i+1),auxZones:x.auxZones,gains:x.gains,located:x.rows.filter(r=>r.identity!=='III').length,field:x.name,method:x.method,analysisPixels:[x.W,x.H],side_um:x.side,mainDays:x.main.map(i=>i+1),zones:x.zones,tracks:x.rows.length,pass:x.passed.length,exported:x.passed.filter(r=>allowImage(r,x.n)).length,excluded:[],inputs:x.src.map(a=>({filename:a.f.name,sha256:a.digest,umPerPixel:+a.um,source:'Manual',time:a.time,width:a.w,height:a.h}))},null,2));
 await z.add('README.txt','Lung Adenocarcinoma Organoid Size and Growth Recognition\r\nLUAD Organoid 3.8.1 | Seven-frame analysis\r\n\r\nMeasurement\r\nEach frame has its own calibration. Registration, detection and focus checks use copies at a common sampling interval. Measurements refer to pixels in each input frame.\r\nThe outer-edge fit reports the diameter of a fitted circle. StarDist reports the equivalent diameter from mask area. StarDist inference uses 0.25× at pixel sizes up to 0.6 µm/px, 0.5× above 0.6 through 1.3 µm/px, and 1× above 1.3 µm/px.\r\n\r\nSelection and review\r\nPosition grades I and II indicate a trackable location. Verify target identity, focus and boundaries in the original images. Grade III tracks have no measurements. Local correlation supplies neighborhood evidence only. Overlapping tracks are deduplicated within a field. Check for duplicates across fields separately.\r\nTracking is independent of size trends. The default filter keeps Q1 and Q2 tracks with seven readable measurements. Strictly increasing mode also requires an increase in every interval. Q3 values are for review only and do not generate individual images or curves. See the last column of all_tracks.csv for restrictions. Missing measurements are blank. Selection is for presentation and can bias comparisons between groups.\r\n\r\nFiles and units\r\nThe crops folder contains unmarked PNGs at the original sampling. Scale bars appear on a white strip below each image. Their lengths are rounded to whole pixels. The CSV files report the resulting physical lengths. Field previews are thumbnails. Contour and mask coordinates refer to each input field.\r\n\r\nTiming\r\nFrames need not be 24 hours apart. The percentage change from the previous frame is 100 × (diameter ratio − 1). The equivalent 24 h change is 100 × (ratio^(24 / elapsed hours) − 1). It is blank when acquisition times are unavailable.\r\n');
 download(z.finish(),x.name+'_'+x.method+'_seven_frames.zip');
});
})();
