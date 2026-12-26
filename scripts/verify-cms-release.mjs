import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

// Read-only checks. No credentials, redirects, response bodies or customer data in logs.
export async function verifyCmsRelease(site, request=fetch) {
 const base=new URL(site);
 if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('Expected HTTPS website origin');
 const signal=AbortSignal.timeout(8000);
 const get=path=>request(new URL(path,base),{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal});
 const content=await get('/api/session/homepage-content');
 if(content.status!==200||!content.headers.get('content-type')?.includes('application/json')||!content.headers.get('cache-control')?.includes('no-store'))throw Error('Published CMS API not ready');
 const data=await content.json();
 if(!data||Object.keys(data).length!==2||!Object.hasOwn(data,'content')||!Number.isSafeInteger(data.version)||data.version<0||
   (data.version===0?data.content!==null:(!data.content||typeof data.content!=='object'||Array.isArray(data.content))))throw Error('Unexpected public CMS response shape');
 for(const path of ['/api/session/homepage-cms','/api/session/construction','/api/session']){
  const res=await get(path);
  if(res.status!==401)throw Error('Unauthenticated API did not return 401: '+path);
 }
 const missing=await get('/api/session/homepage-media/not-a-valid-id');
 if(missing.status!==404)throw Error('Public media lookup not ready');
 const root=await get('/');
 const csp=root.headers.get('content-security-policy')||'';
 const directives=new Map(csp.split(';').map(x=>x.trim().split(/\s+/)).filter(x=>x[0]).map(([key,...values])=>[key,values]));
 if(root.status!==200||!directives.get('frame-src')?.includes('https://www.youtube-nocookie.com')||
    directives.get('frame-ancestors')?.join(' ')!=="'none'"||
    root.headers.get('x-frame-options')?.toUpperCase()!=='DENY')throw Error('Website infrastructure security headers not ready');
 await root.body?.cancel();
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const site=process.env.SITE_URL;
 if(!site)throw Error('SITE_URL is required');
 // Backend and website workflows have independent queues. Wait briefly, then fail before upload.
 for(let attempt=1;attempt<=18;attempt++){
  try{await verifyCmsRelease(site);console.log('CMS API, anonymous access boundary and website security headers verified.');break;}
  catch{console.log('CMS release preflight not ready ('+attempt+'/18).');if(attempt===18){console.error('Release blocked before upload. Verify backend and website infrastructure deployment, then rerun.');process.exitCode=1;break;}await sleep(10000);}
 }
}
