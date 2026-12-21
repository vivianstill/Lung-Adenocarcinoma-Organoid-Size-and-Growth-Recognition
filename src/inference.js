const brain=(()=>{
 const pool=[],jobs=[];let runtime=null,model=null,url=null,failure='';
 function bytes(key){
  const s=atob(document.getElementById(key).textContent.trim()),b=new Uint8Array(s.length);
  for(let i=0;i<b.length;i++)b[i]=s.charCodeAt(i);
  return b
 }
 function drain(){
  if(failure){while(jobs.length)jobs.shift().reject(Error(failure));return}
  for(let w of pool)if(w.idle&&jobs.length){
   w.idle=false;w.job=jobs.shift();const {args}=w.job;w.postMessage(args,[args.data.buffer])
  }
 }
 function addWorker(){
  const worker=new Worker(url);pool.push(worker);
  worker.onerror=e=>fail(e.message||'Unable to load the inference engine locally.');
  function fail(s){
   failure='StarDist failed to load or run. Try a current 64-bit version of Edge or Chrome. '+s;
   for(let a of pool){if(a.job)a.job.reject(Error(failure));a.terminate()}
   drain()
  }
  worker.onmessage=({data})=>{
   if(data.error){fail(data.error);return}
   if(!data.ready){worker.job.resolve(data);worker.job=null}
   worker.idle=true;drain()
  };
  worker.postMessage({setup:true,model,wasm:runtime})
 }
 return function infer(args){
  if(!url){
   url=URL.createObjectURL(new Blob([document.getElementById('workerCode').textContent],{type:'text/javascript'}));
   model=bytes('network');runtime=bytes('runtime');
   addWorker();
  }
  if(pool.length<2&&!failure&&(navigator.hardwareConcurrency||2)>=4&&pool.every(w=>!w.idle)&&(pool.some(w=>w.job)||jobs.length))addWorker();
  return new Promise((resolve,reject)=>{jobs.push({args,resolve,reject});drain()})
 }
})();
