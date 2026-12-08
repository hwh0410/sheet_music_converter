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
test('pitch demonstration loops as only one scene, starting from E5 each cycle',()=>{
 const x=setup('edit','drag-pitch');
 try{
  x.play();
  const task=()=>x.d.querySelector('[data-rt-task]').textContent;
  assert.match(task(),/拖曳第一個右手音符/);
  assert.equal(x.d.querySelector('[data-rt-pitch]').value,'E5');
  assert.ok(x.tick(),'cursor travel to note');
  const note=x.d.querySelector('[data-rt-target="note-n1"]');
  assert.match(note.style.transform,/translate/);
  assert.ok(x.tick(),'release after drag');
  assert.equal(x.d.querySelector('[data-rt-pitch]').value,'F5');
  assert.ok(x.tick(),'hold on result');
  assert.match(task(),/拖曳第一個右手音符/);
  assert.equal(x.d.querySelector('[data-rt-pitch]').value,'E5');
  x.pause();assert.equal(x.jobs.size,0);
 }finally{x.close()}
});
test('start input scene types 1 without demonstrating unrelated controls',()=>{
 const x=setup('edit','input-start');
 try{
  x.play();
  assert.match(x.d.querySelector('[data-rt-task]').textContent,/右側輸入起始拍 1/);
  const input=x.d.querySelector('[data-rt-start]');
  assert.equal(input.value,'2');
  assert.ok(x.tick(),'select old value');
  assert.equal(input.selectionStart,0);assert.equal(input.selectionEnd,1);
  assert.ok(x.tick(),'delete original value');assert.equal(input.value,'');
  assert.ok(x.tick());
  assert.equal(input.value,'1');
  assert.ok(x.tick(),'pointer should travel to apply');
  assert.match(x.d.querySelector('[data-rt-pointer-label]').textContent,/套用音符修改/);
  assert.ok(x.tick(),'apply fraction');
  assert.equal(input.value,'1');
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
  assert.ok(roll.querySelector('rect[width="207"][height="82"]'),'box expands as pointer moves');
  x.tick();
  assert.match(x.d.querySelector('[data-rt-marquee-status]').textContent,/2 個音符/);
  x.pause();
 }finally{x.close()}
});
test('combined marquee and bulk demo changes position then duration without moving again',()=>{
 const x=setup('advanced','bulk');try{
  x.play();const q=s=>x.d.querySelector('[data-rt-'+s+']');
  const geom=id=>{const n=x.d.querySelector('[data-rt-target="note-'+id+'"]');return [Number(n.getAttribute('x')),Number(n.getAttribute('width'))];};
  const original=geom('n1'),original2=geom('n2'),other=geom('n3');
  let pos=false,dur=false;
  for(let i=0;i<75;i++){
   assert.ok(x.tick());
   if(q('hint').textContent.includes('一起向右移動半拍')){
    assert.deepEqual(geom('n1'),[original[0]+50.5,original[1]]);
    assert.deepEqual(geom('n2'),[original2[0]+50.5,original2[1]]);pos=true;
   }
   if(q('hint').textContent.includes('同時延長半拍')){
    assert.deepEqual(geom('n1'),[original[0]+50.5,original[1]+50.5]);
    assert.deepEqual(geom('n2'),[original2[0]+50.5,original2[1]+50.5]);
    assert.deepEqual(geom('n3'),other);dur=true;break;
   }
  }
  assert.ok(pos&&dur);x.pause();assert.equal(x.jobs.size,0);
 }finally{x.close()}
});
test('add scene duplicates selected note, drags it, then double clicks a target',()=>{
 const x=setup('advanced','add');try{
  x.play();const note=id=>x.d.querySelector('[data-rt-target="note-'+id+'"]');
  const count=()=>x.d.querySelectorAll('[data-rt-roll] .rt-note').length;
  assert.equal(count(),6);let duplicate=false,moved=false,added=false;
  for(let i=0;i<45;i++){
   assert.ok(x.tick());
   if(note('n7')&&note('n7').getAttribute('x')===note('n1').getAttribute('x')){
    assert.equal(note('n7').getAttribute('aria-label'),note('n1').getAttribute('aria-label'));duplicate=true;
   }
   if(note('n7')&&Number(note('n7').getAttribute('x'))===348)moved=true;
   if(note('n8')){assert.equal(count(),8);assert.match(note('n8').getAttribute('aria-label'),/^G5/);added=true;break;}
  }
  assert.ok(duplicate&&moved&&added);x.pause();assert.equal(x.jobs.size,0);
 }finally{x.close()}
});
test('combined export follows diagnostics, generation and download, then resets',()=>{
 for(const action of ['diagnostics','generate','download']){
  const x=setup('export',action);try{
   x.play();const q=s=>x.d.querySelector('[data-rt-'+s+']'),a=s=>x.d.querySelector('[data-rt-action="'+s+'"]');
   assert.match(q('task').textContent,/驗證並下載 MusicXML/);
   assert.equal(q('measures').children.length,4);assert.match(q('draft').textContent,/已正式寫入/);
   assert.equal(a('download').hidden,true);assert.match(q('diagnostics').textContent,/尚未/);
   let checked=false,working=false,ready=false,done=false;
   for(let i=0;i<30;i++){
    assert.ok(x.tick());
    if(q('diagnostics').textContent.includes('0 項錯誤'))checked=true;
    if(a('generate').disabled){assert.ok(checked);assert.equal(a('download').hidden,true);working=true;}
    if(!a('download').hidden){assert.ok(checked&&working);assert.equal(a('generate').disabled,false);ready=true;}
    if(q('hint').textContent.includes('匯出完成')){assert.ok(ready);assert.match(q('export-status').textContent,/不會真的下載/);done=true;break;}
   }
   assert.ok(checked&&working&&ready&&done);x.tick();x.tick();
   assert.equal(a('download').hidden,true);assert.match(q('diagnostics').textContent,/尚未/);
   x.pause();assert.equal(x.jobs.size,0);assert.equal(a('download').hidden,true);
  }finally{x.close()}
 }
});

test('both timing inputs select and clear the initial value before typing, and reset each loop',()=>{
 for(const [action,field,old,value,id] of [['input-start','start','2','1','n3'],['input-duration','duration','1','2/3','n4']]){
  const x=setup('edit',action);try{
   x.play();
   const input=x.d.querySelector('[data-rt-'+field+']');
   assert.equal(input.value,old);
   assert.ok(x.tick());assert.equal(input.value,old);
   assert.equal(input.selectionStart,0);assert.equal(input.selectionEnd,old.length);
   assert.ok(x.tick());assert.equal(input.value,'');
   for(let i=1;i<=value.length;i++){assert.ok(x.tick());assert.equal(input.value,value.slice(0,i));}
   assert.ok(x.tick());assert.equal(input.value,value);
   assert.ok(x.tick());assert.equal(input.value,value);
   const note=x.d.querySelector('[data-rt-target="note-'+id+'"]');
   assert.ok(note);
   if(field==='pitch')assert.match(note.getAttribute('aria-label'),/^F5/);
   if(field==='start')assert.ok(Math.abs(Number(note.getAttribute('x'))-(45+101))<.001);
   if(field==='duration'){
    assert.ok(Math.abs(Number(note.getAttribute('width'))-(101*2/3-5))<.001);
    assert.equal(x.d.querySelector('[data-rt-start]').value,'2.5','untouched decimal survives apply');
    assert.ok(Math.abs(Number(note.getAttribute('x'))-(45+101*2.5))<.001);
   }
   assert.equal(x.d.querySelector('[data-rt-feedback]').classList.contains('is-error'),false);
   assert.ok(x.tick());assert.equal(input.value,old);
   x.pause();assert.equal(x.jobs.size,0);assert.equal(input.classList.contains('rt-demo-selecting'),false);
  }finally{x.close()}
 }
});

test('App inspector matches split pitch selectors, actions and save controls',()=>{
 const x=setup('edit','input-pitch');
 try{
  x.play();const q=s=>x.d.querySelector('[data-rt-'+s+']');
  assert.equal(q('pitch-step').value,'E');assert.equal(q('pitch-alter').value,'0');assert.equal(q('pitch-octave').value,'5');
  assert.ok(q('note-actions').querySelector('[data-rt-action="tie"]'));
  assert.equal(q('bulk-start').value,'0');assert.equal(q('bulk-duration').value,'0');assert.equal(q('replace-notations').checked,false);
  assert.equal(q('pitch-menu').hidden,true);
  x.tick();assert.equal(q('pitch-menu').hidden,false);assert.equal(q('pitch-step').value,'E');
  assert.equal(q('pitch-menu').parentElement,q('app'));
  assert.equal(q('pitch-menu').querySelectorAll('[role=option]').length,7);
  assert.equal(q('pitch-menu').querySelector('[aria-selected=true]').textContent.trim(),'E✓');
  x.tick();assert.equal(q('pitch-menu').hidden,false);assert.equal(q('pitch-step').value,'E');
  x.tick();assert.ok(q('pitch-menu').querySelector('[data-rt-pitch-option=F]').classList.contains('rt-pitch-hover'));
  x.tick();assert.equal(q('pitch-menu').hidden,true);assert.equal(q('pitch-step').value,'F');
  assert.match(x.d.querySelector('[data-rt-target="note-n1"]').getAttribute('aria-label'),/^E5/);
  x.tick();assert.match(x.d.querySelector('[data-rt-target="note-n1"]').getAttribute('aria-label'),/^F5/);
  assert.equal(q('pitch-alter').value,'0');assert.equal(q('pitch-octave').value,'5');
  x.tick();assert.equal(q('pitch-step').value,'E');assert.equal(q('pitch-menu').hidden,true);
  x.pause();assert.equal(x.jobs.size,0);
 }finally{x.close()}
});

test('3/4 meter demo extends expected boundary to 4/4 and commits without preview',()=>{
 for(const action of ['meter','preview','commit']){
  const x=setup('save',action);try{
   x.play();const q=s=>x.d.querySelector('[data-rt-'+s+']');
   const geometry=()=>[...q('roll').querySelectorAll('.rt-note')].map(n=>['x','y','width','height'].map(k=>n.getAttribute(k)));
   const initial=geometry();
   assert.equal(q('meter-num').value,'3');assert.equal(q('meter-den').value,'4');
   assert.equal(q('meter-boundary').dataset.beats,'3');assert.equal(q('meter-overflow').getAttribute('x'),'348');
   assert.match(q('beats').textContent,/預期 3 拍 · 實際時間位置最遠 4 拍/);
   let changed=false,saved=false,committed=false;
   for(let i=0;i<30;i++){
    assert.ok(x.tick());
    if(q('meter-num').value==='4'&&q('meter-boundary').dataset.beats==='3'){changed=true;assert.deepEqual(geometry(),initial);}
    if(q('meter-boundary').dataset.beats==='4'){saved=true;assert.equal(q('meter-overflow').getAttribute('x'),'449');assert.deepEqual(geometry(),initial);assert.match(q('beats').textContent,/預期 4 拍/);}
    assert.doesNotMatch(q('draft').textContent,/預覽完成/);
    if(q('hint').textContent.includes('已確定儲存小節')){committed=true;assert.match(q('draft').textContent,/已寫入修正版 MusicXML/);assert.equal(q('feedback').classList.contains('is-error'),false);break;}
   }
   assert.ok(changed&&saved&&committed);
   x.tick();x.tick();assert.equal(q('meter-num').value,'3');assert.equal(q('meter-boundary').dataset.beats,'3');
   x.pause();assert.equal(x.jobs.size,0);
  }finally{x.close()}
 }
});
