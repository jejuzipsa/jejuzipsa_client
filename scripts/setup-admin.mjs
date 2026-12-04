// Local interactive bootstrap helper. Never commit output or password.
import {randomBytes,scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import {createInterface} from 'node:readline';
import {Writable} from 'node:stream';
if(!process.stdin.isTTY)throw Error('Run in an interactive terminal.');
let muted=false;
const output=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk,encoding);callback();}});
const rl=createInterface({input:process.stdin,output,terminal:true});
const ask=label=>new Promise(resolve=>rl.question(label,resolve));
try{
  process.stdout.write('초기 관리자 비밀번호 (입력 내용 숨김): ');
  muted=true;const p=await ask('');muted=false;process.stdout.write('\n');
  if(p.length<8||p.length>256)throw Error('8~256 characters required for temporary bootstrap.');
  const salt=randomBytes(16),hash=await promisify(scrypt)(p,salt,32,{N:131072,r:8,p:1,maxmem:160*1024*1024});
  console.log('JZ_ADMIN_PASSWORD_HASH='+['scrypt-v1',salt.toString('base64url'),hash.toString('base64url')].join('$'));
  console.log('위 값은 Vercel Sensitive 환경변수에만 저장. 실제 운영 전 긴 새 비밀번호 및 MFA 적용.');
}finally{rl.close();}
