import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pages=['index.html','app-guide.html','interactive-demo.html','intro-demo.html','rhythm-tour.html','musescore-guide.html'];
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const base='https://example.test/sheet_music_converter/';

test('all internal links, CSS/JS assets and fragment anchors resolve',()=>{
 for(const page of pages){
  const source=read(page);
  const urls=[...source.matchAll(/\b(?:href|src)="([^"]+)"/g)].map(x=>x[1]);
  for(const raw of urls){
   if(raw.startsWith('data:')||raw.startsWith('javascript:'))continue;
   const u=new URL(raw,new URL(page,base));
   if(u.origin!==new URL(base).origin)continue;
   const file=u.pathname.slice('/sheet_music_converter/'.length)||'index.html';
   assert.ok(u.pathname.startsWith('/sheet_music_converter/'),`${page}: URL escapes website: ${raw}`);
   const generatedLogo=(file==='assets/logo-transparent-hd.png' && fs.existsSync(path.join(root,'packaging/assets/logo_transparent.png')));
   assert.ok(fs.existsSync(path.join(root,file)) || fs.existsSync(path.join(root,'_site',file)) || generatedLogo,`${page}: missing file in source and published site: ${raw}`);
   if(u.hash){
    const target=decodeURIComponent(u.hash.slice(1));
    const html=read(file);
    const dynamicChapter=(file==='interactive-demo.html' && /^unit-[1-9]$/.test(target) && read('assets/scroll-guide.js').includes("section.id='unit-'+(chapterNo+1)"));
    assert.ok(html.includes('id="'+target+'"')||html.includes("id='"+target+"'")||dynamicChapter,`${page}: missing fragment: ${raw}`);
   }
  }
 }
});
test('homepage follows the learning journey and matches six-step manual',()=>{
 const home=read('index.html');
 const ordered=['id="how"','id="getting-started"','id="app-walkthrough"','id="interactive-tour"','id="download"','id="musescore"'];
 let last=0;
 for(const k of ordered){const i=home.indexOf(k);assert.ok(i>last,`Homepage order incorrect: ${k}`);last=i;}
 assert.match(home,/<h2>六個步驟，從掃描到可編輯樂譜/);
 const workflow=home.slice(home.indexOf('id="how"'),home.indexOf('id="getting-started"'));
 assert.equal((workflow.match(/class="workflow-number"/g)||[]).length,6);
 for(const url of ['app-guide.html','interactive-demo.html','musescore-guide.html']){
  assert.ok(home.includes('href="./'+url+'"'),`Missing homepage path to ${url}`);
 }
});
test('desktop and mobile navigation lead to one complete course',()=>{
 const home=read('index.html');
 const mobile=home.match(/<nav class="mobile-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||'';
 for(const page of ['interactive-demo.html','app-guide.html','musescore-guide.html']){
  assert.ok(mobile.includes('href="./'+page+'"'),`Missing mobile navigation: ${page}`);
 }
});
test('original workstation is reused in nine hands-free scrolling chapter demos',()=>{
 const demo=read('interactive-demo.html');
 const engine=read('assets/scroll-guide.js');
 const manual=read('app-guide.html');
 const home=read('index.html');
 assert.match(demo,/id="sg-chapters"/);
 assert.match(demo,/id="sg-navigation"/);
 assert.match(demo,/assets\\/scroll-guide\\.js/);
 assert.match(demo,/assets\\/scroll-guide\\.css/);
 assert.doesNotMatch(demo,/data-mode="practice"|data-course-frame|data-rt-mode="free"/);
 assert.match(read('intro-demo.html'),/id="pss-interactive"/);
 assert.match(read('intro-demo.html'),/class="demo-shell"/);
 assert.match(engine,/intro-demo\\.html\\?embed=1&watch=1&stage=0/);
 assert.match(engine,/rhythm-tour\\.html\\?embed=1&watch=1&chapter=edit/);
 assert.match(engine,/IntersectionObserver/);
 assert.match(engine,/pss-demo-play/);
 assert.match(engine,/pss-demo-pause/);
 assert.match(engine,/section\\.id=id/);
 assert.match(home,/每項功能都有自己的動畫/);
 assert.match(manual,/動畫操作手冊/);
 assert.match(read('musescore-guide.html'),/自動循環動畫操作手冊/);
 assert.match(read('rhythm-tour.html'),/interactive-demo\\.html#unit-5/);
 assert.match(manual,/href="\\.\\/musescore-guide\\.html"/);
});
test('Windows release remains discoverable without access to GitHub API',()=>{
 const home=read('index.html'),js=read('assets/site.js');
 assert.match(home,/id="windows-download-link"/);
 assert.match(home,/id="download-link"/);
 assert.match(js,/const existing=document\.getElementById\('windows-download-link'\)/);
});
test('embedded guide does not contain literal escaped newline in CSS',()=>{
 const manual=read('app-guide.html');
 assert.doesNotMatch(manual,/\\n<\/style>/);
});
