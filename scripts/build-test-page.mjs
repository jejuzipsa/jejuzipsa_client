import {readFile,writeFile} from 'node:fs/promises';
const publicDir=new URL('../public/',import.meta.url);
const index=await readFile(new URL('index.html',publicDir),'utf8');
const preview=await readFile(new URL('test-page-shell.html',import.meta.url),'utf8');
const script=/<script src="(\.\/app\.js\?v=[^"]+)" defer><\/script>/;
const authScript=index.match(script)?.[1];
if(!authScript||!index.includes('<body>')||!index.includes('</head>')||!index.includes('</body>'))throw Error('Portal HTML layout changed; review test page generator');
const output=index.replace('<title>제주집사 | 건물주 전용 관리 서비스</title>','<title>제주집사 | 홈페이지 테스트</title>')
 .replace('</head>','<link rel="preload" as="image" href="/test-page-hero.webp" fetchpriority="high"><link rel="stylesheet" href="/test-page.css?v=10-immersive-landing"></head>')
 .replace('<body>','<body class="jz-preview-mode">'+preview.replace('AUTH_SCRIPT_URL',authScript))
 .replace(script,'<script src="/test-page.js?v=8-immersive-landing" defer></script>');
if(process.argv.includes('--check')){
 if(output!==await readFile(new URL('test_page',publicDir),'utf8'))throw Error('Run node scripts/build-test-page.mjs to regenerate test page');
}else await writeFile(new URL('test_page',publicDir),output);
