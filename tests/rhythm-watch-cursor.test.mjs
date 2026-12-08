import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';

const html=fs.readFileSync(new URL('../rhythm-tour.html',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('../assets/rhythm-tour.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../assets/rhythm-tour.css',import.meta.url),'utf8');

function setup(){
 const dom=new JSDOM(html,{url:'https://example.test/rhythm-tour.html?embed=1&watch=1&chapter=edit',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,d=w.document;
 const jobs=new Map();let n=0;
 w.setTimeout=fn=>{const id=++n;jobs.set(id,fn);return id;};
 w.clearTimeout=id=>jobs.delete(id);
 w.requestAnimationFrame=fn=>{fn();return 1;};
 w.matchMedia=()=>({matches:false,addListener(){},removeListener(){}});
 w.IntersectionObserver=class{observe(){}disconnect(){}};
 const rect=()=>({left:10,top:12,width:580,height:430,right:590,bottom:442});
 w.HTMLElement.prototype.getBoundingClientRect=rect;
 w.SVGElement.prototype.getBoundingClientRect=rect;
 // Run with a fake same-origin iframe parent as the controls are host messages.
 w.eval(js);
 function start(){
  w.dispatchEvent(new w.MessageEvent('message',{origin:w.location.origin,source:w.parent,data:{type:'pss-demo-play'}}));
 }
 function tick(){
  if(!jobs.size)return false;
  const [id,fn]=jobs.entries().next().value;jobs.delete(id);fn();return true;
 }
 function advanceTo(label,limit=75){
  for(let i=0;i<limit;i++){
   if(d.querySelector('[data-rt-task]').textContent.includes(label))return true;
   if(!tick())break;
  }
  return false;
 }
 return {w,d,jobs,start,tick,advanceTo,close:()=>{jobs.clear();w.close()}};
}

test('embedded original Piano Roll keeps right-hand inspector and fractional inputs visible',()=>{
 assert.match(css,/html\.rt-watch \.rt\[data-workflow=edit\] \.rt-detail\{display:grid;grid-template-columns:minmax\(0,1fr\) 235px/);
 assert.match(css,/html\.rt-watch \.rt\[data-workflow=edit\] \.rt-inspector\{grid-column:2;grid-row:2/);
 const x=setup();
 try{
  assert.ok(x.d.querySelector('[data-rt-inspector]'));
  assert.ok(x.d.querySelector('[data-rt-roll]'));
  assert.ok(x.d.querySelector('[data-rt-start]'));
  assert.ok(x.d.querySelector('[data-rt-duration]'));
 }finally{x.close()}
});

test('watch animation draws explicit cursor path during first-right-hand-note pitch drag',()=>{
 const x=setup();
 try{
  x.start();
  assert.equal(x.advanceTo('拖曳第一個右手音符'),true);
  assert.ok(x.tick(),'The note drag should schedule a hold-before-drag animation');
  const path=x.d.querySelector('.rt-motion-path');
  assert.ok(path,'The original note editor should overlay a visible cursor trail');
  assert.match(path.getAttribute('d'),/^M[-\d.]+ [-\d.]+ L[-\d.]+ [-\d.]+$/);
  assert.equal(x.d.querySelector('.rt-motion-layer').style.opacity,'1');
  assert.match(x.d.querySelector('[data-rt-pointer-label]').textContent,/拖曳軌跡/);
  assert.ok(x.tick(),'The drag should finish and commit the note change');
  assert.equal(x.d.querySelector('[data-rt-pitch]').value,'F5');
 }finally{x.close()}
});

test('right-hand inspector demonstration visibly types then follows cursor to apply',()=>{
 const x=setup();
 try{
  x.start();
  assert.equal(x.advanceTo('右側輸入 F5'),true);
  const field=x.d.querySelector('[data-rt-pitch]');
  assert.equal(field.value,'E5');
  assert.ok(x.tick(),'select old value');
  assert.equal(field.classList.contains('rt-demo-selecting'),true);
  assert.equal(field.selectionStart,0);assert.equal(field.selectionEnd,2);
  assert.ok(x.tick(),'erase old value');assert.equal(field.value,'');
  assert.ok(x.tick(),'first character should be entered');
  assert.equal(field.value,'F');
  assert.ok(x.tick(),'second character should be entered');
  assert.equal(field.value,'F5');
  assert.ok(x.tick(),'next step should move cursor from input to apply button');
  assert.match(x.d.querySelector('[data-rt-pointer-label]').textContent,/套用音符修改/);
  assert.equal(x.d.querySelector('.rt-motion-layer').style.opacity,'1');
  assert.ok(x.tick(),'apply operation should commit the typed value');
  assert.equal(x.d.querySelector('[data-rt-pitch]').value,'F5');
 }finally{x.close()}
});

test('offscreen pause cancels pending cursor movements and removes trail',()=>{
 const x=setup();
 try{
  x.start();
  assert.equal(x.advanceTo('拖曳第一個右手音符'),true);
  x.tick();
  x.w.dispatchEvent(new x.w.MessageEvent('message',{origin:x.w.location.origin,source:x.w.parent,data:{type:'pss-demo-pause'}}));
  assert.equal(x.jobs.size,0);
  assert.equal(x.d.querySelector('.rt-motion-layer').style.opacity,'0');
 }finally{x.close()}
});
