// Independent, single-frame outer-edge fit. Coordinates are pixel centers,
// starting at (0, 0). All lengths and residuals are in source image pixels.
function outerFit(gray, width, height, cx, cy, r0) {
  if (!gray || !Number.isInteger(width) || !Number.isInteger(height) ||
      gray.length < width * height || !(cx >= 0 && cx < width && cy >= 0 && cy < height) ||
      !(r0 > 0 && r0 <= Math.hypot(width, height))) return null;
  const left = Math.max(0, Math.trunc(cx - 2*r0)), top = Math.max(0, Math.trunc(cy - 2*r0));
  const w = Math.min(width, Math.trunc(cx + 2*r0)) - left;
  const h = Math.min(height, Math.trunc(cy + 2*r0)) - top;
  if (w < 1 || h < 1) return null;

  // scipy.ndimage.gaussian_filter, sigma 1.3, truncate 4, reflect.
  const kernel = [0.3068832337785163, 0.2282883084942037, 0.0939756190272075,
                  0.021407587938544054, 0.0026986172672458435, 0.00018825038354077444];
  const tmp = new Float64Array(w*h), blurred = new Float64Array(w*h);
  function reflectedIndices(n, stride) {
    const indices = new Int32Array(n+10);
    for (let i = 0; i < n+10; i++) {
      const j = ((i-5) % (2*n) + 2*n) % (2*n);
      indices[i] = (j < n ? j : 2*n-1-j)*stride;
    }
    return indices;
  }
  const ys = reflectedIndices(h, width), xs = reflectedIndices(w, 1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const base = top*width + left + x;
      let value = gray[base + y*width] * kernel[0];
      for (let k = 5; k >= 1; k--)
        value += (gray[base + ys[y+5-k]] + gray[base + ys[y+5+k]]) * kernel[k];
      tmp[y*w+x] = value;
    }
  }
  for (let y = 0; y < h; y++) {
    const base = y*w;
    for (let x = 0; x < w; x++) {
      let value = tmp[base+x] * kernel[0];
      for (let k = 5; k >= 1; k--)
        value += (tmp[base + xs[x+5-k]] + tmp[base + xs[x+5+k]]) * kernel[k];
      blurred[base+x] = value;
    }
  }
  function inside(x,y) { return x >= 0 && x <= w-1 && y >= 0 && y <= h-1; }
  function sample(x,y) {
    if (!inside(x,y)) return 0;
    const i = Math.floor(x), j = Math.floor(y), a = x-i, b = y-j;
    const p = j*w+i, q = i === w-1 ? p : p+1, stride = j === h-1 ? 0 : w;
    return blurred[p]*(1-b)*(1-a) + blurred[q]*(1-b)*a +
           blurred[p+stride]*b*(1-a) + blurred[q+stride]*b*a;
  }

  // Outer minus inner intensity at rho ± 1.25. Reuse samples five steps
  // apart from rho. Like numpy.argmax, keep the first maximum on ties.
  const n = 128, start = 0.75*r0, steps = Math.ceil((1.28*r0-start)/0.25);
  const X = new Float64Array(n), Y = new Float64Array(n), peaks = new Float64Array(n);
  const line = new Float64Array(steps+10);
  const x0 = cx-left, y0 = cy-top;
  let covered = 0;
  for (let i = 0; i < n; i++) {
    const angle = i*(2*Math.PI/n), ux = Math.cos(angle), uy = Math.sin(angle);
    for (let k = 0; k < steps+10; k++) {
      const rho = start + (k-5)*0.25;
      line[k] = sample(x0+rho*ux, y0+rho*uy);
    }
    let best = 0;
    for (let k = 1; k < steps; k++)
      if (line[k+10]-line[k] > line[best+10]-line[best]) best = k;
    peaks[i] = line[best+10]-line[best];
    const rho = start + best*0.25;
    X[i] = cx+rho*ux;
    Y[i] = cy+rho*uy;
    if (inside(x0+(rho-1.25)*ux, y0+(rho-1.25)*uy) &&
        inside(x0+(rho+1.25)*ux, y0+(rho+1.25)*uy)) covered++;
  }

  // Minimize sum 4*(sqrt(1+(residual/2)^2)-1) using a trust region
  // and the analytic Jacobian of distance-to-center minus radius.
  let x = cx, y = cy, r = r0, delta = Math.hypot(x,y,r);
  for (let iter = 0; iter < 299; iter++) {
    let a=0, b=0, c=0, d=0, e=0, f=0, gx=0, gy=0, gr=0, cost=0;
    for (let i = 0; i < n; i++) {
      const dx=x-X[i], dy=y-Y[i], dist=Math.sqrt(dx*dx+dy*dy), error=dist-r;
      const u=dx/(dist || 1), v=dy/(dist || 1);
      const t=Math.sqrt(1+error*error/4), slope=error/t, weight=1/(t*t*t);
      cost += 4*(t-1);
      gx += slope*u; gy += slope*v; gr -= slope;
      a += weight*u*u; b += weight*u*v; c -= weight*u;
      d += weight*v*v; e -= weight*v; f += weight;
    }
    const gnorm = Math.hypot(gx,gy,gr);
    if (Math.max(Math.abs(gx),Math.abs(gy),Math.abs(gr)) < 1e-8) break;
    // Solve (H + lambda I) step = -gradient, with lambda >= 0 chosen
    // to keep the step inside the trust region.
    let sx, sy, sr, length;
    const solve = (lambda) => {
      const A=a+lambda, D=d+lambda, F=f+lambda;
      const aa=D*F-e*e, ab=c*e-b*F, ac=b*e-c*D, det=A*aa+b*ab+c*ac;
      if (!(det > 0)) return Infinity;
      sx = -(aa*gx + ab*gy + ac*gr)/det;
      sy = -(ab*gx + (A*F-c*c)*gy + (b*c-A*e)*gr)/det;
      sr = -(ac*gx + (b*c-A*e)*gy + (A*D-b*b)*gr)/det;
      return Math.hypot(sx,sy,sr);
    };
    length = solve(0);
    if (length > delta) {
      let lo=0, hi=gnorm/delta;
      for (let k=0; k<30; k++) {
        const mid=0.5*(lo+hi);
        if (solve(mid) > delta) lo=mid;
        else hi=mid;
      }
      length=solve(hi);
    }
    if (!Number.isFinite(length)) return null;
    const predicted = -(gx*sx + gy*sy + gr*sr) -
        0.5*(a*sx*sx + d*sy*sy + f*sr*sr) - b*sx*sy - c*sx*sr - e*sy*sr;
    let nextCost=0;
    for (let i=0; i<n; i++) {
      const dx=x+sx-X[i], dy=y+sy-Y[i], error=Math.sqrt(dx*dx+dy*dy)-(r+sr);
      nextCost += 4*(Math.sqrt(1+error*error/4)-1);
    }
    const drop = cost-nextCost, ratio = predicted > 0 ? drop/predicted : 0;
    if (ratio < 0.25) delta=0.25*length;
    else if (ratio > 0.75 && length > 0.95*delta) delta *= 2;
    const small = length < 1e-8*(1e-8+Math.hypot(x,y,r));
    if (drop > 0) { x += sx; y += sy; r += sr; }
    if (small || (drop < 1e-8*cost && ratio > 0.25)) break;
  }
  if (!Number.isFinite(x+y+r) || !(r > 0)) return null;
  let inliers=0;
  for (let i=0; i<n; i++)
    if (Math.abs(Math.hypot(X[i]-x,Y[i]-y)-r) < 4) inliers++;
  // Advisory only. Do not change the original fit, crop or acceptance limits.
  const sortedPeaks=peaks.slice().sort(),contrast=(sortedPeaks[63]+sortedPeaks[64])/2;
  const residuals=new Float64Array(n),weak=new Uint8Array(n);
  for(let i=0;i<n;i++){
    const a=Math.abs(Math.hypot(X[i]-x,Y[i]-y)-r);
    residuals[i]=a;
    const rayR=Math.hypot(X[i]-cx,Y[i]-cy);
    weak[i]=a>Math.max(1.5,.12*r)||peaks[i]<Math.max(2,.2*contrast)||rayR<start+.01||rayR>start+(steps-1)*.25-.01;
  }
  let longest=0,run=0;
  for(let i=0;i<2*n;i++){
    run=weak[i%n]?Math.min(n,run+1):0;
    longest=Math.max(longest,run)
  }
  const p90=residuals.sort()[Math.ceil(n*.9)-1],arcDeg=longest*360/n;
  const shapeFlag=longest>=12||p90>Math.max(1.5,.12*r);
  return {x,y,r,support:inliers/n,contrast,coverage:covered/n,p90,arcDeg,shapeFlag};
}

function usingOuter(){return $('diameterMethod').value==='outer'}
function algorithmLabel(){return usingOuter()?'Outer-edge fit':'StarDist'}
function measurementKey(){return usingOuter()?'outer':'star:'+ $('mag').value}

// Check for a second persistent dark-to-light boundary outside the measured one.
// Coordinates are in the original image; no use of the export crop or previous days.
// This conservative check can require review but cannot replace the measured outline.
function rimAmbiguity(src,poly,circle=null){
 let cx=circle?.x,cy=circle?.y,r=circle?.r;
 if(!circle){
  if(!poly||poly.length<3)return null;
  let twice=0,mx=0,my=0;
  for(let i=0;i<poly.length;i++){
   const [x,y]=poly[i],[u,v]=poly[(i+1)%poly.length],a=x*v-u*y;
   twice+=a;mx+=(x+u)*a;my+=(y+v)*a
  }
  if(Math.abs(twice)<1)return null;
  cx=mx/(3*twice);cy=my/(3*twice);r=Math.sqrt(Math.abs(twice)/(2*Math.PI))
 }
 if(!Number.isFinite(cx+cy+r)||r<8)return null;
 const N=64,step=.5,span=Math.max(6,Math.min(64,.45*r)),tol=Math.max(2.5,Math.min(32,.19*r));
 const first=r-tol-2,last=r+tol+span+3,len=Math.ceil((last-first)/step)+1;
 const x0=Math.max(0,Math.floor(cx-last-2)),y0=Math.max(0,Math.floor(cy-last-2));
 const w=Math.min(src.width,Math.ceil(cx+last+2))-x0,h=Math.min(src.height,Math.ceil(cy+last+2))-y0;
 if(w<3||h<3)return null;
 const rgba=ctx(src).getImageData(x0,y0,w,h).data;
 cx-=x0+.5;cy-=y0+.5;
 const lum=i=>(77*rgba[i]+150*rgba[i+1]+29*rgba[i+2])/256;
 const profile=new Float32Array(len),slopes=new Float32Array(len),gaps=[];
 const sectors=new Uint8Array(8);
 for(let k=0;k<N;k++){
  const a=2*Math.PI*k/N,dx=Math.cos(a),dy=Math.sin(a);
  let size=0;
  for(let j=0;j<len;j++){
   const d=first+step*j,x=cx+dx*d,y=cy+dy*d;
   if(x<0||x>=w-1||y<0||y>=h-1)break;
   const X=Math.floor(x),Y=Math.floor(y),u=x-X,v=y-Y,i=(Y*w+X)*4,b=i+4*w;
   if(!rgba[i+3]||!rgba[i+7]||!rgba[b+3]||!rgba[b+7])break;
   profile[j]=(1-v)*((1-u)*lum(i)+u*lum(i+4))+v*((1-u)*lum(b)+u*lum(b+4));size++
  }
  // Two separate positive peaks, a trough between them and a sustained
  // increase beyond the second peak. This also rejects a single broad edge.
  let p=-1;
  for(let j=2;j<size-2;j++){
   const slope=slopes[j]=profile[j+2]-profile[j-2];
   if(Math.abs(first+j*step-r)<=tol&&(p<0||slope>slopes[p]))p=j
  }
  if(p<3||slopes[p]<12||slopes[p]<slopes[p+1]||slopes[p]<slopes[p-1])continue;
  let valley=Infinity,best=0,q=-1;
  for(let j=p+1;j<size-4&&(j-p)*step<=span;j++){
   valley=Math.min(valley,slopes[j]);
   const rise=slopes[j];
   if(j-p<7||rise<Math.max(8,.12*slopes[p])||rise<slopes[j-1]||rise<slopes[j+1]||
      valley>.45*Math.min(slopes[p],rise))continue;
   const sustained=(profile[j+3]+profile[j+4]-profile[p+3]-profile[p+4])/2;
   if(sustained<Math.max(7,.5*rise))continue;
   if(rise>best){best=rise;q=j}
  }
  if(q>0)gaps.push({k,d:(q-p)*step})
 }
 if(gaps.length<N/2)return null;
 gaps.sort((a,b)=>a.d-b.d);
 const spacingPx=gaps[Math.floor(gaps.length/2)].d;
 let votes=0;
 for(const {k,d} of gaps)if(Math.abs(d-spacingPx)<=Math.max(1.5,.32*spacingPx)){
  votes++;sectors[k>>3]++
 }
 const support=votes/N,distributed=sectors.filter(x=>x>=3).length;
 if(support<.5||distributed<6)return null;
 return {warning:'Possible double rim. A second intensity rise surrounds the contour. Review the outline.',needsReview:true,support,spacingPx,sectors:distributed}
}
function measureOuter(src,q,g,i){
 const method='Outer-edge fit',fail=reason=>({method,poly:[],invalid:true,warning:reason+'. Check or trace manually.'});
 // Image coordinates count pixel centers at half-integers. The fit samples array indices.
 const x=q.x-.5,y=q.y-.5,r0=q.p.r*g.frames[i].s;
 if(!Number.isFinite(x+y+r0)||r0<2||r0*1.5>=Math.min(g.px,src.width,src.height)||x<0||y<0||x>=src.width||y>=src.height)
  return fail('Target extent is insufficient for a fit');
 const l=Math.max(0,Math.floor(x-2*r0)),t=Math.max(0,Math.floor(y-2*r0));
 const w=Math.min(src.width,Math.ceil(x+2*r0)+1)-l,h=Math.min(src.height,Math.ceil(y+2*r0)+1)-t;
 // Only this local working copy is converted to luminance. The photo remains unchanged.
 const rgba=ctx(src).getImageData(l,t,w,h).data,gray=new Uint8Array(w*h);
 for(let j=0,k=0;j<gray.length;j++,k+=4)gray[j]=(19595*rgba[k]+38470*rgba[k+1]+7471*rgba[k+2]+32768)>>16;
 const fit=outerFit(gray,w,h,x-l,y-t,r0);
 if(!fit||fit.coverage<.95)return fail('Incomplete outer-edge samples');
 if(!(fit.contrast>=2&&fit.support>=.50))return fail('Insufficient edge contrast or support for the fit');
 // Each call owns an immutable source-space snapshot. Never mutate the local fit.
 const c=Object.freeze({x:fit.x+(l+.5),y:fit.y+(t+.5),r:fit.r,support:fit.support,contrast:fit.contrast,
   coverage:fit.coverage,p90:fit.p90,arcDeg:fit.arcDeg,shapeFlag:fit.shapeFlag});
 const offset=Math.hypot(c.x-q.x,c.y-q.y);
 if(offset>.5*r0||c.r<.70*r0||c.r>1.32*r0)return fail('Fitted circle offset from the target');
 if(c.x-c.r<=Math.max(q.left,0)||c.x+c.r>=Math.min(src.width,q.left+g.px)-1||
    c.y-c.r<=Math.max(q.top,0)||c.y+c.r>=Math.min(src.height,q.top+g.px)-1)return fail('Fitted circle touches the boundary');
 const poly=Array.from({length:128},(_,j)=>{const a=2*Math.PI*j/128;return [c.x+c.r*Math.cos(a),c.y+c.r*Math.sin(a)]});
 const fitCaution=c.support<.75||c.contrast<6||offset>.3*r0;
 const warning=c.shapeFlag?'The circle may miss the edge. Check shape, neighbors and fitting range.':fitCaution?'Review the outer-edge fit':'';
 const ambiguity=rimAmbiguity(src,poly,c);
 const result=Object.freeze({method,poly,circle:c,fitCaution,ambiguity,needsReview:!!ambiguity,
  warning:[warning,ambiguity?.warning].filter(Boolean).join(', ')});
 if(!matchesCircle(result))return fail('Circle and displayed contour disagree');
 return result
}

function matchesCircle(m){
 const c=m?.circle,p=m?.poly;
 if(!(c&&c.r>0&&Number.isFinite(c.x+c.y+c.r)&&p?.length===128))return false;
 for(let j=0;j<128;j+=32){
  const a=p[j],angle=j*Math.PI/64;
  if(!a||!(Math.hypot(a[0]-c.x-c.r*Math.cos(angle),a[1]-c.y-c.r*Math.sin(angle))<1e-6))return false
 }
 return true
}
function diameter(g,m){if(m?.circle)return !m.invalid&&matchesCircle(m)?2*m.circle.r*g.um:null;return m&&m.poly&&m.poly.length>2&&!m.invalid?2*g.um*Math.sqrt((m.pixels||area(m.poly))/Math.PI):null}
function sourceWindow(q,g,i){
 // Use the same fixed source ROI for inference independently of final centering.
 if(q.align&&q.p.status!=='manual'){
  const f=g.frames[i],x=(q.p.x+.5)*f.s,y=(q.p.y+.5)*f.s;
  q={...q,x,y,left:rnd(x-g.px/2),top:rnd(y-g.px/2)}
 }
 return q
}
// Use a source-space analysis region independent of export settings.
function fittingWindow(src,q,g,i){
 const R=q.p.r*g.frames[i].s;
 const base=Math.ceil(1000/g.um-1e-7);
 const w=Math.min(src.width,src.height,6000,Math.max(base,Math.ceil(3.6*R+8)));
 const left=clamp(rnd(q.x-w/2),0,src.width-w),top=clamp(rnd(q.y-w/2),0,src.height-w);
 return {w,left,top}
}
function wouldClip(g,q,m){
 if(!m||m.invalid||!q||!m.poly?.length)return false;
 return m.poly.some(([x,y])=>x<=q.left||x>=q.left+g.px-1||y<=q.top||y>=q.top+g.px-1)
}
function fittedOuter(src,box,g,i){
 const seed=sourceWindow(box,g,i),roi=fittingWindow(src,seed,g,i);
 const result=measureOuter(src,{...seed,left:roi.left,top:roi.top},{px:roi.w,frames:g.frames},i);
 return {...result,analysisWindow:roi}
}
async function measure(src,q,g,i,scaleOverride=null){
 if(scaleOverride===null&&usingOuter())return fittedOuter(src,q,g,i);
 q=sourceWindow(q,g,i);
 const roi=fittingWindow(src,q,g,i),w=roi.w;
 q={...q,left:roi.left,top:roi.top};
 const margin=Math.min(q.x-q.left,q.y-q.top,w+q.left-q.x,w+q.top-q.y);
 if(!(margin>q.p.r*g.frames[i].s*.8+1))return {invalid:true,poly:[],method:'Image boundary',analysisWindow:roi,warning:'Target too close to the image boundary for reliable measurement.'};
 const c=mkCanvas(src,q,w);
 const rr=q.p.r*g.frames[i].s;
 const data=ctx(c).getImageData(0,0,w,w).data;
 c.width=1;
 const m=await brain({data,size:w,cx:q.x-q.left,cy:q.y-q.top,r0:rr,mag:scaleOverride??(+$('mag').value)});
 if(!m||!m.poly||m.poly.length<4||!(area(m.poly)>4))return {analysisWindow:roi,warning:m&&m.warning||'Segmentation failed. Trace manually.',invalid:true,poly:[],method:m&&/expected extent|overlap region/i.test(m.warning)?'StarDist QC rejection':'No StarDist detection'};
 const poly=m.poly.map(([x,y])=>[x+q.left,y+q.top]);
 const cropped=!!m.clipped||poly.some(([x,y])=>x<=.5||y<=.5||x>=src.width-.5||y>=src.height-.5||x<=q.left+.5||y<=q.top+.5||x>=q.left+w-.5||y>=q.top+w-.5);
 const ambiguity=cropped?null:rimAmbiguity(src,poly);
 return {poly,analysisWindow:roi,needsReview:!!ambiguity,ambiguity,pixels:m.pixels,overlapPixels:m.overlapPixels,
  maskRLE:m.maskRLE&&Object.fromEntries(Object.entries(m.maskRLE).map(([k,runs])=>[k,runs.map(([y,x,n])=>[y+q.top,x+q.left,n])])),prob:m.prob,roi:m.roi,offset:m.offset,method:'StarDist PDAC ×'+(scaleOverride??$('mag').value),warning:[m.warning,cropped&&!m.warning?'Contour touches the boundary':'',ambiguity?.warning].filter(Boolean).join(', '),invalid:cropped}
}
