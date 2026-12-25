import {readFile,writeFile} from 'node:fs/promises';
const publicDir=new URL('../public/',import.meta.url);
const index=await readFile(new URL('portal-shell.html',import.meta.url),'utf8');
const preview=await readFile(new URL('test-page-shell.html',import.meta.url),'utf8');
const script=/<script src="(\.\/app\.js\?v=[^"]+)" defer><\/script>/;
const authScript=index.match(script)?.[1];
if(!authScript||!index.includes('<body>')||!index.includes('</head>')||!index.includes('</body>'))throw Error('Portal HTML layout changed; review test page generator');
// Start the two fonts and hero before blocking stylesheets; font preloads need anonymous CORS.
const criticalPreloads=[
 '<link rel="preload" as="image" href="/test-page-hero.webp" fetchpriority="high">',
 '<link rel="preload" as="font" type="font/woff2" href="/assets/fonts/JejuHallasan-Regular.woff2" crossorigin>',
 '<link rel="preload" as="font" type="font/woff2" href="/assets/fonts/JejuGothic-Regular.woff2" crossorigin>',
 '<link rel="preload" as="image" href="/test-page-management.webp?v=2">',
 '<link rel="preload" as="image" href="/test-page-cleaning.webp?v=3">',
 '<link rel="preload" as="image" href="/test-page-property.webp?v=2">'
].join('');
const output=index.replace('<title>제주집사 | 건물주 전용 관리 서비스</title>','<title>제주집사 | 위탁관리 · 청소관리 · 시설물관리</title>')
 .replace('<link rel="stylesheet"',criticalPreloads+'<link rel="stylesheet"')
 .replace('</head>','<link rel="stylesheet" href="/test-page.css?v=14-cleaning-photo-quality"></head>')
 .replace('<body>','<body class="jz-preview-mode">'+preview.replace('AUTH_SCRIPT_URL',authScript))
 .replace(script,'<script src="/test-page.js?v=12-first-paint" defer></script>');
// The public root and legacy test URL are the same generated application.
for(const page of ['index.html','test_page']){
 if(process.argv.includes('--check')){
  if(output!==await readFile(new URL(page,publicDir),'utf8'))throw Error('Run node scripts/build-test-page.mjs to regenerate '+page);
 }else await writeFile(new URL(page,publicDir),output);
}
