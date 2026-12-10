import {readFile, writeFile} from 'node:fs/promises';
import {Script} from 'node:vm';
const template = JSON.parse(await readFile(new URL('../infrastructure/backend.json', import.meta.url)));
const source=await readFile(new URL('../backend/portal.cjs',import.meta.url),'utf8');
// Conservative whitespace reduction for current inline CommonJS source; do not
// transform multiline string literals or line continuations. Preserve line breaks.
const compact=source.includes('`')||/\\\r?\n/.test(source)?source:source.split(/\r?\n/).map(line=>line.trim()).filter(line=>line&&!line.startsWith('//')).join('\n');
new Script(compact,{filename:'portal.cjs'});
template.Resources.Handler.Properties.Code.ZipFile=compact;
const output=JSON.stringify(template),bytes=Buffer.byteLength(output);
if(bytes>51200)throw Error('CloudFormation inline template exceeds 51200 bytes: '+bytes+'; use a private S3 deployment artifact.');
console.log('CloudFormation inline template: '+bytes+'/51200 bytes');
await writeFile(process.argv[2]||'backend.generated.json',output);
