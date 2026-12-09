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
    const dynamicChapter=(file==='interactive-demo.html' && /^unit-[1-9]$/.test(target) && read('assets/scroll-guide.js').includes("group.id='unit-'+unitNumber(chapterIndex)"));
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
test('single original workstation and nested action navigation replace 24 stacked tutorial frames',()=>{
 const demo=read('interactive-demo.html');
 const engine=read('assets/scroll-guide.js');
 const manual=read('app-guide.html');
 const home=read('index.html');
 for(const token of ['id="sg-chapters"','id="sg-navigation"','assets/scroll-guide.js','assets/scroll-guide.css']){
  assert.ok(demo.includes(token),'Guide missing '+token);
 }
 assert.ok(!demo.includes('data-mode="practice"'));
 assert.ok(!demo.includes('data-course-frame'));
 assert.ok(read('intro-demo.html').includes('id="pss-interactive"'));
 assert.ok(read('intro-demo.html').includes('class="demo-shell"'));
 assert.ok(engine.includes('intro-demo.html?embed=1&watch=1&stage=0'));
 assert.ok(engine.includes('rhythm-tour.html?embed=1&watch=1&chapter=edit'));
 assert.ok(engine.includes('id') || engine.includes('group.id'));
 assert.ok(demo.includes('id="sg-active-frame"'));
 assert.ok(demo.includes('id="sg-previous"'));
 assert.ok(demo.includes('id="sg-next"'));
 assert.ok(engine.includes('groups.push({head,panel,actions})'));
 assert.ok(engine.includes('frame.removeAttribute(\'src\')'));
 assert.ok(engine.includes('pss-demo-play'));
 assert.ok(engine.includes('pss-demo-pause'));
 assert.ok(engine.includes("group.id='unit-'+unitNumber(chapterIndex)"));
 assert.ok(engine.includes('operations[group]'));
 assert.ok(engine.includes("url.searchParams.set('action',scene.action)"));
 assert.ok(home.includes('左側直接選擇章節與操作'));
 assert.ok(manual.includes('八章 16 項功能'));
 assert.ok(home.includes('不用從頭重播整章'));
 assert.ok(manual.includes('動畫操作手冊'));
 assert.ok(read('musescore-guide.html').includes('自動循環動畫操作手冊'));
 assert.ok(read('rhythm-tour.html').includes('interactive-demo.html#unit-5'));
 assert.ok(manual.includes('href="./musescore-guide.html"'));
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

test('MuseScore editorial guide identifies the third-party app and keeps existing lessons',()=>{
 const s=read('musescore-guide.html');
 const hero=s.slice(s.indexOf('<section class="guide-hero">'),s.indexOf('<div class="container guide-main">'));
 assert.match(hero,/assets\/musescore-studio-icon\.webp/);assert.doesNotMatch(hero,/logo-transparent\.webp/);
 assert.match(hero,/musescore\.org\/themes\/musescore_theme\/images\/frontpage\/laptop/);
 assert.match(hero,/非 MuseScore 官方網站或合作頁面/);
 for(const id of ['install','import','export','choir','faq'])assert.ok(s.includes('id="'+id+'"'));
 assert.match(s,/素材來源與聲明/);assert.match(s,/github\.com\/musescore\/MuseScore/);
 const icon=fs.readFileSync(path.join(root,'assets/musescore-studio-icon.webp'));assert.equal(icon.toString('ascii',0,4),'RIFF');assert.equal(icon.toString('ascii',8,12),'WEBP');
 assert.match(read('.github/workflows/pages.yml'),/cp assets\/logo-square\.webp assets\/logo-transparent\.webp assets\/musescore-studio-icon\.webp _site\/assets\//);
});

test('MuseScore lesson cards use consistent responsive columns without nested install card',()=>{
 const s=read('musescore-guide.html');
 const section=id=>s.slice(s.indexOf('id="'+id+'"'),s.indexOf('</section>',s.indexOf('id="'+id+'"')));
 for(const id of ['install','import','export']){
  const html=section(id);
  assert.equal((html.match(/class="lesson-grid lesson-grid--steps"/g)||[]).length,1);
  assert.equal((html.match(/class="pill-illustration"/g)||[]).length,3);
 }
 const install=section('install');
 assert.doesNotMatch(install,/class="practice-card"|grid-template-columns:/);
 assert.match(install,/class="lesson-grid lesson-grid--platforms"/);
 assert.match(install,/class="ms-install-actions"/);
 assert.match(s,/\.lesson-card\{display:flex;flex-direction:column/);
 assert.match(s,/\.lesson-grid--steps \.lesson-card p\{flex:1\}/);
 assert.match(s,/grid-template-rows:subgrid;grid-row:span 4/);
 assert.match(s,/\.lesson-grid--steps\{grid-template-columns:minmax\(0,1fr\)/);
 assert.match(s,/\.lesson-grid--platforms\{grid-template-columns:minmax\(0,1fr\)/);
});
