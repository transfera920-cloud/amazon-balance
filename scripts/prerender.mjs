import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';

// 建置後把 React 渲染結果寫進 dist/index.html 的 #root，讓搜尋引擎不執行 JS 也能讀到內容
const root = fileURLToPath(new URL('..', import.meta.url));
const distIndex = path.join(root, 'dist', 'index.html');
if (!fs.existsSync(distIndex)) {
  throw new Error('prerender: 找不到 dist/index.html，請先執行 vite build');
}

const vite = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: {middlewareMode: true, hmr: false, watch: null},
  plugins: [react()],
});

let appHtml;
try {
  const {render} = await vite.ssrLoadModule('/src/entry-server.tsx');
  appHtml = render();
} finally {
  await vite.close();
}

const template = fs.readFileSync(distIndex, 'utf8');
const marker = '<div id="root"></div>';
if (!template.includes(marker)) {
  throw new Error(`prerender: dist/index.html 中找不到 ${marker}`);
}
const faqs = JSON.parse(fs.readFileSync(path.join(root,'src/data/faqs.json'),'utf8'));
const faqSchema = {'@context':'https://schema.org','@type':'FAQPage',mainEntity:faqs.map(f=>({'@type':'Question',name:f.q,acceptedAnswer:{'@type':'Answer',text:f.a}}))};
let html = template.replace(marker, () => `<div id="root">${appHtml}</div>`);
html = html.replace('</head>', () => `<script type="application/ld+json">${JSON.stringify(faqSchema)}</script></head>`);
const required=['登山行走技術','登山走路技巧','登山步伐','上坡怎麼走','下坡怎麼走','登山杖怎麼用','腳跟先著地、膝蓋微彎、重心在腳上方'];
for(const k of required){ if(!html.includes(k)) throw new Error('prerender 防呆: 缺關鍵句 '+k); }
if(faqs.length!==11) throw new Error('prerender 防呆: FAQ 不是 11 題');
for(const f of faqs){ const n=html.split(f.q).length-1; if(n<2) throw new Error('prerender 防呆: FAQ 未同時出現在可見與 schema '+f.q); }
if((html.match(/"@type":"FAQPage"/g)||[]).length!==1) throw new Error('prerender 防呆: FAQPage 不是恰好 1 處');
if((html.match(/常見問題/g)||[]).length!==1) throw new Error('prerender 防呆: 常見問題標題重複');
fs.writeFileSync(distIndex, html);
console.log(`prerender: 已注入 ${(appHtml.length / 1024).toFixed(1)} KB HTML 到 dist/index.html`);
