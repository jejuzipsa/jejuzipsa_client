import {readFile, writeFile} from 'node:fs/promises';
const template = JSON.parse(await readFile(new URL('../infrastructure/backend.json', import.meta.url)));
template.Resources.Handler.Properties.Code.ZipFile = await readFile(new URL('../backend/portal.cjs', import.meta.url), 'utf8');
await writeFile(process.argv[2] || 'backend.generated.json', JSON.stringify(template));
