import {readFile,writeFile} from 'node:fs/promises';
const publicDir=new URL('../public/',import.meta.url);
const index=await readFile(new URL('portal-shell.html',import.meta.url),'utf8');
const preview=await readFile(new URL('test-page-shell.html',import.meta.url),'utf8');
const script=/<script src="(\.\/app\.js\?v=[^"]+)" defer><\/script>/;
const authScript=index.match(script)?.[1];
if(!authScript||!index.includes('<body>')||!index.includes('</head>')||!index.includes('</body>'))throw Error('Portal HTML layout changed; review test page generator');
const output=index.replace('<title>제주집사 | 건물주 전용 관리 서비스</title>','<title>제주집사 | 위탁관리 · 청소관리 · 시설물관리</title>')
 .replace('</head>','<link rel="preload" as="image" href="/test-page-hero.webp" fetchpriority="high"><link rel="stylesheet" href="/test-page.css?v=11-immersive-landing"></head>')
 .replace('<body>','<body class="jz-preview-mode">'+preview.replace('AUTH_SCRIPT_URL',authScript))
 .replace(script,'<script src="/test-page.js?v=10-cleaning-labels" defer></script>');
// The public root and legacy test URL are the same generated application.
for(const page of ['index.html','test_page']){
 if(process.argv.includes('--check')){
  if(output!==await readFile(new URL(page,publicDir),'utf8'))throw Error('Run node scripts/build-test-page.mjs to regenerate '+page);
 }else await writeFile(new URL(page,publicDir),output);
}
