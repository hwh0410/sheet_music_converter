import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';

const html=fs.readFileSync(new URL('../rhythm-tour.html',import.meta.url),'utf8');
const source=fs.readFileSync(new URL('../assets/rhythm-tour.js',import.meta.url),'utf8');

function setup(chapter,action){
 const url='https://example.test/rhythm-tour.html?embed=1&watch=1&chapter='+chapter+'&action='+action;
 const dom=new JSDOM(html,{url,runScripts:'outside-only',pretendToBeVisual:true});
 const win=dom.window,d=win.document;
 const jobs=new Map();let next=0;
 win.setTimeout=fn=>{const id=++next;jobs.set(id,fn);return id;};
 win.clearTimeout=id=>jobs.delete(id);
 win.requestAnimationFrame=fn=>{fn();return 1;};
 win.matchMedia=()=>({matches:false,addListener(){},removeListener(){}});
 win.IntersectionObserver=class{observe(){}disconnect(){}};
 const bound=()=>({left:10,top:12,width:580,height:430,right:590,bottom:442});
 win.HTMLElement.prototype.getBoundingClientRect=bound;
 win.SVGElement.prototype.getBoundingClientRect=bound;
 win.eval(source);
 function tick(){
  if(!jobs.size)return false;
  const [id,callback]=jobs.entries().next().value;
  jobs.delete(id);callback();return true;
 }
 function play(){
  win.dispatchEvent(new win.MessageEvent('message',{origin:win.location.origin,source:win.parent,data:{type:'pss-demo-play'}}));
 }
 function pause(){
  win.dispatchEvent(new win.MessageEvent('message',{origin:win.location.origin,source:win.parent,data:{type:'pss-demo-pause'}}));
 }
 return {win,d,jobs,tick,play,pause,close:()=>{jobs.clear();win.close()}};
}
test('pitch demonstration loops as only one scene, starting from D5 each cycle',()=>{
 const x=setup('edit','drag-pitch');
 try{
  x.play();
  const task=()=>x.d.querySelector('[data-rt-task]').textContent;
  assert.match(task(),/拖曳第一個右手音符/);
  assert.equal(x.d.querySelector('[data-rt-pitch]').value,'D5');
  assert.ok(x.tick(),'cursor travel to note');
  const note=x.d.querySelector('[data-rt-target="note-n1"]');
  assert.match(note.style.transform,/translate/);
  assert.ok(x.tick(),'release after drag');
  assert.equal(x.d.querySelector('[data-rt-pitch]').value,'E5');
  assert.ok(x.tick(),'hold on result');
  assert.match(task(),/拖曳第一個右手音符/);
  assert.equal(x.d.querySelector('[data-rt-pitch]').value,'D5');
  x.pause();assert.equal(x.jobs.size,0);
 }finally{x.close()}
});
test('fraction input scene types 1/3 without demonstrating unrelated controls',()=>{
 const x=setup('edit','input-start');
 try{
  x.play();
  assert.match(x.d.querySelector('[data-rt-task]').textContent,/右側輸入起始拍 1\/3/);
  const input=x.d.querySelector('[data-rt-start]');
  assert.equal(input.value,'');
  for(let i=0;i<3;i++)assert.ok(x.tick());
  assert.equal(input.value,'1/3');
  assert.ok(x.tick(),'pointer should travel to apply');
  assert.match(x.d.querySelector('[data-rt-pointer-label]').textContent,/套用音符修改/);
  assert.ok(x.tick(),'apply fraction');
  assert.equal(input.value,'1/3');
  x.pause();assert.equal(x.jobs.size,0);
 }finally{x.close()}
});
test('marquee scene shows a growing rectangle and selects two notes',()=>{
 const x=setup('advanced','marquee');
 try{
  x.play();
  assert.match(x.d.querySelector('[data-rt-task]').textContent,/框選兩個音符/);
  const roll=x.d.querySelector('[data-rt-roll]');
  assert.ok(roll.querySelector('rect[width="0"][height="0"]'),'rectangle starts at mouse-down point');
  x.tick();
  assert.ok(roll.querySelector('rect[width="198"][height="82"]'),'box expands as pointer moves');
  x.tick();
  assert.match(x.d.querySelector('[data-rt-marquee-status]').textContent,/2 個音符/);
  x.pause();
 }finally{x.close()}
});
test('batch operation visibly enters a signed fraction and moves two notes',()=>{
 const x=setup('advanced','bulk');
 try{
  x.play();
  const bulk=x.d.querySelector('[data-rt-bulk-start]');
  for(let i=0;i<5;i++)assert.ok(x.tick());
  assert.equal(bulk.value,'+1/3');
  assert.ok(x.tick(),'move pointer to bulk apply button');
  assert.ok(x.tick(),'bulk apply');
  assert.match(x.d.querySelector('[data-rt-feedback]').textContent,/批次修改完成/);
  x.pause();
 }finally{x.close()}
});
test('each isolated export scene can autoplay and pause independently',()=>{
 for(const action of ['diagnostics','generate','download']){
  const x=setup('export',action);
  try{
   x.play();
   assert.match(x.d.querySelector('[data-rt-task]').textContent,/完整功能巡覽/);
   assert.ok(x.tick(),'one action executes');
   assert.ok(x.tick(),'result remains for one beat');
   x.pause();
   assert.equal(x.jobs.size,0);
  }finally{x.close()}
 }
});
