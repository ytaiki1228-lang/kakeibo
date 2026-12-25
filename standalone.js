/* Claudeの外（ホーム画面のアプリ）で動かすための部品。
   保存先: この端末のIndexedDB / 読み取り: 自分のGemini APIキー */
{
const DB='kakeibo',KEY='kakeibo-gemini-key',MODELS=['gemini-3.8-flash','gemini-3.5-flash-lite'];
const mem=new Map(),subs=new Set();let idb;
const ready=new Promise((ok,ng)=>{const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>q.result.createObjectStore('docs');q.onerror=()=>ng(q.error);q.onsuccess=()=>{idb=q.result;
  const c=idb.transaction('docs').objectStore('docs').openCursor();c.onerror=()=>ng(c.error);c.onsuccess=()=>{const r=c.result;if(r){mem.set(r.key,r.value);r.continue()}else ok()}}});
const tx=f=>new Promise((ok,ng)=>{const t=idb.transaction('docs','readwrite');f(t.objectStore('docs'));t.oncomplete=ok;t.onerror=t.onabort=()=>ng({code:t.error?.name==='QuotaExceededError'?'quota_exceeded':'unavailable'})});
const meta={fromCache:false,hasPendingWrites:false},snap=p=>({id:p.slice(p.lastIndexOf('/')+1),exists:mem.has(p),data:()=>mem.has(p)?structuredClone(mem.get(p)):undefined,metadata:meta});
let queued;const fire=()=>{if(!queued)queued=setTimeout(()=>{queued=0;subs.forEach(f=>f())})};
const sub=(get,f)=>{const g=()=>f(get());subs.add(g);setTimeout(g);return()=>subs.delete(g)};
const doc=p=>({id:p.slice(p.lastIndexOf('/')+1),get:async()=>snap(p),set:async d=>{d=JSON.parse(JSON.stringify(d));await tx(s=>s.put(d,p));mem.set(p,d);fire()},delete:async()=>{await tx(s=>s.delete(p));mem.delete(p);fire()},onSnapshot:f=>sub(()=>snap(p),f)});
const collection=p=>{const get=()=>{const docs=[];for(const k of mem.keys())if(k.startsWith(p+'/')&&!k.slice(p.length+1).includes('/'))docs.push(snap(k));return{docs,size:docs.length,empty:!docs.length,metadata:meta}};const q={doc:i=>doc(p+'/'+i),limit:()=>q,get:async()=>get(),onSnapshot:f=>sub(get,f)};return q};

const key=()=>{try{return localStorage.getItem(KEY)||''}catch{return''}};
const b64=b=>new Promise((ok,ng)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=ng;r.readAsDataURL(b)});
async function json(prompt,o={}){
  if(!key())throw{code:'no_key'};if(!navigator.onLine)throw{code:'offline'};
  const parts=[{text:prompt}];for(const b of o.images||[])parts.push({inline_data:{mime_type:'image/jpeg',data:await b64(b)}});
  let last;for(const m of o.modelTier==='quick'?[...MODELS].reverse():MODELS){let r;
    try{r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key()},body:JSON.stringify({contents:[{role:'user',parts}],generationConfig:{responseMimeType:'application/json'}})})}catch{throw{code:'offline'}}
    if(r.ok){const j=await r.json(),t=(j.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('').replace(/^\s*```(?:json)?|```\s*$/g,'');try{return JSON.parse(t)}catch{throw{code:'invalid_json'}}}
    const e=await r.text().catch(()=>'');last=r.status;
    if(r.status===401||r.status===403||(r.status===400&&/API.?KEY/i.test(e)))throw{code:'bad_key'};
    if(![404,429,500,503].includes(r.status))throw{code:'upstream_error'}}
  throw{code:last===429?'rate_limited':'upstream_error'}}
const sample=async()=>{throw{code:'capability_removed'}};sample.json=json;sample.limits=async()=>({images:{maxCount:5}});

const downloads={save:async({filename,data})=>{const b=data instanceof Blob?data:new Blob([data]),f=new File([b],filename,{type:b.type});
  if(/iPhone|iPad|Android/.test(navigator.userAgent)&&navigator.canShare?.({files:[f]}))return navigator.share({files:[f]});
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}};
const user={id:async()=>'me'};
window.claude={use:async n=>{if(n==='sample')return sample;if(n==='downloads')return downloads;if(n==='user')return user;if(n==='db'){await ready;return{doc,collection}}return null}};

/* 設定画面とバックアップ */
window.kakeibo={key,setKey(v){try{v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY);return true}catch{return false}},
  dump:()=>JSON.stringify({app:'kakeibo',version:1,docs:Object.fromEntries(mem)}),
  async restore(o){const ok=Object.entries(o.docs||{}).filter(([k,v])=>/^data\/users\/me\/(settings|m\d{4}-\d\d\/tx\/[\w\-.~:@+]+)$/.test(k)&&v&&typeof v==='object');await tx(s=>ok.forEach(([k,v])=>s.put(v,k)));ok.forEach(([k,v])=>mem.set(k,v));fire();return ok.filter(([k])=>k.includes('/tx/')).length}};
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator&&location.protocol==='https:'||location.hostname==='localhost')navigator.serviceWorker?.register('./sw.js').catch(()=>{});
}
