import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';

const html=fs.readFileSync(new URL('../interactive-demo.html',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('../assets/scroll-guide.js',import.meta.url),'utf8');
const intro=fs.readFileSync(new URL('../intro-demo.html',import.meta.url),'utf8');
const rhythm=fs.readFileSync(new URL('../rhythm-tour.html',import.meta.url),'utf8');
const rhythmJs=fs.readFileSync(new URL('../assets/rhythm-tour.js',import.meta.url),'utf8');

function setup(hash=''){
 const dom=new JSDOM(html,{url:'https://example.test/interactive-demo.html'+hash,runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.eval(js);
 const d=w.document;
 const frame=d.getElementById('sg-active-frame');
 function ready(){
  w.dispatchEvent(new w.MessageEvent('message',{origin:w.location.origin,source:frame.contentWindow,data:{type:'pss-demo-ready'}}));
 }
 return {w,d,frame,ready,close:()=>w.close()};
}

test('original simulation workstations remain unchanged',()=>{
 assert.match(intro,/id="pss-interactive"/);
 assert.match(intro,/data-cursor/);
 assert.match(rhythm,/id="rhythm-tour"/);
 assert.match(rhythm,/data-rt-roll/);
 assert.match(rhythm,/data-rt-pointer/);
 assert.match(rhythmJs,/drag-pitch/);
});

test('8 chapter headings, 6 direct lessons and 10 nested lessons control a SINGLE original App frame',()=>{
 const x=setup();
 try{
  assert.equal(x.d.querySelectorAll('.sg-nav-chapter').length,8);
  assert.equal(x.d.querySelectorAll('.sg-nav-action').length,10);
  assert.equal(x.d.querySelectorAll('.sg-nav-direct').length,6);
  assert.equal(x.d.querySelectorAll('[data-lesson-key]').length,16);
  assert.equal(x.d.querySelectorAll('.sg-nav-chevron').length,2);
  assert.equal(x.d.querySelectorAll('.sg-nav-actions').length,2);
  assert.equal(x.d.querySelectorAll('#sg-navigation .sg-nav-group').length,8);
  assert.equal(x.d.querySelectorAll('iframe').length,1);
  assert.equal(x.d.querySelectorAll('.sg-native-card,.sg-feature,.sg-demo-window').length,0);
  assert.equal(x.d.querySelectorAll('input,select,textarea').length,0);
  assert.match(x.frame.src,/intro-demo\.html.*stage=0.*through=1/);
  assert.match(x.d.getElementById('sg-current-title').textContent,/建立專案/);
  assert.equal(x.d.querySelector('.sg-nav-direct.is-active').dataset.action,'full');
  assert.equal(x.d.querySelector('.sg-nav-direct.is-active').getAttribute('aria-current'),'step');
  assert.equal(x.d.querySelectorAll('.sg-nav-actions:not([hidden])').length,0);
 }finally{x.close()}
});

test('clicking a specific operation jumps straight to the corresponding isolated animation',()=>{
 const x=setup();
 try{
  const pitch=x.d.querySelector('[data-lesson-key="demo-6-drag-pitch"]');
  pitch.click();
  assert.match(x.frame.src,/rhythm-tour\.html.*chapter=edit.*action=drag-pitch/);
  assert.equal(x.d.getElementById('sg-current-title').textContent,'拖曳修改音高');
  assert.equal(x.d.querySelectorAll('.sg-nav-action.is-active').length,1);
  assert.equal(x.d.querySelector('.sg-nav-action.is-active'),pitch);
  assert.equal(x.d.querySelectorAll('.sg-nav-actions:not([hidden])').length,1);
  assert.equal(x.w.location.hash,'#demo-6-drag-pitch');
  x.d.querySelector('[data-lesson-key="demo-6-input-start"]').click();
  assert.match(x.frame.src,/action=input-start/);
  assert.equal(x.d.querySelectorAll('iframe').length,1);
  assert.equal(x.d.getElementById('sg-current-title').textContent,'右側欄位輸入起始拍');
 }finally{x.close()}
});

test('chapter buttons and old #unit-N links go to the first demo in that chapter',()=>{
 const x=setup('#unit-7');
 try{
  assert.match(x.frame.src,/chapter=advanced.*action=add/);
  assert.equal(x.d.querySelector('.sg-nav-chapter.is-active').getAttribute('aria-expanded'),'true');
  x.d.querySelectorAll('.sg-nav-chapter')[4].click();
  assert.match(x.frame.src,/chapter=edit.*action=drag-pitch/);
  x.w.location.hash='#unit-9';
  x.w.dispatchEvent(new x.w.Event('hashchange'));
  assert.match(x.frame.src,/chapter=export.*action=diagnostics/);
 }finally{x.close()}
});

test('direct links to single operations load immediately without watching previous steps',()=>{
 const x=setup('#demo-6-input-duration');
 try{
  assert.match(x.frame.src,/chapter=edit.*action=input-duration/);
  assert.equal(x.d.getElementById('sg-current-title').textContent,'右側欄位輸入時值');
  assert.equal(x.d.querySelectorAll('.sg-nav-action.is-active').length,1);
  assert.equal(x.d.querySelectorAll('iframe').length,1);
 }finally{x.close()}
});

test('previous next controls navigate all 16 demos and keep boundary actions disabled',()=>{
 const x=setup();
 try{
  assert.equal(x.d.getElementById('sg-previous').disabled,true);
  x.d.getElementById('sg-next').click();
  assert.match(x.frame.src,/stage=2/);
  x.d.querySelector('[data-lesson-key="demo-9-diagnostics"]').click();
  assert.equal(x.d.getElementById('sg-next').disabled,true);
  assert.match(x.frame.src,/action=diagnostics/);
  x.d.getElementById('sg-previous').click();
  assert.match(x.frame.src,/action=meter/);
 }finally{x.close()}
});

test('selected iframe reacts to ready and tab visibility; old frames cannot control playback',()=>{
 const x=setup();
 try{
  assert.match(x.d.getElementById('sg-frame-status').textContent,/載入/);
  x.ready();
  assert.match(x.d.getElementById('sg-frame-status').textContent,/自動循環/);
  Object.defineProperty(x.d,'hidden',{configurable:true,value:true});
  x.d.dispatchEvent(new x.w.Event('visibilitychange'));
  assert.match(x.d.getElementById('sg-frame-status').textContent,/暫停/);
  Object.defineProperty(x.d,'hidden',{configurable:true,value:false});
  x.d.dispatchEvent(new x.w.Event('visibilitychange'));
  assert.match(x.d.getElementById('sg-frame-status').textContent,/自動循環/);
  x.d.getElementById('sg-replay').click();
  assert.match(x.d.getElementById('sg-frame-status').textContent,/重新播放/);
 }finally{x.close()}
});

test('watch-only page retains navigation and replay without added player or practice controls',()=>{
 const x=setup();try{
 assert.equal(x.d.querySelectorAll('input,select,textarea').length,0);
 assert.equal(x.d.querySelectorAll('#sg-speed,#sg-pause,[data-mode=practice]').length,0);
 assert.ok(x.d.getElementById('sg-replay'));
 assert.equal(x.d.querySelectorAll('iframe').length,1);
 }finally{x.close()}
});

test('former import chapter link now opens the combined project and PDF demo',()=>{
 const x=setup('#unit-2');try{
 assert.match(x.frame.src,/stage=0.*through=1/);
 assert.equal(x.d.getElementById('sg-current-title').textContent,'建立專案與匯入 PDF');
 }finally{x.close()}
});
test('combined intro shows loaded PDF before looping; crop chapter is not entered',()=>{
 const source=fs.readFileSync(new URL('../assets/walkthrough.js',import.meta.url),'utf8');
 const dom=new JSDOM(intro,{url:'https://example.test/intro-demo.html?embed=1&watch=1&stage=0&through=1',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,d=w.document,jobs=new Map();let n=0;
 w.setTimeout=fn=>{jobs.set(++n,fn);return n;};w.clearTimeout=id=>jobs.delete(id);
 w.requestAnimationFrame=fn=>{fn();return 1;};w.matchMedia=()=>({matches:false});
 w.HTMLElement.prototype.scrollTo=function(){};
 const tick=()=>{const [id,fn]=jobs.entries().next().value;jobs.delete(id);fn();};
 try{
 w.eval(source);
 w.dispatchEvent(new w.MessageEvent('message',{origin:w.location.origin,source:w.parent,data:{type:'pss-demo-play'}}));
 const name=()=>d.querySelector('[data-projectname]').textContent;
 const count=()=>d.querySelector('[data-filecount]').textContent;
 const status=()=>d.querySelector('[data-status]').textContent;
 assert.match(status(),/建立專案/);assert.match(name(),/尚未/);
 tick();assert.match(status(),/輸入名稱/);
 tick();assert.match(status(),/上傳 PDF/);assert.equal(name(),'詩班練習曲');
 tick();assert.match(status(),/PDF 已載入/);assert.match(count(),/已匯入/);
 assert.equal(d.querySelector('[data-score]').hidden,false);
 assert.equal(d.querySelector('[data-crop]').classList.contains('visible'),false);
 tick();assert.match(status(),/建立專案/);assert.match(count(),/尚未/);
 }finally{jobs.clear();w.close()}
});

test('crop watch demo grows a box with the crosshair hotspot then uses grab and grabbing',()=>{
 const source=fs.readFileSync(new URL('../assets/walkthrough.js',import.meta.url),'utf8');
 const dom=new JSDOM(intro,{url:'https://example.test/intro-demo.html?embed=1&watch=1&stage=2',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,d=w.document,jobs=new Map(),frames=new Map();let n=0;
 w.setTimeout=(fn,delay)=>{jobs.set(++n,{fn,delay});return n;};w.clearTimeout=id=>jobs.delete(id);
 w.requestAnimationFrame=fn=>{frames.set(++n,fn);return n;};w.cancelAnimationFrame=id=>frames.delete(id);
 w.matchMedia=()=>({matches:false});w.HTMLElement.prototype.scrollTo=function(){};
 const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
 const shell=d.querySelector('[data-shell]'),workspace=d.querySelector('[data-workspace]'),crop=d.querySelector('[data-crop]'),second=d.querySelector('[data-crop-second]'),cursor=d.querySelector('[data-cursor]');
 shell.getBoundingClientRect=()=>rect(0,0,940,465);workspace.getBoundingClientRect=()=>rect(240,60,680,330);
 crop.getBoundingClientRect=()=>rect(308,149,550,46);second.getBoundingClientRect=()=>rect(308,252,550,42);
 const tick=delay=>{const entry=[...jobs.entries()].find(([,x])=>x.delay===delay);assert.ok(entry,'scheduled '+delay);jobs.delete(entry[0]);entry[1].fn();};
 const frame=time=>{const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(time));};
 try{
 w.eval(source);w.dispatchEvent(new w.MessageEvent('message',{origin:w.location.origin,source:w.parent,data:{type:'pss-demo-play'}}));
 frame(0);tick(2400);
 assert.equal(cursor.dataset.cursorType,'crosshair');assert.equal(second.classList.contains('visible'),false);
 tick(1100);assert.equal(second.style.width,'0px');assert.equal(second.style.height,'0px');
 frame(1000);frame(1450);
 assert.equal(second.style.width,'275px');assert.equal(second.style.height,'21px');
 assert.equal(cursor.style.transform,'translate(583px,273px)');
 frame(1900);assert.equal(second.style.width,'550px');assert.equal(second.style.height,'42px');assert.equal(cursor.style.transform,'translate(858px,294px)');
 tick(2400);frame(2000);tick(2400);
 assert.equal(cursor.dataset.cursorType,'grab');tick(1100);assert.equal(cursor.dataset.cursorType,'grabbing');
 frame(3000);frame(3450);assert.equal(crop.style.top,'83.5px');assert.equal(cursor.style.transform,'translate(583px,166.5px)');
 frame(3900);assert.equal(cursor.dataset.cursorType,'grab');assert.equal(crop.style.top,'78px');
 }finally{jobs.clear();frames.clear();w.close()}
});

test('review chapter is a single continuous demo and old review URLs open it',()=>{
 for(const hash of ['#unit-5','#demo-5-showall','#demo-5-measure','#demo-5-zoom']){
  const x=setup(hash);try{
   assert.equal(x.d.querySelectorAll('.sg-nav-actions:not([hidden]) .sg-nav-action').length,0);assert.equal(x.d.querySelector('.sg-nav-direct.is-active').getAttribute('aria-current'),'step');
   assert.match(x.frame.src,/chapter=review$/);
   assert.equal(x.d.getElementById('sg-current-title').textContent,'辨識結果檢查');
  }finally{x.close()}
 }
});
test('review flow shows unchecked one measure, checked four, output location and alternative edit path',()=>{
 const dom=new JSDOM(rhythm,{url:'https://example.test/rhythm-tour.html?embed=1&watch=1&chapter=review',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,d=w.document,jobs=new Map();let n=0;
 w.setTimeout=fn=>{jobs.set(++n,fn);return n;};w.clearTimeout=id=>jobs.delete(id);
 w.requestAnimationFrame=fn=>{fn();return 1;};w.matchMedia=()=>({matches:false});w.IntersectionObserver=class{observe(){}disconnect(){}};
 const bound=()=>({left:0,top:0,width:580,height:430,right:580,bottom:430});
 w.HTMLElement.prototype.getBoundingClientRect=bound;w.SVGElement.prototype.getBoundingClientRect=bound;
 const tick=()=>{const [id,fn]=jobs.entries().next().value;jobs.delete(id);fn();};
 const q=s=>d.querySelector('[data-rt-'+s+']');
 try{
 w.eval(rhythmJs);w.dispatchEvent(new w.MessageEvent('message',{origin:w.location.origin,source:w.parent,data:{type:'pss-demo-play'}}));
 assert.equal(q('showall').checked,false);assert.equal(q('measures').children.length,1);
 assert.match(q('review-label').textContent,/待確認/);
 tick();assert.equal(q('showall').checked,true);assert.equal(q('measures').children.length,4);
 tick();assert.match(q('review-label').textContent,/情境 A/);
 tick();assert.equal(q('review-output').hidden,false);
 tick();assert.equal(q('review-filelist').hidden,false);assert.match(q('review-filelist').textContent,/piano_only_merged.musicxml/);
 tick();assert.match(q('review-label').textContent,/情境 B/);
 tick();assert.equal(q('review-output').hidden,true);
 tick();assert.equal(d.getElementById('rhythm-tour').dataset.workflow,'edit');
 tick();assert.equal(q('showall').checked,false);assert.equal(q('measures').children.length,1);
 w.dispatchEvent(new w.MessageEvent('message',{origin:w.location.origin,source:w.parent,data:{type:'pss-demo-pause'}}));
 assert.equal(jobs.size,0);assert.equal(q('review-caption').hidden,true);
 }finally{jobs.clear();w.close()}
});

test('5-4 selects the versioned dropdown demo rather than a cached iframe',()=>{
 const x=setup('#demo-6-input-pitch');try{
  const url=new URL(x.frame.src);assert.equal(url.searchParams.get('rev'),'2.13');assert.equal(url.searchParams.get('action'),'input-pitch');
  assert.match(x.d.getElementById('sg-current-detail').textContent,/下拉選單/);
 }finally{x.close()}
});

test('merged advanced batch link resolves to the combined marquee animation',()=>{const x=setup('#demo-7-bulk');try{assert.match(x.frame.src,/action=marquee/);assert.equal(x.d.querySelectorAll('.sg-nav-actions:not([hidden]) .sg-nav-action').length,4);}finally{x.close()}});

test('chapter 7 is a single meter and direct commit animation; old links remain valid',()=>{for(const h of ['#unit-8','#demo-8-meter','#demo-8-preview','#demo-8-commit']){const x=setup(h);try{assert.match(x.frame.src,/chapter=save.*rev=2.13.*action=meter/);assert.equal(x.d.querySelectorAll('.sg-nav-actions:not([hidden]) .sg-nav-action').length,0);assert.equal(x.d.querySelector('.sg-nav-direct.is-active').getAttribute('aria-current'),'step');assert.equal(x.d.getElementById('sg-current-title').textContent,'修正拍號並儲存小節');}finally{x.close()}}});

test('chapter 8 is a single export flow and old generate/download links resolve to it',()=>{for(const h of ['#unit-9','#demo-9-diagnostics','#demo-9-generate','#demo-9-download']){const x=setup(h);try{assert.match(x.frame.src,/chapter=export.*rev=2.13.*action=diagnostics/);assert.equal(x.d.querySelectorAll('.sg-nav-actions:not([hidden]) .sg-nav-action').length,0);assert.equal(x.d.querySelector('.sg-nav-direct.is-active').getAttribute('aria-current'),'step');assert.equal(x.d.getElementById('sg-current-title').textContent,'驗證並下載 MusicXML');}finally{x.close()}}});

test('only chapter 5 and 6 expand; the six direct chapter buttons have no disclosure or child rows',()=>{
 const x=setup();try{
  const heads=[...x.d.querySelectorAll('.sg-nav-chapter')];
  for(const i of [0,1,2,3,6,7]){
   const h=heads[i];h.click();assert.equal(h.getAttribute('aria-current'),'step');assert.ok(h.classList.contains('is-active'));assert.equal(h.hasAttribute('aria-expanded'),false);assert.equal(h.hasAttribute('aria-controls'),false);assert.equal(h.parentElement.querySelector('.sg-nav-actions'),null);assert.equal(h.querySelector('.sg-nav-chevron'),null);assert.equal(x.d.querySelectorAll('.sg-nav-actions:not([hidden])').length,0);assert.match(x.d.getElementById('sg-current-counter').textContent,new RegExp('第 '+(i+1)+' 章'));
  }
  for(const [i,n] of [[4,6],[5,4]]){
   const h=heads[i];h.click();assert.equal(h.getAttribute('aria-expanded'),'true');assert.equal(h.parentElement.querySelectorAll('.sg-nav-action').length,n);assert.equal(x.d.querySelectorAll('.sg-nav-actions:not([hidden])').length,1);assert.equal(x.d.querySelectorAll('.sg-nav-direct[aria-current]').length,0);
  }
  heads[7].click();x.d.getElementById('sg-previous').click();assert.ok(heads[6].classList.contains('is-active'));x.d.getElementById('sg-previous').click();assert.equal(heads[5].getAttribute('aria-expanded'),'true');assert.equal(x.d.querySelector('.sg-nav-action.is-active').dataset.action,'tie');
 }finally{x.close()}
});

test('macOS chrome frames the only iframe; web player controls remain outside',()=>{
 const x=setup();try{
  const shell=x.d.querySelector('.sg-macos-window');
  assert.equal(x.frame.parentElement,shell);
  assert.equal(shell.querySelectorAll('iframe').length,1);
  assert.equal(shell.querySelectorAll('.sg-macos-traffic-lights i').length,3);
  assert.equal(shell.querySelector('.sg-macos-traffic-lights').getAttribute('aria-hidden'),'true');
  assert.equal(shell.querySelectorAll('button,a,input,select').length,0);
  assert.match(shell.querySelector('.sg-macos-title').textContent,/Piano Score Studio/);
  assert.equal(shell.querySelector('.sg-macos-mode').textContent,'唯讀示範');
  assert.equal(shell.contains(x.d.getElementById('sg-frame-status')),false);
  for(const id of ['sg-previous','sg-next','sg-replay'])assert.equal(shell.contains(x.d.getElementById(id)),false);
  // Chrome must not change the coordinate space of the original desktop canvas.
  Object.defineProperty(shell,'clientWidth',{configurable:true,value:752});
  x.w.dispatchEvent(new x.w.Event('resize'));
  assert.equal(x.frame.style.width,'940px');
  assert.equal(x.frame.style.height,'760px');
  assert.equal(x.frame.style.transform,'scale(0.8)');
  assert.ok(Math.abs(parseFloat(x.frame.style.marginBottom)+152)<1e-6);
  x.d.querySelector('[data-lesson-key="demo-6-drag-pitch"]').click();
  assert.equal(x.frame.parentElement,shell);
  assert.equal(x.frame.style.width,'940px');
  assert.equal(x.frame.style.height,'1220px');
  assert.equal(x.frame.style.transform,'scale(0.8)');
  assert.ok(Math.abs(parseFloat(x.frame.style.marginBottom)+244)<1e-6);
 }finally{x.close()}
});
