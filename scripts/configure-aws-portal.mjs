import {readFile, writeFile} from 'node:fs/promises';

if (process.env.AWS_BACKEND_CONFIG) {
  const {apiOrigin, loginOrigin, clientId} = JSON.parse(process.env.AWS_BACKEND_CONFIG);
  if (!/^https:\/\/[a-z0-9]+\.execute-api\.ap-southeast-2\.amazonaws\.com$/.test(apiOrigin) ||
      !/^https:\/\/[a-z0-9-]+\.auth\.ap-southeast-2\.amazoncognito\.com$/.test(loginOrigin) ||
      !/^[a-z0-9]+$/.test(clientId)) throw Error('Invalid portal configuration');
  const target = new URL('../public/app.js', import.meta.url);
  const js = await readFile(target, 'utf8');
  const marker = 'const awsPortalConfig = null;';
  if (!js.includes(marker)) throw Error('Portal configuration marker missing');
  await writeFile(target, js.replace(marker, 'const awsPortalConfig = '+JSON.stringify({apiOrigin, loginOrigin, clientId})+';'));
}
