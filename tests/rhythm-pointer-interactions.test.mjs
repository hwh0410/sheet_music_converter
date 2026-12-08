import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const html=fs.readFileSync(new URL('../rhythm-tour.html',import.meta.url),'utf8');
const source=fs.readFileSync(new URL('../assets/rhythm-tour.js',import.meta.url),'utf8');

function setup(){
 const dom=new JSDOM(html,{url:'https://example.test/rhythm-tour.html?embed=1',runScripts:'outside-only',pretendToBeVisual:true});
 const win=dom.window;
 const jobs=new Map();
 let next=0;
 win.setTimeout=fn=>{const id=++next;jobs.set(id,fn);return id;};
 win.clearTimeout=id=>jobs.delete(id);
 win.requestAnimationFrame=fn=>{fn();return 0;};
 win.matchMedia=()=>({matches:true,addListener(){},removeListener(){}});
 win.IntersectionObserver=class{observe(){}disconnect(){}};
 win.SVGElement.prototype.setPointerCapture=function(id){this._capturedPointer=id;};
 win.SVGElement.prototype.hasPointerCapture=function(id){return this._capturedPointer===id;};
 win.SVGElement.prototype.releasePointerCapture=function(id){if(this._capturedPointer===id)this._capturedPointer=null;};
 win.eval(source);
 const doc=win.document;
 const svg=doc.querySelector('[data-rt-roll]');
 svg.getBoundingClientRect=()=>({left:0,top:0,width:520,height:230,right:520,bottom:230});
 function send(node,type,x,y,extra={}){
  const e=new win.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0,...extra});
  Object.defineProperty(e,'pointerId',{value:1});
  node.dispatchEvent(e);
 }
 return {doc,win,svg,jobs,send,close:()=>{jobs.clear();win.close();}};
}

test('first right-hand D5 note drags vertically to E5 without losing pointer events',()=>{
 const x=setup();
 try{
  x.doc.querySelector('[data-rt-chapter="edit"]').click();
  assert.equal(x.doc.querySelector('[data-rt-phase-label]').textContent,'② 請親自操作');
  const first=x.doc.querySelector('[data-id="n1"]');
  assert.ok(first);
  assert.equal(x.doc.querySelector('[data-rt-pitch]').value,'D5');
  x.send(first,'pointerdown',76,74);
  x.send(x.svg,'pointermove',76,61);
  // The original note must stay in the DOM during the drag.
  assert.equal(first.isConnected,true);
  assert.equal(Number(first.getAttribute('y')),54.5);
  x.send(x.svg,'pointerup',76,61);
  assert.equal(x.doc.querySelector('[data-rt-pitch]').value,'E5');
  assert.match(x.doc.querySelector('[data-rt-feedback]').textContent,/拖曳成功/);
  assert.equal(x.jobs.size,0,'No tutorial playback may restart during manual drag');
 }finally{x.close();}
});

test('dragging empty Piano Roll space selects two right-hand notes without a tool toggle',()=>{
 const x=setup();
 try{
  x.doc.querySelector('[data-rt-chapter="edit"]').click();
  const grid=x.svg.querySelector('rect');
  assert.equal(x.doc.querySelector('[data-rt-action="marquee"]').getAttribute('aria-pressed'),'false');
  x.send(grid,'pointerdown',52,42);
  x.send(x.svg,'pointermove',245,99);
  x.send(x.svg,'pointerup',245,99);
  assert.match(x.doc.querySelector('[data-rt-marquee-status]').textContent,/2 個音符/);
  assert.equal(x.doc.querySelector('[data-id="n1"]').getAttribute('stroke'),'#f5ae28');
  assert.equal(x.doc.querySelector('[data-id="n2"]').getAttribute('stroke'),'#f5ae28');
  x.doc.querySelector('[data-rt-bulk-start]').value='+0.5';
  x.doc.querySelector('[data-rt-action="bulk"]').click();
  assert.match(x.doc.querySelector('[data-rt-feedback]').textContent,/批次修改完成/);
  assert.equal(Number(x.doc.querySelector('[data-id="n1"]').getAttribute('x')),95.5);
  assert.equal(Number(x.doc.querySelector('[data-id="n2"]').getAttribute('x')),196.5);
 }finally{x.close();}
});

test('explicit marquee can begin over a note and Shift-click extends the set',()=>{
 const x=setup();
 try{
  x.doc.querySelector('[data-rt-chapter="edit"]').click();
  x.doc.querySelector('[data-rt-action="marquee"]').click();
  assert.equal(x.doc.querySelector('[data-rt-action="marquee"]').getAttribute('aria-pressed'),'true');
  const first=x.doc.querySelector('[data-id="n1"]');
  x.send(first,'pointerdown',76,74);
  x.send(x.svg,'pointermove',248,90);
  x.send(x.svg,'pointerup',248,90);
  assert.match(x.doc.querySelector('[data-rt-marquee-status]').textContent,/2 個音符/);
  x.doc.querySelector('[data-rt-action="marquee"]').click();
  assert.equal(x.doc.querySelector('[data-rt-action="marquee"]').getAttribute('aria-pressed'),'false');
  const third=x.doc.querySelector('[data-id="n3"]');
  third.dispatchEvent(new x.win.MouseEvent('click',{bubbles:true,shiftKey:true}));
  assert.match(x.doc.querySelector('[data-rt-marquee-status]').textContent,/3 個音符/);
 }finally{x.close();}
});
