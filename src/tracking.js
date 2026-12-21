/* All coordinates inside the matcher are in units of the analysis raster.
   The original image is used only to read pixels and extract integer ROIs. */
// CENTER_BEGIN
// Opposite rim intersections of a circle project its offset onto each ray.
// Robust reweighting limits the influence of touching spheres and broken arcs.
// Independent bright-field check on one native frame. A fitted circle is not a mask.
function fitRim(f,p) {
 const {raw,w0:W,h0:H,s}=f||{};
 if(!raw||!p||![s,p.x,p.y,p.r].every(Number.isFinite)||!Number.isInteger(W)||!Number.isInteger(H)||!(s>0)||raw.length!==W*H)return null;
 const x0=(p.x+.5)*s-.5,y0=(p.y+.5)*s-.5,R=p.r*s;
 if(![x0,y0,R].every(Number.isFinite)||R<8||R>230)return null;
 const X=Math.round(x0),Y=Math.round(y0),n=Math.ceil(1.82*R)+14;
 if(Math.min(X,Y,W-1-X,H-1-Y)<n)return null;
 // Separable Gaussian suppresses intracellular texture before positive radial differentiation.
 const sigma=Math.min(2,R/7),q=Math.ceil(3*sigma),side=2*n+1;
 const kernel=Array.from({length:2*q+1},(_,i)=>Math.exp(-.5*((i-q)/sigma)**2));
 const mass=kernel.reduce((a,b)=>a+b,0);
 for(let k=0;k<kernel.length;k++)kernel[k]/=mass;
 const tmp=new Float32Array(side*side),img=new Float32Array(side*side);
 for(let y=0;y<side;y++)for(let x=q;x<side-q;x++){
  let v=0,i=(Y-n+y)*W+X-n+x;
  for(let k=-q;k<=q;k++)v+=kernel[k+q]*raw[i+k];
  tmp[y*side+x]=v
 }
 for(let y=q;y<side-q;y++)for(let x=q;x<side-q;x++){
  let v=0,i=y*side+x;
  for(let k=-q;k<=q;k++)v+=kernel[k+q]*tmp[i+k*side];
  img[i]=v
 }
 function sample(x,y){
  let i=Math.floor(x),j=Math.floor(y),k=j*side+i,a=x-i,b=y-j;
  return (1-b)*((1-a)*img[k]+a*img[k+1])+b*((1-a)*img[k+side]+a*img[k+side+1])
 }
 const N=192,rays=Array.from({length:N},(_,k)=>({u:Math.cos(2*Math.PI*k/N),v:Math.sin(2*Math.PI*k/N)}));
 let cx=x0-X,cy=y0-Y,r=R;
 const limit=Math.min(.32*R,24);
 for(let pass=0;pass<4;pass++){
  const low=Math.max(.45*R,.5*r),high=Math.min(1.45*R,1.5*r),sigmaR=(pass ? .16 : .28)*r;
  const weights=[];
  for(let d=Math.ceil(low*2)/2;d<=high;d+=.5)weights.push(Math.exp(-.5*((d-r)/sigmaR)**2));
  for(const row of rays){
   const {u,v}=row;
   let best=0;row.d=0;row.strength=0;
   let d=Math.ceil(low*2)/2;
   for(let j=0;j<weights.length;j++,d+=.5){
    const x=n+cx+u*d,y=n+cy+v*d;
    const edge=sample(x+u*.5,y+v*.5)-sample(x-u*.5,y-v*.5);
    const score=edge*weights[j];
    if(score>best){best=score;row.d=d;row.strength=edge}
   }
  }
  // Reweighted circle fit with a soft L1 loss. Broken arcs cannot move the centre far.
  let dx=0,dy=0,b=r;
  for(let step=0;step<14;step++){
   let xx=0,xy=0,yy=0,ax=0,ay=0,sw=0,xd=0,yd=0,sd=0;
   for(const {u,v,d,strength} of rays){
    if(strength<1)continue;
    const w=1/Math.sqrt(1+((d-u*dx-v*dy-b)/1.5)**2);
    xx+=w*u*u;xy+=w*u*v;yy+=w*v*v;ax+=w*u;ay+=w*v;sw+=w;
    xd+=w*u*d;yd+=w*v*d;sd+=w*d
   }
   if(!(sw>1))return null;
   xx-=ax*ax/sw;xy-=ax*ay/sw;yy-=ay*ay/sw;xd-=ax*sd/sw;yd-=ay*sd/sw;
   const det=xx*yy-xy*xy;
   if(!(det>.12*sw*sw))return null;
   const a=(xd*yy-xy*yd)/det,c=(yd*xx-xy*xd)/det,z=(sd-ax*a-ay*c)/sw;
   const change=Math.abs(a-dx)+Math.abs(c-dy)+Math.abs(z-b);
   dx=a;dy=c;b=z;if(change<.001)break
  }
  cx+=dx;cy+=dy;r=b;
  if(!(r>=.67*R&&r<=1.35*R&&Math.hypot(cx+X-x0,cy+Y-y0)<=limit))return null;
  if(pass===3&&Math.hypot(dx,dy)>.05*r)return null
 }
 // Verify the outward contrast and the angular distribution of supporting rays.
 let count=0,sectors=new Uint8Array(8);
 for(let k=0;k<N;k++){
  const {d,strength,u,v}=rays[k];
  if(strength<1.5||Math.abs(d-r)>.18*r)continue;
  let h=Math.min(5,.16*r);
  let delta=sample(n+cx+u*(d+h),n+cy+v*(d+h))-sample(n+cx+u*(d-h),n+cy+v*(d-h));
  if(delta<9)continue;
  count++;sectors[Math.floor(k*8/N)]++
 }
 const support=count/N,x=X+cx+.5,y=Y+cy+.5;
 if(support<.80||Math.min(...sectors)<N/16||Math.min(x,y,W-x,H-y)<=r+2)return null;
 return {x,y,r,support}
}

function rayOffset(rays,r) {
 if(rays.length!==64||!(r>=6))return null;
 const pairs=[];
 for(let j=0;j<32;j++){
  const a=rays[j],b=rays[j+32],strength=Math.min(a.top,b.top);
  const mean=(a.edge+b.edge)*.5;
  if(!(strength>=7&&mean>=.58&&mean<=1.4&&Math.abs(a.edge-b.edge)<.82))continue;
  const theta=Math.PI*j/32;
  pairs.push({x:Math.cos(theta),y:Math.sin(theta),z:(a.edge-b.edge)*r*.5,w:Math.min(1,strength/30)});
 }
 if(pairs.length<13)return null;
 let dx=0,dy=0;
 const tol=Math.max(.9,.055*r);
 for(let pass=0;pass<4;pass++){
  let a=0,b=0,c=0,u=0,v=0;
  for(const {x,y,z,w} of pairs){
   const e=(z-dx*x-dy*y)/tol,k=pass?w/(1+e*e):w;
   a+=k*x*x;b+=k*x*y;c+=k*y*y;u+=k*x*z;v+=k*y*z;
  }
  const det=a*c-b*b;
  if(!(det>.115*(a+c)**2))return null;
  dx=(c*u-b*v)/det;dy=(a*v-b*u)/det;
 }
 const inliers=pairs.filter(({x,y,z})=>Math.abs(z-dx*x-dy*y)<1.65*tol).length;
 if(inliers<12||inliers<pairs.length*.61||Math.hypot(dx,dy)>.32*r)return null;
 return {dx,dy,inliers}
}

// Always start from the immutable tracker point. Only the displayed/exported
// window moves. No interpolation, no re-matching and no change to the ranking.
function centerCrop(g,r,i) {
 const q=r.boxes[i];if(!q||q.bad)return;
 const p=q.p,f=g.frames[i],m=p.measure,px=g.px;
 const x0=(p.x+.5)*f.s,y0=(p.y+.5)*f.s,R=p.r*f.s;
 function oldLabel(left,top){
  const o=f.old;
  return !!o&&left+px>o.x*f.s&&top+px>o.y*f.s&&left<o.x2*f.s&&top<o.y2*f.s
 }
 const manual=p.status==='manual'||m?.method==='Manual outline';
 const movable=!manual&&p.status!=='review'&&p.status!=='skip';
 const edge=movable&&p.optics?.centre;
 function maskCentre(){
  if(!movable||!m||m.invalid||!m.poly||m.poly.length<4||/boundary|offset from|differs substantially|near the threshold/i.test(m.warning||''))return;
  let a=0,sx=0,sy=0,L=0,inside=false;
  for(let j=0;j<m.poly.length;j++){
   const p=m.poly[j],o=m.poly[(j+1)%m.poly.length];
   const x=p[0]-x0,y=p[1]-y0,u=o[0]-x0,v=o[1]-y0,k=x*v-u*y;
   a+=k;sx+=(x+u)*k;sy+=(y+v)*k;L+=Math.hypot(u-x,v-y);
   if((y>0)!==(v>0)&&x-y*(u-x)/(v-y)>0)inside=!inside;
  }
  const A=Math.abs(a)*.5,rr=Math.sqrt(A/Math.PI);
  if(!inside||!(rr>=.58*R&&rr<=1.65*R&&4*Math.PI*A>=.68*L*L))return;
  if(m.pixels&&Math.abs(m.pixels/A-1)>.15)return;
  const dx=sx/(3*a),dy=sy/(3*a),delta=Math.hypot(dx,dy);
  if(delta>.34*Math.min(rr,R))return;
  // A crowded mask must independently agree with the opposing-edge fit.
  const crowded=m.fitCaution??!!m.warning;
  if(crowded&&!edge)return;
  if(edge&&Math.hypot(dx-edge.dx,dy-edge.dy)>Math.max(1.5,(crowded ? .13 : .23)*R)){
   // If an adjacent structure pulls the edge fit away, verify the polygon
   // independently by its opposed radial midpoints and bounding-box centre.
   const pts=m.poly,mid=[];
   if(pts.length<16||pts.length%2||delta>.30*R||4*Math.PI*A<.79*L*L)return;
   for(let i=0;i<pts.length/2;i++){
    const u=pts[i],v=pts[i+pts.length/2];
    mid.push(Math.hypot((u[0]+v[0])*.5-x0-dx,(u[1]+v[1])*.5-y0-dy))
   }
   const c=k=>.5*(Math.min(...pts.map(p=>p[k]))+Math.max(...pts.map(p=>p[k])));
   if(mid.sort((a,b)=>a-b)[Math.floor(mid.length*.65)]>.14*rr||Math.hypot(c(0)-x0-dx,c(1)-y0-dy)>.075*rr)return
  }
  return {dx,dy}
 }
 function apply(offset,method){
  if(!offset)return false;
  const {dx,dy}=offset,x=x0+dx,y=y0+dy;
  const left=Math.round(x-px/2),top=Math.round(y-px/2);
  const outside=left<0||top<0||left+px>f.w0||top+px>f.h0;
  const old=oldLabel(left,top);
  if(dx||dy){
   if(!Number.isFinite(x+y)||outside||old&&!oldLabel(Math.round(x0-px/2),Math.round(y0-px/2))||Math.hypot(dx,dy)>Math.min(.35*R,.12*px))return false;
   if(m&&!m.invalid&&m.poly?.some(([u,v])=>u<=left||v<=top||u>=left+px-1||v>=top+px-1))return false;
   for(const s of f.spots||[]){
    const u=(s.x-p.x)*f.s,v=(s.y-p.y)*f.s,d=Math.hypot(u,v);
    if(d>.72*R&&Math.hypot(u-dx,v-dy)<.70*d)return false;
   }
  }
  if((q.x!==x||q.y!==y)&&typeof nativeTiles!=='undefined')nativeTiles.delete(p);
  Object.assign(q,{x,y,left,top,old,outside,align:{dx,dy,method}});
  return true
 }
 // Preserve the visible crop for hand-drawn or excluded masks.
 if(m?.anchor&&apply(m.anchor,'Confirmed center'))return;
 if(!apply(maskCentre(),'Contour centroid')&&!apply(edge,'Opposing edges'))apply({dx:0,dy:0},manual?'Manual center':'Tracked center')
}

// CENTER_END
const Tracker=(()=>{
'use strict';
const min=Math.min,max=Math.max,abs=Math.abs,round=Math.round,sqrt=Math.sqrt,rad=Math.PI/180,clamp=(v,a,b)=>max(a,min(v,b));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const avg=a=>a.length?a.reduce((s,q)=>s+q,0)/a.length:0;
function integral(g,w,h){
 const a=new Float64Array((w+1)*(h+1)),m=w+1;
 for(let y=0,i=0;y<h;y++){let s=0;for(let x=1;x<=w;x++){s+=g[i++];a[(y+1)*m+x]=s+a[y*m+x]}}
 return (x,y,r)=>{
  const l=max(0,x-r),t=max(0,y-r),u=min(w,x+r+1),v=min(h,y+r+1);
  return (a[v*m+u]+a[t*m+l]-a[t*m+u]-a[v*m+l])/((u-l)*(v-t))
 }
}
function inspect(w0,h0,rgba){
 const s=max(w0,h0)/480,w=round(w0/s),h=round(h0/s);
 if(min(w,h)<72||min(w0,h0)<80)throw Error('Field too narrow or image too small.');
 const g=new Float32Array(w*h),grad=g.slice(),feat=g.slice(),tex=g.slice(),red=new Uint8Array(w*h);
 let xl=w,xr=0,yt=h,yb=0,nred=0;
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
  let val=0,n=0,redPix=0;
  const ys=min(h0-1,round(y*s)),ye=max(ys+1,min(h0,round((y+1)*s))),xs=min(w0-1,round(x*s)),xe=max(xs+1,min(w0,round((x+1)*s)));
  for(let j=ys;j<ye;j++){
   for(let i=xs,p=(j*w0+xs)*4;i<xe;i++,p+=4){
    const a=rgba[p],b=rgba[p+1],c=rgba[p+2];val+=(a+2*b+c)*.25;n++;
    if(a>75&&a-b>65&&a-c>55&&b<100&&c<100)redPix++
   }
  }
  g[k]=val/n;
  if(redPix&&y>h*.65&&x>w*.40){red[k]=1;xl=min(xl,x);xr=max(xr,x);yt=min(yt,y);yb=max(yb,y);nred++}
 }
 const old=nred>14&&xr-xl>16&&yb-yt<37?{x:xl-2,y:yt-2,x2:xr+3,y2:yb+3}:null;
 if(old)for(let y=yt;y<=yb;y++)for(let x=xl;x<=xr;x++)if(red[y*w+x])g[y*w+x]=g[(yt-2)*w+x];
 const box=integral(g,w,h);
 for(let y=1,i=w+1;y<h-1;y++,i+=2)for(let x=1;x<w-1;x++,i++){
  grad[i]=min(.55,(abs(g[i-1]-g[i+1])+abs(g[i-w]-g[i+w]))/(g[i]+48));
 }
 const gb=integral(grad,w,h);
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
  const b0=box(x,y,1),b1=box(x,y,13),b2=box(x,y,28);
  const darkness=(b1*.37+b2*.63-b0)/(b2+22);
  tex[i]=clamp((gb(x,y,2)-.026)*6,0,1);
  let z=1.45*darkness+.47*tex[i]-.05;
  if(old&&x>old.x-3&&x<old.x2+3&&y>old.y-3&&y<old.y2+3)z=0;
  feat[i]=clamp(z,0,.92)*min(1,x/8,y/8,(w-1-x)/8,(h-1-y)/8);
 }
 const raw=new Uint8Array(w0*h0);
 for(let k=0,v=0;k<raw.length;k++,v+=4)raw[k]=(rgba[v]+2*rgba[v+1]+rgba[v+2]+2)>>2;
 const f={w,h,w0,h0,s,g,feat,tex,old,raw};
 f.spots=detect(f,box);f.coarse=coarse(f);return f
}
function detect(f,box) {
 const {g,w,h,feat,tex,old}=f,bank=[],dirs=Array.from({length:20},(_,i)=>[Math.cos(i*Math.PI/10),Math.sin(i*Math.PI/10)]);
 function test(x,y,r,full){
  let inside=0,out=0,pos=0,neg=0,sharp=0,solid=0,background=0;
  for(let j=0;j<20;j++){
   let u=dirs[j][0]*r,v=dirs[j][1]*r;
   const at=k=>round(y+v*k)*w+round(x+u*k);
   const p=at(.72),q=at(.94),a=g[at(.42)],b=g[p],c=g[q],d=g[at(1.26)],e=g[at(1.54)];
   const local=max(e,d)*.67+min(e,d)*.33,core=(.32*a+.35*b+.33*c);
   let diff=(local-core*.52-min(a,b,c)*.48)/(local+32);
   inside+=core;out+=local;pos+=min(.44,max(0,diff));neg+=clamp(-diff,0,.28);sharp+=max(tex[p],tex[q],tex[at(1.12)]);
   if(diff>.046)solid++;
   background+=feat[at(1.54)];
  }
  const score=(pos/20+.035*sharp/20-.6*neg/20)*(.43+.57*solid/20)*min(1.08,.72+.022*r);
  return full?{x,y,r,score,solid:solid/20,sharp:sharp/20,contrast:(out-inside)/(out+550),bg:background/20}:score
 }
 for(let r of [4,5.5,7,9,11,14,17,21,26,32,39]){
  const border=Math.ceil(r*1.57)+1,d=max(1,round(r/4)),a=max(1,round(.61*r)),b=round(1.43*r),p=new Float32Array(w*h);
  for(let y=border;y<h-border;y+=d)for(let x=border;x<w-border;x+=d){
   let i=y*w+x,c=box(x,y,a),bg=box(x,y,b),contrast=(bg-c)/(bg+20);
   p[i]=contrast+.025*tex[i]
  }
  for(let y=border;y<h-border;y+=d)for(let x=border;x<w-border;x+=d){
   let i=y*w+x,v=p[i];
   if(v<.028||p[i-d]>v||p[i+d]>v||p[i-w*d]>v||p[i+w*d]>v||p[i-w*d-d]>v||p[i-w*d+d]>v||p[i+w*d-d]>v||p[i+w*d+d]>v)continue;
   if(old&&x>old.x-r&&x<old.x2+r&&y>old.y-r&&y<old.y2+r)continue;
   let spot=test(x,y,r,true);
   if(spot.score>.047&&spot.solid>.44)bank.push(spot)
  }
 }
 bank.sort((a,b)=>b.score-a.score);
 const chosen=[];
 for(const a of bank){
  if(chosen.length>=100)break;
  if(chosen.some(b=>dist(a,b)<max(.76*(a.r+b.r),1.05*max(a.r,b.r))))continue;
  let best=a;
  for(let d of [max(1,round(a.r/7)),1]){
   let o=best;
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let dr=-1;dr<=1;dr++){
    const x=o.x+d*i,y=o.y+d*j,r=o.r+dr*d;
    if(r<3.5||min(x,y,w-x-1,h-y-1)<r*1.57+1)continue;
    if(test(x,y,r,false)>best.score)best=test(x,y,r,true)
   }
  }
  if(best.solid<.55||best.sharp<.09&&best.contrast<.15||best.score<.055)continue;
  if(chosen.some(b=>dist(best,b)<max(.76*(best.r+b.r),1.04*max(best.r,b.r))))continue;
  chosen.push(best)
 }
 for(let a of chosen){
  let free=80,flank=0,tot=0,edge=0;
  for(let b of chosen)if(b!==a&&b.score>.082)free=min(free,dist(a,b)-b.r-a.r);
  for(let y=max(1,a.y-50);y<min(h,a.y+51);y+=2)for(let x=max(1,a.x-50);x<min(w,a.x+51);x+=2){
   const d=(x-a.x)**2+(y-a.y)**2;
   if(d<(a.r*1.32)**2||d>2500)continue;
   const i=y*w+x;flank+=feat[i];tot++;edge+=tex[i]
  }
  a.clean=clamp(.48*clamp((free+2)/max(12,a.r),0,1)+.52*clamp(1-2.2*(flank+.25*edge)/(tot||1)-.8*a.bg,0,1),0,1);
 }
 return chosen
}
// Coarse rigid registration by zero-padded cross-correlation; 2D 128 x 128 FFT.
const N=128,M=N*N,rev=new Uint8Array(N),cos=new Float64Array(N),sin=cos.slice();
for(let i=0;i<N;i++){rev[i]=(rev[i>>1]>>1)|((i&1)<<6);cos[i]=Math.cos(i*2*Math.PI/N);sin[i]=Math.sin(i*2*Math.PI/N)}
function fft(a,b,inv){
 for(let st of [1,N])for(let k=0;k<N;k++){
  let t=k*N/st;
  for(let i=0;i<N;i++)if(i<rev[i]){
   let p=i*st+t,q=rev[i]*st+t,v=a[p],u=b[p];a[p]=a[q];b[p]=b[q];a[q]=v;b[q]=u
  }
  for(let len=2;len<=N;len*=2){
   let off=st*len/2;
   for(let j=0;j<len/2;j++){
    let u=cos[j*N/len],v=(inv?1:-1)*sin[j*N/len];
    for(let p=t+j*st;p<t+st*N;p+=len*st){
     let q=p+off,rr=u*a[q]-v*b[q],ii=v*a[q]+u*b[q];
     a[q]=a[p]-rr;b[q]=b[p]-ii;a[p]+=rr;b[p]+=ii
    }
   }
  }
 }
}
function coarse(f){
 let a=new Float32Array(M),energy=0,points=[];
 const {w,h,feat}=f;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const v=feat[y*w+x];a[(64+Math.floor((y-h/2)/6))*N+64+Math.floor((x-w/2)/6)]+=v/36;
  if(v>.035&&!(x%3||y%3)){points.push(x-w/2,y-h/2,v);energy+=v*v}
 }
 let re=Float64Array.from(a),im=new Float64Array(M),norm=0;
 for(let v of a)norm+=v*v;
 fft(re,im,false);
 return {a,re,im,norm,points:new Float32Array(points),energy}
}
function project(f,b,tr,p){
 const c=Math.cos(tr.a),s=Math.sin(tr.a),x=p.x-f.w/2,y=p.y-f.h/2;
 return {x:x*c-y*s+tr.x+b.w/2,y:x*s+y*c+tr.y+b.h/2}
}
function invert(t){
 let c=Math.cos(t.a),s=Math.sin(t.a);
 return {...t,a:-t.a,x:-t.x*c-t.y*s,y:t.x*s-t.y*c}
}
function compose(t,v){
 let c=Math.cos(v.a),s=Math.sin(v.a);
 return {a:t.a+v.a,x:t.x*c-t.y*s+v.x,y:t.x*s+t.y*c+v.y,score:min(t.score,v.score),ok:t.ok&&v.ok}
}
function register(f,b){
 const A=f.coarse,B=b.coarse,den=M*sqrt(A.norm*B.norm),E=sqrt(A.energy*B.energy);
 if(!den||!E)return {x:0,y:0,a:0,score:0,ok:false,count:0};
 const fre=new Float64Array(M),fim=fre.slice(),cands=[];
 for(let ang of [0,-4,4,-8,8,-12,12,-16,16,-20,20]){
  let c=Math.cos(rad*ang),s=Math.sin(rad*ang);
  if(ang===0){fre.set(A.re);fim.set(A.im)}
  else{
   fre.fill(0);fim.fill(0);
   for(let y=-51;y<=50;y++)for(let x=-51;x<=50;x++){
    let X=(x+.5)*c+(y+.5)*s+63.5,Y=(y+.5)*c-(x+.5)*s+63.5,i=X|0,j=Y|0,p=i+j*N,rx=X-i,ry=Y-j;
    fre[x+64+(y+64)*N]=((1-rx)*A.a[p]+rx*A.a[p+1])*(1-ry)+((1-rx)*A.a[p+N]+rx*A.a[p+N+1])*ry;
   }
   fft(fre,fim,false)
  }
  for(let i=0;i<M;i++){
   let r=fre[i],u=fim[i];fre[i]=r*B.re[i]+u*B.im[i];fim[i]=r*B.im[i]-u*B.re[i]
  }
  fft(fre,fim,true);
  let top=0,x0=0,y0=0;
  for(let y=-round(f.h*.08);y<=round(f.h*.08);y++)for(let x=-round(f.w*.08);x<=round(f.w*.08);x++){
   const v=fre[(y&127)*N+(x&127)]/den*(1-.000053*(x*x+y*y));
   if(v>top){top=v;x0=x*6;y0=y*6}
  }
  cands.push({x:x0,y:y0,a:ang*rad,peak:top})
 }
 const pts=A.points,{w,h,feat}=b;
 function val(dx,dy,a){
  let s=Math.sin(a),c=Math.cos(a),sum=0;
  dx+=w/2+.5;dy+=h/2+.5;
  for(let i=0;i<pts.length;i+=3){
   const x=(dx+c*pts[i]-s*pts[i+1])|0,y=(dy+s*pts[i]+c*pts[i+1])|0;
   if(x>=0&&x<w&&y>=0&&y<h)sum+=pts[i+2]*feat[y*w+x]
  }
  return sum/E
 }
 cands.sort((a,b)=>b.peak-a.peak);
 let best={score:-1};
 for(let t of cands.slice(0,2)){
  let curr={...t,score:val(t.x,t.y,t.a)};
  for(let d of [3,1.5,.65]){
   let o=curr;
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
    let x=o.x+i*d,y=o.y+j*d,a=o.a+k*d*.63*rad,z=val(x,y,a);
    if(z>curr.score)curr={x,y,a,score:z}
   }
  }
  if(curr.score>best.score)best=curr
 }
 let count=0,quality=0;
 const used=new Set();
 for(let a of f.spots.filter(q=>q.score>.082).slice(0,40)){
  let p=project(f,b,best,a),closest=1,spot;
  for(let q of b.spots){
   if(used.has(q))continue;
   let dd=dist(p,q)/(5+.46*a.r)+.48*abs(Math.log(q.r/a.r));
   if(dd<closest){spot=q;closest=dd}
  }
  if(spot){count++;quality+=1-.7*closest;used.add(spot)}
 }
 best.count=count;best.quality=quality;
 best.ok=best.score>.42&&quality>=8&&count>=12||best.score>.52&&quality>=2.2||best.score>.66&&quality>=1.2||best.score>.78&&count>=1;
 return best
}
const identity=()=>({a:0,x:0,y:0,score:1,ok:true});
function connect(frames,progress){
 const n=frames.length,edges=frames.map(()=>[]),parent=frames.map((_,i)=>i),links=[];
 function root(i){while(parent[i]!==i)i=parent[i];return i}
 function pair(i,j){
  const t=register(frames[i],frames[j]);
  if(t.ok){
   edges[i].push({j,t});edges[j].push({j:i,t:invert(t)});
   parent[root(j)]=root(i)
  }
  links.push({i,j,score:t.score,count:t.count,ok:t.ok})
 }
 for(let i=1;i<n;i++){pair(i-1,i);if(progress)progress(i,n)}
 for(let gap=2;gap<=min(3,n-1);gap++)for(let i=gap;i<n;i++)if(root(i-gap)!==root(i))pair(i-gap,i);
 const groups={};
 for(let i=0;i<n;i++)(groups[root(i)]||(groups[root(i)]=[])).push(i);
 const main=Object.values(groups).sort((a,b)=>b.length-a.length)[0];
 return {edges,main,links,anchor:main[0]}
}
function paths(graph,seed){
 let queue=[seed],order=[],seen=new Set(queue),trans={};trans[seed]=identity();
 for(let p=0;p<queue.length;p++){
  const i=queue[p];
  for(const {j,t} of graph.edges[i])if(!seen.has(j)){
   seen.add(j);queue.push(j);order.push({i,j,t});trans[j]=compose(trans[i],t)
  }
 }
 return {order,trans}
}
// Follow the same local structure in a narrow window around the rigid prediction.
function local(f,b,t,z,reference,base){
 const expected=project(f,b,t,z),r=z.r,
 limit=clamp(3.4+r*.38,4,14),reach=clamp(1.72*r,10,56),step=max(1,round(reach/10));
 const c=Math.cos(t.a),s=Math.sin(t.a),{w,h}=b;
 const samples=[],x0=round(expected.x),y0=round(expected.y);
 const dd=Math.hypot(expected.x-reference.x,expected.y-reference.y);
 if(min(x0,y0,w-x0,h-y0)<max(2,r*.4)||dd>max(35,2.2*r))return null;
 let cov=0,srcEnergy=0;
 for(let y=-reach|0;y<=reach;y+=step)for(let x=-reach|0;x<=reach;x+=step){
  const d=x*x+y*y;
  if(d>reach*reach)continue;
  const xf=round(z.x+x),yf=round(z.y+y),u=round(c*x-s*y),v=round(s*x+c*y);
  if(xf<0||xf>=f.w||yf<0||yf>=f.h||min(x0+u,w-1-x0-u,y0+v,h-1-y0-v)<Math.ceil(limit))continue;
  const p=yf*f.w+xf,signal=f.feat[p],gray=f.g[p];
  samples.push(v*w+u,signal,gray);
  if(d<r*r*1.35){cov++;srcEnergy+=signal}
 }
 const sz=samples.length/3;
 if(sz<42||!cov||srcEnergy<.025*cov)return null;
 const data=new Float32Array(samples);
 function quality(x,y){
  let m1=0,m2=0,s1=0,s2=0,ab=0,k=x+y*w,ag=0,bg=0,aa=0,bb=0,gg=0;
  for(let i=0;i<data.length;i+=3){
   const j=k+data[i],a=data[i+1],d=b.feat[j],u=data[i+2],v=b.g[j];
   m1+=a;m2+=d;s1+=a*a;s2+=d*d;ab+=a*d;
   ag+=u;bg+=v;aa+=u*u;bb+=v*v;gg+=u*v
  }
  const q1=(ab-m1*m2/sz)/sqrt(max(.00001,(s1-m1*m1/sz)*(s2-m2*m2/sz)));
  const q2=(gg-ag*bg/sz)/sqrt(max(.0001,(aa-ag*ag/sz)*(bb-bg*bg/sz)));
  return .62*q1+.38*q2
 }
 let top=-1,x=x0,y=y0,sim=0;
 function attempt(u,v){
  const shift=(u-expected.x)**2+(v-expected.y)**2;
  if(shift>limit*limit)return;
  const a=quality(u,v),q=a-.139*shift/(limit*limit)-.00024*((u-reference.x)**2+(v-reference.y)**2);
  if(q>top){top=q;x=u;y=v;sim=a}
 }
 for(let v=-Math.floor(limit);v<=limit;v+=2)for(let u=-Math.floor(limit);u<=limit;u+=2)attempt(x0+u,y0+v);
 let ox=x,oy=y;
 for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)attempt(ox+u,oy+v);
 let best=1,near=null;
 for(const spot of b.spots){
  const dd=dist(spot,{x,y})/(.50*r+1.5)+.48*abs(Math.log(spot.r/r));
  if(dd<best){best=dd;near=spot}
 }
 let newR=r;
 if(near){
  let wt=.78*(1-.69*best);
  x+=wt*(near.x-x);y+=wt*(near.y-y);
  newR=clamp(r*.55+near.r*.45,.67*base.r,2.15*base.r)
 }
 const shift=dist({x,y},expected),diff=dist({x,y},reference);
 let inside=0,count=0;
 for(let v=-round(r);v<=round(r);v+=step)for(let u=-round(r);u<=round(r);u+=step){
  const i=round(x+u),j=round(y+v);
  if(i>=0&&j>=0&&i<w&&j<h&&u*u+v*v<r*r){
   count++;inside+=b.feat[j*w+i];
  }
 }
 const weak=!count||inside/count<.05||inside/count<.18*srcEnergy/cov;
 if(weak&&sim<.3||sim<.13||diff>max(26,1.7*r))return null;
 const uncertain=weak||sim<.36||sim<.51&&!near||shift>limit*.9||diff>max(13,r*1.1)||(!near&&sim<.6&&r<6);
 return {x,y,r:newR,sim:clamp(sim,0,1),clean:near?near.clean:z.clean,near:!!near,status:uncertain?'review':'ok'}
}
function trace(frames,graph,seed,spot,route=paths(graph,seed)){
 const points=frames.map(()=>null);points[seed]={...spot,status:'seed',sim:1,near:true};
 for(let {i,j,t} of route.order){
  const predicted=project(frames[seed],frames[j],route.trans[j],spot);
  let z=points[i];
  if(!z||z.status==='review'){
   let alt=local(frames[seed],frames[j],route.trans[j],spot,predicted,spot);
   if(alt&&alt.status==='ok'){points[j]=alt;continue}
   if(!z){points[j]=alt;continue}
  }
  let p=local(frames[i],frames[j],t,z,predicted,spot);
  if(!p&&i!==seed){
   p=local(frames[seed],frames[j],route.trans[j],spot,predicted,spot);
   if(p&&p.sim<.56)p.status='review'
  }
  points[j]=p
 }
 return {seed,points}
}
function corroborate(frames,graph,tr){
 const a=tr.points;
 for(let j=1;j<a.length;j++){
  const t=graph.edges[j].find(e=>e.j===j-1),p=a[j-1],q=a[j];
  if(!t||!p||!q)continue;
  const f=frames[j],b=frames[j-1],exp=project(f,b,t.t,q);
  const check=local(f,b,t.t,q,exp,q);
  const delta=check?dist(check,p):Infinity;
  q.fb=Number.isFinite(delta)?round(delta*b.s*10)/10:null;
  if(!check||delta>clamp(.4*p.r,3.0,8.0)||check.sim<.32||
    (dist(exp,p)>max(.68*p.r,6.3)&&(!p.near||!q.near))||
    (check.sim<.46&&q.sim<.5)){
    const u=j===tr.seed?p:q;
    u.status='review';u.reason='Reverse match shifted'
  }
 }
}
// Native-resolution focus evidence. No segmentation, calibrated size or time-series
// growth is used here. Optical edges, angular continuity and texture are separate.
const unit=v=>clamp(v,0,1);
const quant=(values,p=.5)=>{
 if(!values.length)return 0;
 let a=values.slice().sort((a,b)=>a-b),i=p*(a.length-1),j=Math.floor(i);
 return a[j]+(i-j)*(a[min(j+1,a.length-1)]-a[j])
};
const DIRS=Array.from({length:64},(_,i)=>[Math.cos(i*Math.PI/32),Math.sin(i*Math.PI/32)]);
function nativeFocus(f,p){
 const raw=f.raw||f.g,W=f.raw?f.w0:f.w,H=f.raw?f.h0:f.h,s=f.raw?f.s:1;
 const cx=(p.x+.5)*s-.5,cy=(p.y+.5)*s-.5,r=clamp(p.r*s,4,230);
 const pix=(x,y)=>raw[clamp(round(y),0,H-1)*W+clamp(round(x),0,W-1)];
 let outer=[],core=[],noise=[],finer=[],coarse=[],rays=[];
 const step=max(1,Math.floor(r/26));
 for(let j=-Math.ceil(r*1.75);j<=r*1.75;j+=step)for(let i=-Math.ceil(r*1.75);i<=r*1.75;i+=step){
  const d=(i*i+j*j)/(r*r),x=cx+i,y=cy+j;
  if(d>3||d>.49&&d<1.98)continue;
  const a=pix(x,y);
  const hf=abs(4*a-pix(x-1,y)-pix(x+1,y)-pix(x,y-1)-pix(x,y+1))*.25;
  const fine=Math.hypot(pix(x-1,y)-pix(x+1,y),pix(x,y-1)-pix(x,y+1));
  if(d>1){outer.push(a);noise.push(hf)}
  else {core.push(a);finer.push(fine);coarse.push(Math.hypot(pix(x-3,y)-pix(x+3,y),pix(x,y-3)-pix(x,y+3)))}
 }
 const bg=quant(outer,.74),mid=quant(core);
 const n0=quant(noise,.4);
 const noiseBase=max(0,n0-.55);
 const fine=quant(finer,.58),slow=quant(coarse,.58);
 const u=max(1,Math.min(3,round(s*.48))),range=Math.ceil(1.7*r)+5*u;
 for(const [vx,vy] of DIRS){
  const band=new Float32Array(range+1),t=max(1,min(3,r*.045));
  for(let i=0;i<=range;i++){
   const x=cx+vx*i,y=cy+vy*i;
   band[i]=(.40*pix(x,y)+.30*pix(x-t*vy,y+t*vx)+.30*pix(x+t*vy,y-t*vx))
  }
  let top=-1e5,edge=0,near=0,wide=0,low=0,high=0;
  for(let i=max(3*u,round(.40*r));i<=1.53*r;i++){
   const in1=band[i-u],out1=band[i+u],in3=band[i-3*u],out3=band[i+3*u];
   const a=out1-in1,b=(out3+band[i+2*u]-in3-band[i-2*u])*.5;
   const boost=unit((max(out3,out1)-bg+70)/66);
   const quality=(.57*a+.43*b)*(.50+.50*boost)*Math.exp(-2.75*(i/r-.92)**2);
   if(quality>top){top=quality;edge=i/r;near=a;wide=b;low=min(in1,in3,band[i-2*u]);high=max(out1,out3,band[i+2*u])}
  }
  rays.push({edge,near,wide,low,high,top})
 }
 const edge=quant(rays.map(t=>t.edge)),deviation=quant(rays.map(t=>abs(t.edge-edge)),.65);
 const jump=quant(rays.map((t,i)=>abs(t.edge-rays[(i+1)%64].edge)),.70);
 const steep=quant(rays.map(t=>t.near)),delta=quant(rays.map(t=>t.wide));
 const scale=max(60,bg);
 const ring=avg(rays.map(t=>unit((mid-t.low+3)/(.20*scale))*unit((t.high-t.low-7)/(.28*scale))));
 const support=avg(rays.map(t=>unit((t.top-5)/(.18*scale))*unit((t.high-bg+.34*scale)/(.26*scale))));
 const shape=unit(1-2.45*deviation-1.32*jump);
 const detail=unit((fine-1.38*noiseBase-2.0)/(scale*.165));
 const resolution=unit((fine/(slow+1)-.315)*1.94);
 const contrast=unit((steep-1.6*noiseBase-4)/(scale*.31));
 const slope=unit((steep/(max(delta,0)+6)-.31)*1.55);
 // A sharp object should have an interpretable outline, including in the
 // least distinct directions. Detect continuation into a connected neighbour.
 const radial=[];
 for(let i=0;i<64;i++){
  let samples=[];
  for(let j=-2;j<=2;j++){
   const [u,v]=DIRS[(i+j+64)%64];
   samples.push([.5,.67,.8,.9,1,1.12,1.24,1.36,1.5,1.65].map(k=>pix(cx+u*r*edge*k,cy+v*r*edge*k)))
  }
  const val=Array.from({length:10},(_,idx)=>avg(samples.map(v=>v[idx])));
  const low=min(...val.slice(0,5)),high=avg(val.slice(6,9));
  radial.push({val,clarity:unit((high-low-scale*.045)/(.30*scale)),outline:unit((high-bg+.33*scale)/(.25*scale)),outside:high,low})
 }
 const rim=avg(radial.map(v=>v.clarity*v.outline));
 const sep=quant(radial.map(v=>v.outside),.12);
 const isolation=unit((sep-bg+.4*scale)/(.35*scale));
 // Coherence across the whole arc, rather than the single strongest pixel.
 let angular=[],arc=[];
 for(let i=0;i<64;i++){
  let slice=Array.from({length:9},(_,j)=>radial[(i+60+j)%64]);
  const row=radial[i].val.map((_,k)=>avg(slice.map(o=>o.val[k])));
  const lo=min(...row.slice(0,5)),hi=avg(row.slice(6,9));
  angular.push(unit((hi-lo-4)/(.41*scale)));
  arc.push(max(...[2,3,4,5,6].map(k=>row[k+1]-row[k-1]))/scale)
 }
 const blur=quant(arc,.35),coherence=quant(angular,.24);
 const limbs=radial.map(a=>{
  let row=a.val;
  const dark=unit((bg-avg(row.slice(6,10))-.08*scale)/max(22,.65*(bg-mid)));
  return dark
 });
 const extension=max(...limbs.map((_,i)=>avg(Array.from({length:8},(_,j)=>limbs[(i+j)%64]))));
 const weaker=unit((blur-.075)/.365);
 const compact=unit(.36*shape+.44*rim+.20*isolation);
 const optical=.31*contrast+.18*slope+.20*detail+.15*resolution+.16*ring;
 const contour=unit(.43*shape+.26*rim+.17*isolation+.14*support);
 // Centre gradient energy, measured at two separations, falls under defocus.
 const e1=avg(finer.map(x=>Math.min(x,scale*.46)**2)),e3=avg(coarse.map(x=>Math.min(x,scale*.64)**2));
 const fineShare=unit((Math.sqrt(e1/(e3+12))-.31)*1.74);
 const amplitudeScore=unit(Math.sqrt(e1)/(.195*scale));
 const resolved=.70*fineShare+.30*amplitudeScore;
 const clarity=unit((.56*optical+.17*contour+.17*weaker+.10*coherence)*(.48+.52*unit((contour-.29)/.52))*(.77+.23*shape)*(.44+.56*resolved)*1.19);
 return {clarity,extension,coherence,rim,isolation,compact,ring,shape,centre:rayOffset(rays,r)};
}
function focusSeries(t,frames){
 const a=t.points.map((p,i)=>p&&p.status!=='skip'&&(p.optics||(p.optics=nativeFocus(frames[i],p)))).filter(Boolean);
 const v=t.points.filter(p=>p&&p.status!=='skip'&&p.status!=='review').map(p=>p.optics.clarity).filter(Number.isFinite);
 const median=quant(v),floor=quant(v,0);
 const M=k=>avg(a.map(o=>o[k]));
 const robust=.40*quant(v,.2)+.25*median+.20*floor+.15*avg(v);
 t.sharpness=robust;t.worst=floor;t.optics={};
 for(let k of Object.keys(a[0]||{}))if(k!=='centre')t.optics[k]=M(k)
}

// Optical registration first. Compare overlapping regions in a common coordinate
// system. Direct Day-1 support prevents a long chain of adjacent matches drifting.
function stableAreas(frames,graph){
 if(graph.main.length!==frames.length||!graph.main.includes(0))return [];
 const {trans}=paths(graph,0),f=frames[0],len=clamp(round(min(f.w,f.h)*.41),27,145),half=len/2;
 const grid=(span)=>{
  const n=max(1,Math.ceil((span-len)/(.48*len)));
  return Array.from({length:n+1},(_,i)=>half+i*(span-len)/n)
 };
 function compare(a,b){
  let u=0,v=0,uv=0,uu=0,vv=0,m=0;
  for(let j=0;j<a.length;j++){
   const x=a[j],y=b[j]; if(x<0||y<0)continue;
   u+=x;v+=y;uu+=x*x;vv+=y*y;uv+=x*y;m++
  }
  if(m<a.length*.68||uu-u*u/m<.00022*m||vv-v*v/m<.00022*m)return -1;
  return (uv-u*v/m)/sqrt((uu-u*u/m)*(vv-v*v/m))
 }
 let zones=[];
 for(const cy of grid(f.h))for(const cx of grid(f.w)){
  const points=[],samples=[];
  for(let j=0;j<frames.length;j++){
   const b=frames[j],t=trans[j],p=project(f,b,t,{x:cx,y:cy});
   if(min(p.x,p.y,b.w-p.x,b.h-p.y)<half*.45)break;
   const c=Math.cos(t.a),s=Math.sin(t.a),a=[];
   for(let y=-18;y<=18;y++)for(let x=-18;x<=18;x++){
    const xx=round(p.x+(x*c-y*s)*len/37),yy=round(p.y+(x*s+y*c)*len/37);
    if(xx<=0||xx>=b.w-1||yy<=0||yy>=b.h-1||(b.old&&xx>=b.old.x&&xx<=b.old.x2&&yy>=b.old.y&&yy<=b.old.y2)){a.push(-1);continue}
    const k=xx+yy*b.w;
    a.push(.42*b.feat[k]+.145*(b.feat[k-1]+b.feat[k+1]+b.feat[k-b.w]+b.feat[k+b.w]))
   }
   samples.push(a);points.push({x:(p.x+.5)*b.s,y:(p.y+.5)*b.s,angle:t.a})
  }
  if(samples.length!==frames.length)continue;
  const sequential=samples.slice(1).map((a,j)=>compare(samples[j],a)),anchor=samples.slice(1).map(a=>compare(samples[0],a));
  const consistency=unit(.40*avg(sequential)+.25*min(...sequential)+.35*avg(anchor));
  if(min(...sequential)<.18||avg(anchor)<.23||consistency<.44)continue;
  zones.push({id:'L'+String(zones.length+1).padStart(2,'0'),consistency,side:round(len*f.s),points,sequential,anchor});
 }
 return zones
}
function assignZone(frames,zones,points){
 let top=-Infinity,best=null;
 for(let z of zones){
  let worst=0,mean=0,m=0;
  for(let j=0;j<points.length;j++){
   const p=points[j],b=frames[j],c=z.points[j];if(!p||p.status==='skip')continue;
   const dx=(p.x+.5)*b.s-c.x,dy=(p.y+.5)*b.s-c.y;
   const d=max(abs(dx),abs(dy));
   const margin=(d+p.r*b.s*.87)/(z.side/2);
   worst=max(worst,margin);m++;mean+=d/z.side
  }
  if(!m||worst>1.02)continue;
  const a=z.consistency-.52*mean/m-.27*worst;
  if(a>top){top=a;best=z}
 }
 return best
}
// Extra core-only test uses the tracked locations, with no further shift
// optimisation. It cannot use a neighbouring object to move the centre.
function coreMatch(frames,t){
 const banks=t.points.map((p,j)=>{
  if(!p||p.status==='skip'||p.status==='review')return null;
  const f=frames[j],a=[];
  for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++){
   if(x*x+y*y>81)continue;
   let xx=clamp(round(p.x+x*p.r/7.4),0,f.w-1),yy=clamp(round(p.y+y*p.r/7.4),0,f.h-1);
   const k=yy*f.w+xx;a.push(.76*f.feat[k]+.24*(1-f.g[k]/255))
  }
  const mn=avg(a),d=sqrt(a.reduce((s,v)=>s+(v-mn)**2,0));
  return a.map(v=>(v-mn)/max(d,.001))
 });
 const corr=(a,b)=>a.reduce((s,x,k)=>s+x*b[k],0),seq=[],anchor=[];
 for(let j=1;j<banks.length;j++){
  if(!banks[j])continue;
  if(banks[j-1])seq.push(corr(banks[j-1],banks[j]));
  if(banks[0])anchor.push(corr(banks[0],banks[j]))
 }
 // A missing D1 gives no anchor evidence. Never count it as zero correlation.
 t.coreSeq=seq;t.coreAvg=seq.length?avg(seq):null;t.coreDirect=anchor.length?avg(anchor):null;
 const linked=!t.changedCentre&&t.points.some((p,i)=>p&&p.status!=='skip'&&i!==t.seed&&Number.isFinite(p.sim));
 if(seq.length&&anchor.length&&(t.changedCentre||linked)){
  t.similarity=t.changedCentre?unit(.72*t.coreAvg+.28*t.coreDirect):unit(.56*t.match+.30*t.coreAvg+.14*t.coreDirect)
 }else{
  const a=linked ? .56:0,b=seq.length?(t.changedCentre ? .72:.30):0,c=anchor.length?(t.changedCentre ? .28:.14):0;
  t.similarity=a+b+c>0?unit((a*t.match+b*(t.coreAvg??0)+c*(t.coreDirect??0))/(a+b+c)):0
 }
}

function qualify(frames,tr,zones){
 const zone=assignZone(frames,zones,tr.points);
 tr.zone=zone?zone.id:'';tr.consistency=zone?zone.consistency:0;
 describeLinks(tr);
 coreMatch(frames,tr);
 focusSeries(tr,frames);
 tr.reason='';
 const x=tr.optics,pts=tr.points.filter(p=>p&&p.status!=='skip');
 const edgeCases=pts.filter(p=>p.optics.shape<.40).length;
 const contexts=pts.map(p=>p.optics.extension), variation=quant(contexts,.85)-quant(contexts,.15);
 const merged=(x.ring<.18&&x.shape<.73&&variation>.42)||(x.isolation<.45&&x.shape<.60&&x.extension>.55);
 const rough=pts.filter(p=>p.optics.shape<.50&&p.optics.coherence<.75).length;
 if(tr.count!==7)tr.reason='Incomplete seven-frame match';
 else if(!zone)tr.reason='Local region did not match all seven frames';
 else if(tr.similarity<.56||tr.coreAvg<.26||min(...tr.coreSeq)<-.08||tr.coreDirect<.08)tr.reason='Low similarity at the target center';
 else if(merged)tr.reason='Touching objects or changing boundary';
 else if(x.shape<.49||edgeCases>=3||rough>=4||x.compact<.53||x.rim<.58||x.isolation<.27)tr.reason='Broken outline or touching objects';
 else if(tr.sharpness<.30||tr.worst<.17)tr.reason='Repeated defocus or severe blur in one frame';
 else if(tr.recheck)tr.reason='Inconsistent forward and backward tracking';
 else if(tr.extended&&(tr.similarity<.62||x.compact<.65||x.isolation<.60||tr.coreDirect<.35))tr.reason='Insufficient evidence for an isolated object in the extra pass';
}
// Linking compares plausible tracks of the SAME seed neighbourhood only.
// No image-quality or size ranks are assigned here.
function describeLinks(t){
 const visible=t.points.filter(p=>p&&p.status!=='skip');
 t.count=visible.filter(p=>p.status!=='review').length;
 t.clean=avg(visible.map(p=>p.clean??0));
 t.match=avg(visible.filter(p=>p!==t.points[t.seed]&&Number.isFinite(p.sim)).map(p=>p.sim));
 t.found=visible.filter(p=>p.near).length
}
function samePath(a,b){
 let both=0,overlap=0;
 for(let i=0;i<a.points.length;i++){
  let p=a.points[i],q=b.points[i];
  if(!p||!q||p.status==='skip'||q.status==='skip')continue;
  both++;
  if(dist(p,q)<max(.82*(p.r+q.r),1.16*max(p.r,q.r)))overlap++
 }
 return overlap>0&&overlap>=both*.27
}
function ambiguousFrame(a,b){
 return a.points.some((p,i)=>{
  const q=b.points[i];
  return p&&q&&p.status!=='skip'&&q.status!=='skip'&&dist(p,q)<.52*(p.r+q.r)
 })
}
// The traversal can start after D1. Verify both directions of each consecutive
// link, including the prefix traced in reverse. Leave the original locations fixed.
function auditDirections(frames,graph,tr){
 if(tr.count!==7)return false;
 let worst=0;
 for(let j=1;j<7;j++){
  let t=graph.edges[j].find(e=>e.j===j-1)?.t||paths(graph,j).trans[j-1];
  if(!t)return false;
  for(const [from,to,transform] of [[j,j-1,t],[j-1,j,invert(t)]]){
   const p=tr.points[from],q=tr.points[to],f=frames[from],b=frames[to];
   const expected=project(f,b,transform,p),back=local(f,b,transform,p,expected,p);
   const err=back?dist(back,q):Infinity;
   if(!back||err>clamp(.4*q.r,3,8)||back.sim<.32||
       (dist(expected,q)>max(.68*q.r,6.3)&&(!q.near||!p.near)))return false;
   worst=max(worst,err*b.s)
  }
 }
 tr.maxBidirectionalError=worst;
 return true
}
function extraTracks(frames,graph,pool){
 if(!graph.zones.length||graph.main.length!==7)return [];
 const banks=[];
 for(const seed of graph.main){
  const route=paths(graph,seed);
  for(const q of frames[seed].spots){
   if(q.r*frames[seed].s<10||q.solid<.59||q.score<.075)continue;
   if(pool.some(t=>t.points[seed]&&dist(q,t.points[seed])<.58*(q.r+t.points[seed].r)))continue;
   if(!assignZone(frames,graph.zones,frames.map((_,j)=>seed===j?q:null)))continue;
   let t=trace(frames,graph,seed,q,route);describeLinks(t);
   if(t.count!==7||t.found<6||t.match<.6||t.points.some((p,i)=>p.r*frames[i].s<9)||pool.some(o=>samePath(o,t)||ambiguousFrame(o,t)))continue;
   corroborate(frames,graph,t);describeLinks(t);
   if(t.count!==7)continue;
   const same=banks.find(b=>b[0].points.every((p,i)=>dist(t.points[i],p)<.52*min(p.r,t.points[i].r)));
   if(!same)banks.push([t]);else if(!same.some(v=>v.seed===seed))same.push(t);
  }
 }
 const added=[];
 for(const bank of banks){
  if(bank.length<3||bank.at(-1).seed-bank[0].seed<3)continue;
  for(const t of bank)t.agreement=avg(bank.map(u=>avg(t.points.map((p,i)=>dist(p,u.points[i])/p.r))));
  bank.sort((a,b)=>b.found-a.found||a.agreement-b.agreement||b.match-a.match);
  const t=bank[0];
  if(added.some(v=>samePath(v,t)||ambiguousFrame(v,t)))continue;
  qualify(frames,t,graph.zones);
  if(t.reason||t.similarity<.62||t.optics.compact<.65||t.optics.isolation<.60||t.coreDirect<.35||!auditDirections(frames,graph,t))continue;
  t.extended=true;t.supportDays=bank.map(v=>v.seed+1).sort((a,b)=>a-b);
  added.push(t)
 }
 return added.sort((a,b)=>a.points[0].y-b.points[0].y||a.points[0].x-b.points[0].x)
}
function analyze(frames,progress){
 if(frames.length!==7)throw Error('Provide seven ordered images per field.');
 const graph=connect(frames,progress),tracks=[];
 graph.zones=stableAreas(frames,graph);
 const main=graph.main,seeds=new Set([main[0],main[Math.floor(main.length/2)],main.at(-1)]);
 if(main.length>=2)for(const seed of seeds){
  const route=paths(graph,seed);
  for(const q of frames[seed].spots){
   if(q.r<4.4||q.score<.075||q.solid<.59)continue;
   if(graph.zones.length&&!assignZone(frames,graph.zones,frames.map((_,j)=>j===seed?q:null)))continue;
   const t=trace(frames,graph,seed,q,route);
   describeLinks(t);
   if(t.count<max(2,Math.ceil(main.length*.56))||t.match<.43||t.found<.46*t.count)continue;
   const visible=t.points.filter(Boolean);
   if(avg(visible.map(p=>p.r))<5.25)continue;
   corroborate(frames,graph,t);describeLinks(t);
   tracks.push(t)
  }
 }
 const pool=[];
 // Prefer the most corroborated route when the same position is found more than once.
 for(const tr of tracks.sort((a,b)=>b.count-a.count||b.found-a.found||b.match-a.match)){
  if(pool.some(t=>samePath(tr,t)))continue;
  qualify(frames,tr,graph.zones);pool.push(tr)
 }
 // A local ID is a spatial index, never a score, a diameter, or a cross-file key.
 function initial(t){return t.points.find(Boolean)}
 pool.sort((a,b)=>initial(a).y-initial(b).y||initial(a).x-initial(b).x);
 // Append only genuinely separate locations. Stable original IDs and positions.
 for(const t of pool)if(!t.reason&&!auditDirections(frames,graph,t)){
  t.reason='Inconsistent forward and backward tracking';t.recheck=true
 }
 pool.push(...extraTracks(frames,graph,pool));
 for(const t of pool)if(t.count>=5&&t.sharpness>=.23)t.points.forEach((p,i)=>{
  if(p&&p.status!=='review')p.rim=fitRim(frames[i],p)
 });
 return {graph,pool}
}
function byFocus(a,b){
 return b.score-a.score||b.tr.similarity-a.tr.similarity||b.clean-a.clean||b.consistency-a.consistency
}
// Keep the measured point at the exact crop centre (nearest source pixel).
function region(frames,track,px,pad=false){
 return track.points.map((p,i)=>{
  if(!p||p.status==='skip')return null;
  const f=frames[i],o=f.old,x=(p.x+.5)*f.s,y=(p.y+.5)*f.s;
  const left=round(x-px/2),top=round(y-px/2);
  const outside=left<0||top<0||left+px>f.w0||top+px>f.h0;
  const old=!!o&&left+px>o.x*f.s&&top+px>o.y*f.s&&left<o.x2*f.s&&top<o.y2*f.s;
  return {x,y,left,top,old,outside,bad:outside&&!pad,p}
 })
}
function rank(frames,pool,px,pad){
 let good=[];
 for(const tr of pool){
  const boxes=region(frames,tr,px,pad);
  const a=boxes.filter(q=>q&&!q.bad&&q.p.status!=='review');
  if(!a.length)continue;
  const edge=avg(a.map(q=>q.outside*.75+q.old*.9));
  let occupied=0,all=0;
  boxes.forEach((q,i)=>{
   if(!q||q.bad)return;
   const f=frames[i],r=px/(2*f.s),d=max(2,Math.floor(r/16));
   for(let y=-r;y<=r;y+=d)for(let x=-r;x<=r;x+=d){
    if(x*x+y*y<(q.p.r*1.38)**2)continue;
    const X=round(q.p.x+x),Y=round(q.p.y+y);
    if(X>=0&&Y>=0&&X<f.w&&Y<f.h){occupied+=f.feat[X+Y*f.w];all++}
   }
  });
  const clean=clamp(tr.clean*.64+.36*clamp(1-4*occupied/(all||1),0,1)-edge*.27,0,1);
  const score=tr.sharpness;
  good.push({tr,score,boxes,clean,zone:tr.zone,consistency:tr.consistency,why:tr.reason})
 }
 good.sort(byFocus);
 const verified=[];
 for(const r of good){
  if(r.why||!r.boxes.every(q=>q&&!q.bad&&q.p.status!=='review'))continue;
  if(verified.some(t=>ambiguousFrame(t,r.tr)))r.why='Overlaps another track at the same time point';
  else verified.push(r.tr)
 }
 return good
}
function manual(frames,graph,seed,x,y,radius){
 const f=frames[seed];x=x/f.s-.5;y=y/f.s-.5;
 const q=f.spots.filter(a=>dist({x,y},a)<a.r).sort((a,b)=>dist({x,y},a)-dist({x,y},b))[0];
 // Keep the same centre and radius throughout preview, measurement and traversal.
 const tr=trace(frames,graph,seed,{...q,x,y,r:radius??q?.r??11,clean:q?.clean??0});
 tr.points[seed].near=!!q;corroborate(frames,graph,tr);tr.custom=true;tr.points[seed].status='manual';return tr
}
return {paths,project,ambiguousFrame,samePath,auditDirections,register,inspect,analyze,region,rank,manual,qualify,byFocus,focusSeries,nativeFocus};
})();
