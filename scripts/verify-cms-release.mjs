import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const exec=promisify(execFile);
class CheckError extends Error {}

// Use the same HTTPS transport as the existing AWS website publisher; no redirect or credential use.
export async function curlRequest(url,options={},run=exec){
 if(url.protocol!=='https:'||url.username||url.password||options.method!=='GET')throw new CheckError('Invalid HTTPS request');
 const dir=await mkdtemp(join(tmpdir(),'jz-release-'));
 try{
  const headersFile=join(dir,'headers'),bodyFile=join(dir,'body');
  const {stdout}=await run('curl',['--disable','--silent','--show-error','--proto','=https','--max-time','12','--max-filesize','2097152','--header','Cache-Control: no-cache','--dump-header',headersFile,'--output',bodyFile,'--write-out','%{http_code}',url.href],{timeout:14000});
  const status=Number(stdout);
  if(!Number.isInteger(status)||status<200||status>599||status>=300&&status<400)throw new CheckError('HTTPS response status invalid or redirected');
  const blocks=(await readFile(headersFile,'utf8')).split(/\r?\n\r?\n/).filter(x=>/^HTTP\//.test(x));
  const final=blocks.at(-1);
  if(!final||Number(final.split(/\s+/)[1])!==status)throw new CheckError('HTTPS headers unavailable');
  const headers=new Headers();
  for(const line of final.split(/\r?\n/).slice(1)){const i=line.indexOf(':');if(i>0)headers.append(line.slice(0,i),line.slice(i+1).trim());}
  return new Response(status===204||status===205?null:await readFile(bodyFile),{status,headers});
 }catch(e){if(e instanceof CheckError)throw e;throw new CheckError('HTTPS transport failed');}
 finally{await rm(dir,{recursive:true,force:true});}
}

// The legacy portal uses its configured API Gateway origin, not CloudFront /api/session/*.
export async function verifyLegacySession(apiOrigin,request=fetch){
 if(typeof apiOrigin!=='string'||!/^https:\/\/[a-z0-9]+\.execute-api\.ap-southeast-2\.amazonaws\.com$/.test(apiOrigin))throw new CheckError('Invalid portal API origin');
 const res=await request(new URL('/api/session',apiOrigin),{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});
 if(res.status!==401)throw new CheckError('Legacy portal unauthenticated API did not return 401');
 await res.body?.cancel();
}


// Read-only checks. No credentials, redirects, response bodies or customer data in logs.
export async function verifyCmsRelease(site, request=fetch) {
 const base=new URL(site);
 if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw new CheckError('Expected HTTPS website origin');
 const get=path=>request(new URL(path,base),{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});
 const content=await get('/api/session/homepage-content');
 if(content.status!==200||!content.headers.get('content-type')?.includes('application/json')||!content.headers.get('cache-control')?.includes('no-store'))throw new CheckError('Published CMS API not ready');
 if(content.headers.get('x-jz-catalog-pricing')!=='tiers-v1')throw new CheckError('Pricing tiers backend not ready');
 const data=await content.json();
 if(!data||Object.keys(data).length!==2||!Object.hasOwn(data,'content')||!Number.isSafeInteger(data.version)||data.version<0||
   (data.version===0?data.content!==null:(!data.content||typeof data.content!=='object'||Array.isArray(data.content))))throw new CheckError('Unexpected public CMS response shape');
 for(const path of ['/api/session/homepage-cms','/api/session/construction']){
  const res=await get(path);
  if(res.status!==401)throw new CheckError('Unauthenticated API did not return 401: '+path);
 }
 const missing=await get('/api/session/homepage-media/not-a-valid-id');
 if(missing.status!==404)throw new CheckError('Public media lookup not ready');
 const root=await get('/');
 const csp=root.headers.get('content-security-policy')||'';
 const directives=new Map(csp.split(';').map(x=>x.trim().split(/\s+/)).filter(x=>x[0]).map(([key,...values])=>[key,values]));
 if(root.status!==200||!directives.get('frame-src')?.includes('https://www.youtube-nocookie.com')||
    directives.get('frame-ancestors')?.join(' ')!=="'none'"||
    root.headers.get('x-frame-options')?.toUpperCase()!=='DENY')throw new CheckError('Website infrastructure security headers not ready');
 await root.body?.cancel();
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const site=process.env.SITE_URL;
 if(!site)throw new CheckError('SITE_URL is required');
 const apiOrigin=JSON.parse(process.env.AWS_BACKEND_CONFIG||'{}').apiOrigin;
 // Backend and website workflows have independent queues. Wait briefly, then fail before upload.
 for(let attempt=1;attempt<=18;attempt++){
  try{await verifyLegacySession(apiOrigin,curlRequest);await verifyCmsRelease(site,curlRequest);console.log('CMS API, anonymous access boundary and website security headers verified.');break;}
  catch(e){console.log('CMS release preflight not ready ('+attempt+'/18): '+(e instanceof CheckError?e.message:'response validation failed'));if(attempt===18){console.error('Release blocked before upload. Verify backend and website infrastructure deployment, then rerun.');process.exitCode=1;break;}await sleep(10000);}
 }
}
