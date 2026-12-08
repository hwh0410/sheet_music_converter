import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';

const html=fs.readFileSync(new URL('../interactive-demo.html',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('../assets/scroll-guide.js',import.meta.url),'utf8');
const intro=fs.readFileSync(new URL('../intro-demo.html',import.meta.url),'utf8');
const rhythm=fs.readFileSync(new URL('../rhythm-tour.html',import.meta.url),'utf8');
const introJs=fs.readFileSync(new URL('../assets/walkthrough.js',import.meta.url),'utf8');
const rhythmJs=fs.readFileSync(new URL('../assets/rhythm-tour.js',import.meta.url),'utf8');

function create(){
 const dom=new JSDOM(html,{url:'https://example.test/interactive-demo.html',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;let watcher;
 w.IntersectionObserver=class{
  constructor(cb,options){this.callback=cb;this.options=options;this.targets=[];watcher=this;}
  observe(node){this.targets.push(node)}
  show(node,visible){this.callback([{target:node,isIntersecting:visible}])}
 };
 w.requestAnimationFrame=fn=>{fn();return 1};
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.eval(js);
 return {doc:w.document,w,watcher:()=>watcher,close:()=>w.close()};
}

test('preserves original introduction and Piano Roll workstation markup',()=>{
 assert.match(intro,/id="pss-interactive"/);
 assert.match(intro,/class="demo-shell"/);
 assert.match(intro,/data-crop-second/);
 assert.match(intro,/data-cursor/);
 assert.match(intro,/assets\/walkthrough\.js/);
 assert.match(rhythm,/id="rhythm-tour"/);
 assert.match(rhythm,/data-rt-roll/);
 assert.match(rhythm,/data-rt-pointer/);
 assert.match(rhythm,/assets\/rhythm-tour\.js/);
});

test('V2 hybrid guide has nine chapters and 24 original-workstation demo windows',()=>{
 const x=create();
 try{
  const frames=[...x.doc.querySelectorAll('.sg-native-frame')];
  assert.equal(x.doc.querySelectorAll('.sg-chapter').length,9);
  assert.equal(x.doc.querySelectorAll('#sg-navigation a').length,9);
  assert.equal(frames.length,24);
  assert.equal(x.watcher().targets.length,24);
  assert.equal(x.doc.querySelectorAll('.sg-ui-shell,.sg-sim-editor,.sg-feature').length,0);
  assert.equal(x.doc.querySelectorAll('input,select,textarea').length,0);
  assert.ok(frames.slice(0,4).every(f=>f.dataset.src.startsWith('./intro-demo.html?')));
  assert.ok(frames.slice(4).every(f=>f.dataset.src.startsWith('./rhythm-tour.html?')));
  assert.ok(frames.slice(4).every(f=>f.dataset.src.includes('&action=')));
  assert.equal(x.doc.querySelectorAll('.sg-operation-title').length,20);
  for(const [n,amount] of [[5,3],[6,6],[7,5],[8,3],[9,3]])assert.equal(x.doc.getElementById('unit-'+n).querySelectorAll('iframe').length,amount);
  assert.ok(x.doc.getElementById('unit-6').querySelector('iframe').dataset.src.includes('action=drag-pitch'));
  assert.ok(frames.every(f=>!f.hasAttribute('src')),'Offscreen frames should not load until visible');
 }finally{x.close()}
});

test('one visible chapter loads its original UI lazily and offscreen ones remain unloaded',()=>{
 const x=create();
 try{
  const first=x.doc.getElementById('unit-1'),second=x.doc.getElementById('unit-2');
  x.watcher().show(first.querySelector('.sg-native-card'),true);
  assert.match(first.querySelector('iframe').src,/intro-demo\.html.*stage=0/);
  assert.equal(second.querySelector('iframe').hasAttribute('src'),false);
  x.watcher().show(first.querySelector('.sg-native-card'),false);
  assert.equal(x.doc.getElementById('unit-9').querySelector('iframe').hasAttribute('src'),false);
 }finally{x.close()}
});

test('embedded original intro repeats only its assigned step with no practice mode',()=>{
 assert.match(introJs,/if\(watchMode\)\{beat=0;\}/);
 assert.match(introJs,/pss-demo-play/);
 assert.match(introJs,/pss-demo-pause/);
 assert.match(introJs,/if\(!watchMode && !reduced\)play\(\)/);
 assert.match(intro,/document\.documentElement\.classList\.add\('watch'\)/);
});

test('embedded original Piano Roll loops its chapter demonstration and pauses offscreen',()=>{
 assert.match(rhythmJs,/const tourSequence=watchMode\?/);
 assert.match(rhythmJs,/if\(watchMode\)\{tourIndex=0;runTourStep\(\);return;\}/);
 assert.match(rhythmJs,/pss-demo-play/);
 assert.match(rhythmJs,/pss-demo-pause/);
 assert.match(rhythm,/document\.documentElement\.classList\.add\('rt-watch'\)/);
});

test('all twenty isolated advanced tasks are linked to the original animated editor',()=>{
 const x=create();
 try{
  const actions=[...x.doc.querySelectorAll('.sg-chapter[data-fake], .sg-native-card[data-operation]')].map(n=>n.dataset.operation).filter(Boolean);
  assert.equal(actions.length,24);
  assert.equal(actions.filter(a=>a!=='full').length,20);
  assert.equal(new Set(actions.filter(a=>a!=='full')).size,20);
  const edit=x.doc.getElementById('unit-6');
  assert.ok(edit.querySelector('[data-operation="input-start"] iframe').dataset.src.includes('action=input-start'));
  assert.ok(edit.querySelector('[data-operation="input-duration"] iframe').dataset.src.includes('action=input-duration'));
 }finally{x.close()}
});
test('scroll guide retains all original auto-demo features and fraction teaching',()=>{
 assert.match(rhythmJs,/drag-pitch/);
 assert.match(rhythmJs,/input-pitch/);
 assert.match(rhythmJs,/input-start/);
 assert.match(rhythmJs,/input-duration/);
 assert.match(rhythmJs,/bulk/);
 assert.match(rhythmJs,/1\/3/);
 assert.match(js,/document\.addEventListener\('visibilitychange'/);
 assert.match(js,/postMessage/);
 assert.match(js,/IntersectionObserver/);
});
