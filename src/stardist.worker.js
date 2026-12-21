/*
  Browser implementation of the 2D StarDist 0.9.2 sparse prediction postprocessing
  conventions (stardist/nms.py, geometry/geom2d.py, models/base.py and
  lib/stardist2d.cpp). https://github.com/stardist/stardist/tree/0.9.2
  Uses an independent boundary integral for polygon intersection, not the C++
  Clipper library. Nearly coincident edges and tied scores can differ. Selecting
  the tracked organoid and issuing QC warnings are application-specific steps.

BSD 3-Clause License

Copyright (c) 2018-2025, Uwe Schmidt, Martin Weigert
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

* Neither the name of the copyright holder nor the names of its
  contributors may be used to endorse or promote products derived from
  this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
*/
function starPost(prob,dist,outW,outH,origW,origH,cx,cy,r0,grid) {
  'use strict';
  const {valid,toIndex}=grid;
  const fail=warning=>({poly:[],warning});
  const n=outW*outH, f=Math.fround, rays=32;
  if(!prob || !dist || prob.length!==n || dist.length!==n*rays || valid>outW*2 || valid>outH*2 || !Number.isInteger(origW) || !Number.isInteger(origH))
    return fail('StarDist output size does not match the image.');
  if(!Number.isFinite(cx+cy)||cx<0||cy<0||cx>=origW||cy>=origH) return fail('Target point outside the image.');
  const threshold=f(0.6355569184777367), nms=f(0.3), step=Math.PI/16;
  const keys=[];
  for(let y=2;y<outH-2 && 2*y<valid;y++) for(let x=2;x<outW-2 && 2*x<valid;x++) {
    const i=y*outW+x;
    if(prob[i]>threshold && Number.isFinite(prob[i])) keys.push(i);
  }
  if(!keys.length) return fail('No StarDist contour above the threshold. Trace the object manually.');
  keys.sort((a,b)=>prob[b]-prob[a] || b-a);
  const co=[],si=[],nx=[],ny=[];
  for(let k=0;k<rays;k++){
    co.push(Math.cos(step*k));si.push(Math.sin(step*k));
    nx.push(Math.cos(f(f(step)*k)));ny.push(Math.sin(f(f(step)*k)));
  }
  // Signed integral along the parts of P's boundary inside Q. Quantize each
  // crossing of integer segments only once. Assign coincident edges to one path.
  const round=x=>x<0?-Math.round(-x):Math.round(x);
  function insidePart(P,Q,own) {
    let area=0;
    const split=[0,1];
    for(let a=0;a<64;a+=2) {
      const ax=P[a],ay=P[a+1],dx=P[(a+2)%64]-ax,dy=P[(a+3)%64]-ay;
      if(!dx&&!dy) continue;
      split.length=2;split[0]=0;split[1]=1;
      for(let b=0;b<64;b+=2) {
        const bx=Q[b],by=Q[b+1],ex=Q[(b+2)%64]-bx,ey=Q[(b+3)%64]-by;
        const ux=bx-ax,uy=by-ay,det=dx*ey-dy*ex;
        if(det!==0){
          const t=(ux*ey-uy*ex)/det;
          if(t<=0||t>=1) continue;
          const u=(ux*dy-uy*dx)/det;
          if(u>=0&&u<=1) split.push(t);
        } else if(ux*dy===uy*dx){
          const t0=dx?ux/dx:uy/dy, t1=dx?(ux+ex)/dx:(uy+ey)/dy;
          if(t0>0&&t0<1) split.push(t0);
          if(t1>0&&t1<1) split.push(t1);
        }
      }
      if(split.length>2) split.sort((a,b)=>a-b);
      for(let i=1;i<split.length;i++){
        const s=split[i-1], t=split[i];
        if(t-s<1e-10) continue;
        const x=ax+dx*(s+t)*.5, y=ay+dy*(s+t)*.5;
        let include=false;
        for(let b=0;b<64;b+=2){
          const bx=Q[b],by=Q[b+1],tx=Q[(b+2)%64],ty=Q[(b+3)%64];
          if(y<Math.min(by,ty)||y>Math.max(by,ty)) continue;
          const ex=tx-bx,ey=ty-by,cross=ex*(y-by)-ey*(x-bx);
          if(Math.abs(cross)<1e-8 && (ex||ey) && x>=Math.min(bx,tx) && x<=Math.max(bx,tx)) {
            include=own && ex*dx+ey*dy>0;
            break;
          }
          if((by>y)!==(ty>y) && (cross>0)===(ey>0)) include=!include;
        }
        if(include) area+=round(ax+dx*s)*round(ay+dy*t)-round(ay+dy*s)*round(ax+dx*t);
      }
    }
    return area;
  }
  function suppresses(A,B){
    const w=Math.min(A.right,B.right)-Math.max(A.left,B.left);
    const h=Math.min(A.bottom,B.bottom)-Math.max(A.top,B.top);
    const small=Math.min(A.area,B.area);
    if(w<=0 || h<=0 || small<=0 || w*h<=nms*small) return false;
    // A circle inside both polygon cores proves substantial overlap cheaply.
    const core=Math.min(A.inner,B.inner,(A.inner+B.inner-Math.hypot(A.x-B.x,A.y-B.y))*.5);
    if(core>0 && Math.PI*core*core>small*.35) return true;
    const overlap=Math.abs(insidePart(A.path,B.path,true)+insidePart(B.path,A.path,false))*.5;
    return f(overlap/(small+1e-10))>nms;
  }
  const survivors=[];
  const minRay=f(.001);
  for(const i of keys) {
    const x=(i%outW)*2, y=Math.floor(i/outW)*2;
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,near=Infinity;
    const path=new Int32Array(64);
    for(let k=0;k<32;k++){
      const d=Math.max(minRay,dist[k*n+i]);
      const u=path[2*k]=Math.trunc(f(x+nx[k]*d)), v=path[2*k+1]=Math.trunc(f(y+ny[k]*d));
      near=Math.min(near,d);
      left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
    }
    if(!Number.isFinite(near)) continue;
    let area=0;
    for(let a=0;a<64;a+=2) area+=path[a]*path[(a+3)%64]-path[a+1]*path[(a+2)%64];
    const polygon={i,x,y,left,right,top,bottom,area:Math.abs(area)*.5,inner:near*Math.cos(step*.5)-Math.SQRT2,path};
    if(survivors.some(A=>suppresses(A,polygon))) continue;
    const poly=[];
    for(let k=0;k<32;k++){
      const d=Math.max(minRay,dist[k*n+i]);
      poly.push([toIndex(f(x+f(d*co[k]))),toIndex(f(y+f(d*si[k])))]);
    }
    polygon.poly=poly;
    survivors.push(polygon);
  }
  // Rasterize at integer pixel centres, including exact boundary hits. Labels
  // with greater probability win where retained shapes overlap.
  const labels=new Int32Array(origW*origH), counts=new Int32Array(survivors.length+1);
  const touched=new Set(), focus=Math.floor(cy)*origW+Math.floor(cx);
  for(let j=0;j<survivors.length;j++){
    const S=survivors[j], id=j+1, points=S.poly;
    let filled=0, sx=0,sy=0,contact=false;
    // A vertex can also lie on a filled scanline. Count each lost source pixel once.
    const assignedElsewhere=new Set();
    const hit=(x,y)=>{
      if(x<0||x>=origW)return;
      const pos=y*origW+x,prev=labels[pos];
      if(prev===id) return;
      if(prev){
        if(pos===focus)touched.add(prev);
        assignedElsewhere.add(pos);
        return;
      }
      labels[pos]=id; filled++;sx+=x;sy+=y;
      if(x===0||y===0||x===origW-1||y===origH-1) contact=true;
    };
    const crosses=[];
    for(let y=Math.max(0,Math.floor(toIndex(S.top-1)));y<=Math.min(origH-1,Math.ceil(toIndex(S.bottom+1)));y++){
      crosses.length=0;
      for(let m=0;m<32;m++){
        const a=points[m],b=points[(m+1)%32];
        if((a[1]>y)!==(b[1]>y)) crosses.push(a[0]+(b[0]-a[0])*((y-a[1])/(b[1]-a[1])));
        if(y===a[1]){
          if(Number.isInteger(a[0])) hit(a[0],y);
          if(a[1]===b[1]){
            const end=Math.min(origW-1,Math.floor(Math.max(a[0],b[0])));
            for(let x=Math.max(0,Math.ceil(Math.min(a[0],b[0])));x<=end;x++) hit(x,y);
          }
        }
      }
      crosses.sort((x,y)=>x-y);
      for(let m=1;m<crosses.length;m+=2){
        const end=Math.min(origW-1,Math.floor(crosses[m]+1e-10));
        for(let x=Math.max(0,Math.ceil(crosses[m-1]-1e-10));x<=end;x++) hit(x,y);
      }
    }
    // The tracked point uses canvas coordinates, where pixel i is centred at i + 0.5.
    counts[id]=filled; S.mx=sx/filled+.5;S.my=sy/filled+.5;S.edge=contact;S.lost=assignedElsewhere.size;
    if(S.lost&&labels[focus]===id)S.excluded=assignedElsewhere;
  }
  const id=labels[focus], S=survivors[id-1];
  if(!S) return fail('No StarDist contour covers the target point. Check its position or trace manually.');
  if(touched.has(id)) return fail('Target in an overlap region. Review the contours.');
  const pixels=counts[id], radius=Math.sqrt(pixels/Math.PI);
  const offset=Math.hypot(S.mx-cx,S.my-cy)/radius, ratio=r0>0?radius/r0:1;
  if(pixels<100 || offset>.75 || ratio<.26 || ratio>3.2)
    return fail('Contour inconsistent with the tracked location or expected extent. Review manually.');
  const issues=[];
  const clipped=S.edge||S.poly.some(([x,y])=>x<0 || y<0 || x>origW-1 || y>origH-1);
  if(clipped) issues.push('Contour touches the image or inference window boundary');
  if(S.lost) issues.push('Excluded '+S.lost+' overlapping pixels assigned to a neighbor');
  if(offset>.48) issues.push('Contour center offset from target');
  if(ratio<.58 || ratio>1.65) issues.push('Outline differs substantially from expected extent');
  let perimeter=0;
  S.poly.forEach(([x,y],j)=>{const b=S.poly[(j+1)%32];perimeter+=Math.hypot(x-b[0],y-b[1]);});
  const crowded=survivors.some((q,j)=>j+1!==id && counts[j+1] && Math.hypot(q.mx-S.mx,q.my-S.my)<1.05*(radius+Math.sqrt(counts[j+1]/Math.PI)));
  if(crowded || 4*Math.PI*pixels/(perimeter*perimeter)<.66) issues.push('Possible contact or irregular outline');
  if(prob[S.i]<.7) issues.push('Prediction score near the threshold');
  // Preserve the actual disjoint instance, including rasterized boundary hits.
  // Runs are [row, first column, count] in zero-based integer pixel indices.
  let maskRLE;
  if(S.lost){
    const included=[],excluded=[];
    const from=Math.max(0,Math.floor(toIndex(S.top-1))),to=Math.min(origH-1,Math.ceil(toIndex(S.bottom+1)));
    for(let y=from;y<=to;y++){
      const base=y*origW;
      for(let x=0;x<origW;){
        if(labels[base+x]!==id){x++;continue}
        const start=x++;
        while(x<origW&&labels[base+x]===id)x++;
        included.push([y,start,x-start])
      }
    }
    for(const pos of [...S.excluded].sort((a,b)=>a-b)){
      const y=Math.floor(pos/origW),x=pos-y*origW,last=excluded.at(-1);
      if(last&&last[0]===y&&last[1]+last[2]===x)last[2]++;
      else excluded.push([y,x,1])
    }
    if(included.reduce((n,a)=>n+a[2],0)!==pixels||excluded.reduce((n,a)=>n+a[2],0)!==S.lost)
      return fail('Mask and pixel count disagree. Review manually.');
    maskRLE={included,excluded}
  }
  return {poly:S.poly,pixels,overlapPixels:S.lost,maskRLE,clipped,warning:issues.join(', '),prob:prob[S.i]};
}

let session,object;
self.onmessage=async({data:d})=>{
 try{
  if(d.setup){
   ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.simd=true;
   object=URL.createObjectURL(new Blob([d.wasm],{type:'application/wasm'}));
   ort.env.wasm.wasmPaths={'ort-wasm-simd.wasm':object};
   session=await ort.InferenceSession.create(d.model,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
   self.postMessage({ready:true});return
  }
  const {data,size,cx,cy,r0,mag=1}=d;
  const dim=size*mag,scaled=Math.floor(dim)%2===0&&dim%1===.5?Math.floor(dim):Math.round(dim);
  if(scaled<16){self.postMessage({poly:[],warning:'Less than 16 px after scaling'});return}
  // Normalize the unmarked crop. For very large crops, infer a central window
  // aligned to the original U-Net pooling grid, with at least 112 px context.
  const W=Math.ceil(scaled/16)*16,half=Math.ceil(Math.max(240,1.8*mag*r0+112)/16)*16;
  const offset=Math.max(0,Math.floor((W/2-half)/16)*16),width=W-2*offset;
  if(width>1344){self.postMessage({poly:[],warning:'Target too large. Trace manually.'});return}
  let normalized=new Float32Array(size*size),peak=0,low=Infinity;
  for(let i=0;i<normalized.length;i++){
   const j=i*4;
   normalized[i]=Math.fround(.2126)*data[j]+Math.fround(.7152)*data[j+1]+Math.fround(.0722)*data[j+2];
   low=Math.min(low,normalized[i]);peak=Math.max(peak,normalized[i])
  }
  if(!peak||low===peak){self.postMessage({poly:[],warning:'Blank image'});return}
  const input=new Float32Array(width*width);
  for(let j=0;j<width;j++)for(let i=0;i<width;i++){
   let y=j+offset,x=i+offset;
   if(y>=scaled)y=2*scaled-2-y;if(x>=scaled)x=2*scaled-2-x;
   if(mag===1)input[j*width+i]=normalized[y*size+x]/peak;
   else{
    const X=x*(size-1)/(scaled-1),Y=y*(size-1)/(scaled-1),a=Math.floor(X),b=Math.floor(Y),u=X-a,v=Y-b,aa=Math.min(size-1,a+1),bb=Math.min(size-1,b+1);
    const g=(x,y)=>Math.fround(normalized[y*size+x]/peak);
    input[j*width+i]=(g(a,b)*(1-u)+g(aa,b)*u)*(1-v)+(g(a,bb)*(1-u)+g(aa,bb)*u)*v
   }
  }
  normalized=null;
  const t=new ort.Tensor('float32',input,[1,1,width,width]);
  const {prob,dist}=await session.run({input:t});
  // Invert the exact end-point aligned interpolation above, including non-integer
  // source offsets. Work on an integer subgrid of the original pixels; never
  // round the contour or include reflected padding in the measured area.
  const valid=Math.min(width,scaled-offset),first=offset*(size-1)/(scaled-1);
  const off=Math.floor(first),toIndex=u=>(u+offset)*(size-1)/(scaled-1)-off;
  const actual=Math.ceil(toIndex(valid-1))+1;
  const result=starPost(prob.data,dist.data,width/2,width/2,actual,actual,cx-off,cy-off,r0,{valid,toIndex});
  // Pixel counts stay on integer indices. Overlays use canvas coordinates.
  if(result.poly)result.poly=result.poly.map(([x,y])=>[x+off+.5,y+off+.5]);
  if(result.maskRLE)for(const runs of Object.values(result.maskRLE))for(const r of runs){r[0]+=off;r[1]+=off}
  result.roi=width;result.offset=first;self.postMessage(result)
 }catch(e){self.postMessage({error:String(e.message||e)})}
};
