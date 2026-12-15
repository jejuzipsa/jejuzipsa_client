import {readFile, writeFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import {gzipSync} from 'node:zlib';
const template = JSON.parse(await readFile(new URL('../infrastructure/backend.json', import.meta.url)));
const source=await readFile(new URL('../backend/portal.cjs',import.meta.url),'utf8');
// Conservative whitespace reduction for current inline CommonJS source; do not
// transform multiline string literals or line continuations. Preserve line breaks.
const lines=source.split(/\r?\n/).map(line=>line.trim()).filter(line=>line&&!line.startsWith('//'));
// Only join explicit semicolon-terminated lines followed by a statement keyword.
// Retain all other line breaks and avoid possible trailing line comments.
const compact=source.includes('`')||/\\\r?\n/.test(source)?source:lines.map((line,i)=>(
 i&&lines[i-1].endsWith(';')&&!lines[i-1].includes('//')&&/^(const |let |return\b|if\(|if \(|for\(|for \(|function |async function |throw\b)/.test(line)?'':i?'\n':''
)+line).join('');
new Script(compact,{filename:'portal.cjs'});
template.Resources.Handler.Properties.Code.ZipFile=compact;
// Explanatory source metadata is preserved in Git; omit only documentation
// from the generated deployment artifact to stay within the inline limit.
for(const resource of Object.values(template.Resources)){
 if(resource.Metadata?.['com.aws.cloudformation.Context']){
  delete resource.Metadata['com.aws.cloudformation.Context'];
  if(!Object.keys(resource.Metadata).length)delete resource.Metadata;
 }
}
delete template.Description;
for(const parameter of Object.values(template.Parameters||{}))delete parameter.Description;
for(const item of Object.values(template.Outputs||{}))delete item.Description;
let output=JSON.stringify(template);
if(Buffer.byteLength(output)>51200){
 // Only the checked-in, syntax-validated backend source is compressed.
 // No request/user data is executed; the generated artifact is deterministic.
 const packed=gzipSync(Buffer.from(compact)).toString('base64');
 const wrapper="new Function('require','module','exports',require('node:zlib').gunzipSync(Buffer.from("+JSON.stringify(packed)+",'base64')).toString('utf8'))(require,module,exports);";
 new Script(wrapper,{filename:'portal-packed.cjs'});
 template.Resources.Handler.Properties.Code.ZipFile=wrapper;
 output=JSON.stringify(template);
}
const bytes=Buffer.byteLength(output);
if(bytes>51200)throw Error('CloudFormation inline template exceeds 51200 bytes: '+bytes+'; use a private S3 deployment artifact.');
console.log('CloudFormation inline template: '+bytes+'/51200 bytes');
await writeFile(process.argv[2]||'backend.generated.json',output);
