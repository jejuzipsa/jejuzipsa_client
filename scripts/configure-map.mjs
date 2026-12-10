import {readFile,writeFile} from 'node:fs/promises';
const key=process.env.NGII_MAP_KEY?.trim();
if(key){
 if(!/^[A-Za-z0-9_-]{10,128}$/.test(key))throw Error('Invalid NGII key format');
 const path=new URL('../public/map-config.js',import.meta.url);
 const original=await readFile(path,'utf8');
 const marker='window.jejuNgiiKey = null;';
 if(!original.includes(marker))throw Error('Map config marker missing');
 await writeFile(path,original.replace(marker,'window.jejuNgiiKey = '+JSON.stringify(key)+';'));
}
