import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';

const html=fs.readFileSync(new URL('../rhythm-tour.html',import.meta.url),'utf8');
const source=fs.readFileSync(new URL('../assets/rhythm-tour.js',import.meta.url),'utf8');

function create(){
 const dom=new JSDOM(html,{url:'https://example.test/rhythm-tour.html?embed=1',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;
 const jobs=new Map();let jobId=0;
 w.setTimeout=cb=>{const id=++jobId;jobs.set(id,cb);return id;};
 w.clearTimeout=id=>jobs.delete(id);
 w.requestAnimationFrame=cb=>{cb();return 0;};
 // Simulate a normal animation-capable browser, not the reduced-motion shortcut.
 w.matchMedia=()=>({matches:false,addListener(){},removeListener(){}});
 w.IntersectionObserver=class{observe(){}disconnect(){}};
 w.SVGElement.prototype.setPointerCapture=function(id){this._capturedPointer=id;};
 w.SVGElement.prototype.hasPointerCapture=function(id){return this._capturedPointer===id;};
 w.SVGElement.prototype.releasePointerCapture=function(id){this._capturedPointer=null;};
 w.eval(source);
 const d=w.document;
 const svg=d.querySelector('[data-rt-roll]');
 svg.getBoundingClientRect=()=>({left:0,top:0,width:520,height:230,right:520,bottom:230});
 function pointer(node,type,x,y){
  const event=new w.MouseEvent(type,{bubbles:true,cancelable:true,button:0,clientX:x,clientY:y});
  Object.defineProperty(event,'pointerId',{value:3});
  node.dispatchEvent(event);
 }
 function drain(limit=100){
  let count=0;
  while(jobs.size && count<limit){
   const [id,callback]=jobs.entries().next().value;
   jobs.delete(id);callback();count++;
  }
  return count;
 }
 return {w,d,jobs,svg,pointer,drain,close:()=>{jobs.clear();w.close();}};
}

test('navigating to the editor immediately enables first-note drag without waiting for a demo',()=>{
 const x=create();
 try{
  assert.equal(x.d.querySelector('#rhythm-tour').dataset.phase,'demo');
  x.d.querySelector('[data-rt-chapter="edit"]').click();
  assert.equal(x.d.querySelector('#rhythm-tour').dataset.phase,'practice');
  assert.equal(x.jobs.size,0,'The previous autoplay timer must be cancelled');
  const first=x.d.querySelector('[data-id="n1"]');
  assert.ok(first);
  x.pointer(first,'pointerdown',70,74);
  x.pointer(x.w,'pointermove',70,61);
  x.pointer(x.w,'pointerup',70,61);
  assert.equal(x.d.querySelector('[data-rt-pitch]').value,'E5');
  assert.equal(x.d.querySelector('[data-id="n1"]').getAttribute('aria-label').includes('E5'),true);
 }finally{x.close();}
});

test('inspector allows fractional start and duration, preserves 1/3 and 2/3, and rejects zero denominator',()=>{
 const x=create();
 try{
  x.d.querySelector('[data-rt-chapter="edit"]').click();
  const d=x.d;
  d.querySelector('[data-rt-note-list]').value='n1';
  d.querySelector('[data-rt-note-list]').dispatchEvent(new x.w.Event('change',{bubbles:true}));
  d.querySelector('[data-rt-start]').value='1/3';
  d.querySelector('[data-rt-duration]').value='2/3';
  d.querySelector('[data-rt-action="apply"]').click();
  assert.equal(d.querySelector('[data-rt-start]').value,'1/3');
  assert.equal(d.querySelector('[data-rt-duration]').value,'2/3');
  assert.ok(Math.abs(Number(d.querySelector('[data-id="n1"]').getAttribute('x'))-(45+101/3))<.001);
  const previous=d.querySelector('[data-rt-start]').value;
  d.querySelector('[data-rt-start]').value='1/0';
  d.querySelector('[data-rt-action="apply"]').click();
  assert.match(d.querySelector('[data-rt-feedback]').textContent,/可輸入|格式/);
  d.querySelector('[data-rt-note-list]').value='n1';
  d.querySelector('[data-rt-note-list]').dispatchEvent(new x.w.Event('change',{bubbles:true}));
  assert.equal(d.querySelector('[data-rt-start]').value,previous);
 }finally{x.close();}
});

test('batch start shift supports signed fractions without rounding to quarter-beat grid',()=>{
 const x=create();
 try{
  const d=x.d;
  d.querySelector('[data-rt-chapter="edit"]').click();
  d.querySelector('[data-rt-action="marquee"]').click();
  const n1=d.querySelector('[data-id="n1"]');
  const n2=d.querySelector('[data-id="n2"]');
  n1.dispatchEvent(new x.w.MouseEvent('click',{bubbles:true,shiftKey:true}));
  n2.dispatchEvent(new x.w.MouseEvent('click',{bubbles:true,shiftKey:true}));
  assert.match(d.querySelector('[data-rt-marquee-status]').textContent,/2 個音符/);
  d.querySelector('[data-rt-bulk-start]').value='+1/3';
  d.querySelector('[data-rt-action="bulk"]').click();
  assert.ok(Math.abs(Number(d.querySelector('[data-id="n1"]').getAttribute('x'))-45-101/3)<.001);
  assert.ok(Math.abs(Number(d.querySelector('[data-id="n2"]').getAttribute('x'))-146-101/3)<.001);
 }finally{x.close();}
});

test('the full 27-step demonstration exercises inspector, gestures and export without losing edits',()=>{
 const x=create();
 try{
  const d=x.d;
  d.querySelector('[data-rt-chapter="edit"]').click();
  d.querySelector('[data-rt-pitch]').value='E5';
  d.querySelector('[data-rt-action="apply"]').click();
  assert.equal(d.querySelector('[data-rt-pitch]').value,'E5');
  d.querySelector('[data-rt-tour]').click();
  assert.equal(d.querySelector('#rhythm-tour').dataset.phase,'demo');
  assert.match(d.querySelector('[data-rt-tour-status]').textContent,/1／27/);
  const executed=x.drain(70);
  assert.equal(executed,54,'Each of 27 scenes has two progress timers');
  assert.equal(d.querySelector('#rhythm-tour').dataset.phase,'practice');
  assert.equal(d.querySelector('[data-rt-pitch]').value,'E5','Pre-tour MIDI edits must be restored');
  assert.match(d.querySelector('[data-rt-tour-status]').textContent,/巡覽完成/);
  assert.equal(x.jobs.size,0);
 }finally{x.close();}
});

test('stopping the full tour mid-way restores exactly the previous note state',()=>{
 const x=create();
 try{
  const d=x.d;
  d.querySelector('[data-rt-chapter="edit"]').click();
  d.querySelector('[data-rt-start]').value='1/3';
  d.querySelector('[data-rt-action="apply"]').click();
  d.querySelector('[data-rt-tour]').click();
  x.drain(3);
  d.querySelector('[data-rt-tour]').click();
  assert.equal(d.querySelector('#rhythm-tour').dataset.phase,'practice');
  assert.equal(d.querySelector('[data-rt-start]').value,'1/3');
  assert.equal(x.jobs.size,0);
 }finally{x.close();}
});
