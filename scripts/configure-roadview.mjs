import {readFile,writeFile} from 'node:fs/promises';
const key=process.env.KAKAO_MAP_JS_KEY?.trim();
if(key){
  if(!/^[a-f0-9]{32}$/i.test(key))throw Error('Invalid Kakao JavaScript key format');
  const path=new URL('../public/roadview-config.js',import.meta.url);
  const original=await readFile(path,'utf8');
  if(!original.includes('window.jejuRoadviewKey = null;'))throw Error('Roadview config marker missing');
  await writeFile(path,original.replace('window.jejuRoadviewKey = null;','window.jejuRoadviewKey = '+JSON.stringify(key)+';'));
}
