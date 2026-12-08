import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';

const html=fs.readFileSync(new URL('../interactive-demo.html',import.meta.url),'utf8');
const script=fs.readFileSync(new URL('../assets/scroll-guide.js',import.meta.url),'utf8');

function create(){
 const dom=new JSDOM(html,{url:'https://example.test/interactive-demo.html',runScripts:'outside-only',pretendToBeVisual:true});
 const win=dom.window;
 let observer;
 win.IntersectionObserver=class {
  constructor(callback,options){this.callback=callback;this.options=options;this.observed=[];observer=this;}
  observe(node){this.observed.push(node);}
  unobserve(node){this.observed=this.observed.filter(n=>n!==node);}
  disconnect(){this.observed=[];}
  show(nodes,visible){this.callback(nodes.map(target=>({target,isIntersecting:visible})),this);}
 };
 const timers=new Map();let id=0;
 win.setTimeout=fn=>{const n=++id;timers.set(n,fn);return n;};
 win.clearTimeout=n=>timers.delete(n);
 win.requestAnimationFrame=fn=>{fn();return 1;};
 win.HTMLElement.prototype.scrollIntoView=function(){};
 win.eval(script);
 const doc=win.document;
 function tick(){
  const next=timers.entries().next().value;
  if(!next)return false;
  timers.delete(next[0]);next[1]();return true;
 }
 const drain=(count)=>{for(let i=0;i<count;i++)assert.ok(tick(),'Missing expected animation timeout '+i);};
 return {win,doc,timers,observer:()=>observer,tick,drain,close:()=>{timers.clear();win.close();}};
}

test('the new page renders nine chapters and 32 unique independent tutorial windows',()=>{
 const x=create();
 try{
  assert.equal(x.doc.querySelectorAll('.sg-chapter').length,9);
  assert.equal(x.doc.querySelectorAll('.sg-feature').length,32);
  assert.equal(x.doc.querySelectorAll('.sg-demo-window').length,32);
  assert.equal(x.doc.querySelectorAll('#sg-navigation a[href^="#unit-"]').length,9);
  assert.equal(x.doc.querySelectorAll('[data-replay]').length,32);
  assert.equal(x.doc.querySelectorAll('[data-pause]').length,32);
  assert.equal(x.doc.querySelectorAll('input,select,textarea').length,0,'Guide should display field values, not expose editor inputs');
  assert.equal(x.doc.querySelectorAll('[data-course-step], [data-mode="practice"], [data-rt-mode]').length,0);
  assert.equal(x.observer().observed.length,32);
  assert.equal(x.timers.size,0,'Offscreen demo windows must not run by default');
 }finally{x.close();}
});

test('only a visible demo auto-loops; scrolling out cancels its timers',()=>{
 const x=create();
 try{
  const first=x.doc.getElementById('demo-1');
  const second=x.doc.getElementById('demo-2');
  x.observer().show([first],true);
  assert.equal(x.timers.size,1);
  x.drain(1);
  assert.equal(first.querySelector('.sg-demo-window').dataset.phase,'1');
  assert.equal(second.querySelector('.sg-demo-window').dataset.phase,'0');
  x.drain(1);
  assert.equal(first.querySelector('.sg-demo-window').dataset.phase,'2');
  assert.match(first.querySelector('[data-caption]').textContent,/新專案建立完成/);
  x.observer().show([first],false);
  assert.equal(x.timers.size,0);
  x.observer().show([second],true);
  assert.equal(x.timers.size,1);
  assert.equal(first.querySelector('.sg-demo-window').dataset.phase,'2','Offscreen result can remain visible');
 }finally{x.close();}
});

test('each animated window has independent pause, replay and a complete loop',()=>{
 const x=create();
 try{
  const first=x.doc.getElementById('demo-1');
  const second=x.doc.getElementById('demo-2');
  x.observer().show([first,second],true);
  assert.equal(x.timers.size,2);
  first.querySelector('[data-pause]').click();
  assert.equal(first.querySelector('[data-pause]').getAttribute('aria-pressed'),'true');
  assert.equal(x.timers.size,1);
  x.drain(3);
  assert.equal(first.querySelector('.sg-demo-window').dataset.phase,'0');
  assert.equal(second.querySelector('.sg-demo-window').dataset.phase,'0','Other demo looped independently');
  first.querySelector('[data-replay]').click();
  assert.equal(first.querySelector('[data-pause]').getAttribute('aria-pressed'),'false');
  assert.equal(x.timers.size,2);
 }finally{x.close();}
});

test('fraction-input and note-drag demonstrations visibly change simulated properties',()=>{
 const x=create();
 try{
  const cards=[...x.doc.querySelectorAll('.sg-feature')];
  const find=a=>cards.find(card=>card.dataset.scene===a);
  const frac=find('fieldStart');
  const pitch=find('pitch');
  const duration=find('fieldDuration');
  for(const card of [frac,pitch,duration]){
   x.observer().show([card],true);
   x.drain(2);
   assert.equal(card.querySelector('.sg-demo-window').dataset.phase,'2');
   x.observer().show([card],false);
  }
  assert.equal(frac.querySelector('[data-part="start"]').textContent,'1/3');
  assert.equal(duration.querySelector('[data-part="duration"]').textContent,'2/3');
  assert.equal(pitch.querySelector('[data-note="n1"]').getAttribute('y'),'70');
 }finally{x.close();}
});

test('hiding the browser tab pauses running demos and restores them on return',()=>{
 const x=create();
 try{
  const first=x.doc.getElementById('demo-1');
  first.getBoundingClientRect=()=>({top:10,bottom:500});
  x.observer().show([first],true);
  assert.equal(x.timers.size,1);
  Object.defineProperty(x.doc,'hidden',{configurable:true,value:true});
  x.doc.dispatchEvent(new x.win.Event('visibilitychange'));
  assert.equal(x.timers.size,0);
  Object.defineProperty(x.doc,'hidden',{configurable:true,value:false});
  x.doc.dispatchEvent(new x.win.Event('visibilitychange'));
  assert.ok(x.timers.size>=1);
 }finally{x.close();}
});
