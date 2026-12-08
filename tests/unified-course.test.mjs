import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const html=fs.readFileSync(new URL('../interactive-demo.html',import.meta.url),'utf8');
const intro=fs.readFileSync(new URL('../assets/walkthrough.js',import.meta.url),'utf8');
const course=fs.readFileSync(new URL('../assets/course.js',import.meta.url),'utf8');

function create(){
 const dom=new JSDOM(html,{url:'https://example.test/interactive-demo.html',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;
 const pending=new Map();let nextId=0;
 w.setTimeout=callback=>{let id=++nextId;pending.set(id,callback);return id;};
 w.clearTimeout=id=>pending.delete(id);
 w.requestAnimationFrame=callback=>{callback();return 1;};
 w.matchMedia=()=>({matches:false,addListener(){},removeListener(){}});
 w.IntersectionObserver=class{observe(){} disconnect(){}};
 w.HTMLElement.prototype.scrollTo=function(){};
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.eval(intro);
 w.eval(course);
 return {w,doc:w.document,pending,close:()=>{pending.clear();w.close();}};
}
test('one unified route has nine unique lessons and starts at the first one',()=>{
 const d=create();
 try{
  assert.equal(d.doc.querySelectorAll('[data-course-step]').length,9);
  assert.equal(d.doc.querySelectorAll('[data-stage]').length,0,'No competing old tab bar');
  assert.equal(d.doc.querySelector('[data-course-step="0"]').getAttribute('aria-current'),'step');
  assert.equal(d.doc.getElementById('course-advanced').hidden,true);
  assert.equal(d.doc.getElementById('course-intro').hidden,false);
 }finally{d.close()}
});
test('choosing the first Piano Roll lesson stays on the same page and stops intro demo',()=>{
 const d=create();
 try{
  assert.ok(d.pending.size>0,'Beginner autoplay was initially scheduled');
  d.doc.querySelector('[data-course-step="4"]').click();
  assert.equal(d.doc.getElementById('course-intro').hidden,true);
  assert.equal(d.doc.getElementById('course-advanced').hidden,false);
  assert.equal(d.doc.querySelector('[data-course-frame]').getAttribute('src'),'./rhythm-tour.html?embed=1');
  assert.equal(d.doc.querySelector('[data-course-step="4"]').getAttribute('aria-current'),'step');
  assert.equal(d.pending.size,0,'Intro autoplay must stop before Piano Roll begins');
 }finally{d.close()}
});
test('intro recognition completion flows directly into the Piano Roll lesson',()=>{
 const d=create();
 try{
  d.w.dispatchEvent(new d.w.CustomEvent('pss-intro-complete'));
  assert.equal(d.doc.getElementById('course-advanced').hidden,false);
  assert.equal(d.w.location.hash,'#unit-5');
 }finally{d.close()}
});
test('returning to import restores the beginner simulator, not a duplicate editor',()=>{
 const d=create();
 try{
  d.doc.querySelector('[data-course-step="7"]').click();
  d.doc.querySelector('[data-course-step="1"]').click();
  assert.equal(d.doc.getElementById('course-intro').hidden,false);
  assert.equal(d.doc.getElementById('course-advanced').hidden,true);
  assert.match(d.doc.querySelector('[data-step-label]').textContent,/02 \/ 09/);
  assert.equal(d.doc.querySelector('[data-course-step="1"]').getAttribute('aria-current'),'step');
 }finally{d.close()}
});
