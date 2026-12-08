(() => {
'use strict';
const root=document.getElementById('rhythm-tour');if(!root)return;
const get=s=>root.querySelector('[data-rt-'+s+']');
const all=s=>[...root.querySelectorAll('[data-rt-'+s+']')];
const svgNS='http://www.w3.org/2000/svg';
const base=[
 {id:'n1',m:2,pitch:74,start:0,dur:1,staff:1},
 {id:'n2',m:2,pitch:76,start:1,dur:1,staff:1},
 {id:'n3',m:2,pitch:72,start:2,dur:.5,staff:1},
 {id:'n4',m:2,pitch:69,start:2.5,dur:1,staff:1},
 {id:'n5',m:2,pitch:53,start:0,dur:2,staff:2},
 {id:'n6',m:2,pitch:55,start:2,dur:2,staff:2}
];
const lessons=[
 {chapter:'review',title:'認識三個編輯階段與小節清單',stage:'review',hint:'先看「辨識檢查／音符編輯／驗證匯出」三個階段，再選取第 2 小節。',action:'measure',target:'measure-2'},
 {chapter:'review',title:'對照原始譜面與辨識音符',stage:'review',hint:'觀察原譜：第 2 小節藍色音符需要核對。點選「音符編輯」進入修正。',action:'editstage',target:'stage-edit'},
 {chapter:'edit',title:'音高錯誤：向上拖曳一個音',stage:'edit',hint:'把亮起的藍色音符向上拖曳兩個半音（D5 → E5）。',action:'pitch',target:'note-n1'},
 {chapter:'edit',title:'起始拍錯誤：水平移動音符',stage:'edit',hint:'將亮起的藍色音符向右拖曳約半拍。',action:'start',target:'note-n3'},
 {chapter:'edit',title:'時值錯誤：拖曳音符右側邊界',stage:'edit',hint:'抓住音符的最右邊，向右延長半拍。',action:'duration',target:'note-n4'},
 {chapter:'advanced',title:'漏掉音符：在空白處雙擊',stage:'edit',hint:'在 Piano Roll 的空白處快速雙擊，新增一個音符草稿。',action:'add',target:'roll'},
 {chapter:'advanced',title:'刪除多餘音符',stage:'edit',hint:'先選取新的音符，再按「刪除音符 (D)」。',action:'delete',target:'delete'},
 {chapter:'advanced',title:'框選多個音符並批次移動',stage:'edit',hint:'點擊「框選」後，於 Piano Roll 空白處拖曳框住兩個以上音符，再按批次套用。',action:'bulk',target:'marquee'},
 {chapter:'advanced',title:'Tie 合併：相鄰且同音才適用',stage:'edit',hint:'先確認條件，點「Tie (T)」看示範提醒。',action:'tie',target:'tie'},
 {chapter:'save',title:'MIDI 草稿：先產生 MusicXML 預覽',stage:'edit',hint:'目前音符修改只在 MIDI 草稿中。先按「產生 MusicXML 預覽」。',action:'preview',target:'preview'},
 {chapter:'save',title:'預覽確認後，確定儲存小節',stage:'edit',hint:'按「確定儲存小節」，將此小節變更寫入修正版 MusicXML。',action:'commit',target:'commit'},
 {chapter:'export',title:'執行整份樂譜匯出前診斷',stage:'export',hint:'切到「驗證匯出」，按「重新檢查」。',action:'diagnostics',target:'diagnostics'},
 {chapter:'export',title:'產生 MuseScore 驗證檔',stage:'export',hint:'檢查通過後按「產生 MuseScore 驗證檔」。',action:'generate',target:'generate'},
 {chapter:'export',title:'完成下載階段',stage:'export',hint:'點擊「下載驗證檔」體驗完成狀態；示範不會真的下載檔案。',action:'download',target:'download'}
];
const first={review:0,edit:2,advanced:5,save:9,export:11};
let lesson=0,mode='auto',running=false,timeout=null,selected='n1',selectedMeasure=2,showAll=false;
let notes=[],idSeq=7,chosen=new Set(),marquee=false,draft=false,previewed=false,committed=false,diagnosed=false,generated=false,completed=false;
let dragged=null,pointerMoved=false,visible=true,taskCompleted=false,lessonRevision=0;
let tourActive=false,tourTimeout=null,tourSaved=null,tourIndex=0;
let savedMeter=4;
const $=id=>root.querySelector('[data-rt-action="'+id+'"]');
const stageButton=id=>root.querySelector('[data-rt-stage="'+id+'"]');
function cloneNotes(){return base.map(n=>({...n}));}
function resetData(){savedMeter=saveFlow?3:4;notes=cloneNotes();idSeq=7;chosen.clear();selected='n1';selectedMeasure=2;marquee=false;draft=false;previewed=false;committed=false;diagnosed=false;generated=false;completed=false;}
function node(tag,attr,parent,txt){const e=document.createElementNS(svgNS,tag);Object.entries(attr||{}).forEach(([k,v])=>e.setAttribute(k,String(v)));if(txt!=null)e.textContent=txt;if(parent)parent.append(e);return e;}
function pitchName(n){return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][((n%12)+12)%12]+(Math.floor(n/12)-1);}
function clamp(n,a,b){return Math.max(a,Math.min(b,n));}
// Input is always a literal number or simple rational. Do not evaluate expressions.
// Fractions are represented as numbers internally; the UI preserves common
// rational values such as 1/3 and 2/3 when displaying them.
function parseBeat(value){
 const input=String(value).trim().replace('／','/');
 // beatText emits mixed fractions such as 2+1/2. Accept that exact
 // representation as well, without evaluating arbitrary expressions.
 const mixed=/^([+-]?)(\d+)\s*\+\s*(\d+)\s*\/\s*(\d+)$/.exec(input);
 if(mixed){
  const whole=Number(mixed[2]),num=Number(mixed[3]),den=Number(mixed[4]);
  if(!Number.isFinite(whole)||!Number.isFinite(num)||!Number.isFinite(den)||den===0||num>=den)return null;
  const result=(mixed[1]==='-'?-1:1)*(whole+num/den);
  return Number.isFinite(result)?result:null;
 }
 const match=/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:\s*\/\s*(\d+(?:\.\d*)?|\.\d+))?$/.exec(input);
 if(!match)return null;
 const denominator=match[2]===undefined?1:Number(match[2]);
 const number=Number(match[1]);
 if(!Number.isFinite(number)||!Number.isFinite(denominator)||denominator===0)return null;
 const result=number/denominator;
 return Number.isFinite(result)?result:null;
}
function beatText(value){
 if(!Number.isFinite(value))return String(value);
 if(Math.abs(value-Math.round(value))<1e-8)return String(Math.round(value));
 if(watchMode&&Math.abs(value*2-Math.round(value*2))<1e-8)return String(value);
 const sign=value<0?'-':'',abs=Math.abs(value);
 const whole=Math.floor(abs),remainder=abs-whole;
 for(let den=2;den<=48;den++){
  const num=Math.round(remainder*den);
  if(num>0&&num<den&&Math.abs(remainder-num/den)<1e-8){
   const gcd=(a,b)=>b?gcd(b,a%b):a;
   const divisor=gcd(num,den);
   return sign+(whole?whole+'+':'')+(num/divisor)+'/'+(den/divisor);
  }
 }
 return String(Number(value.toFixed(8)));
}
function feedback(msg,isError=false){const e=get('feedback');e.textContent=msg;e.classList.toggle('is-error',isError);const label=get('inspector-status');if(label)label.textContent=msg;}
function setMode(modeName){
 mode=modeName;root.dataset.phase=mode==='auto'?'demo':mode==='guided'?'practice':'free';
 all('mode').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.rtMode===mode)));
 get('pointer').style.display=mode==='auto'?'block':'none';
 get('pointer-label').style.display=mode==='auto'?'block':'none';
 get('play').hidden=mode==='free';
 get('skip').hidden=mode!=='auto';
 get('phase-label').textContent=mode==='auto'?'① 示範播放中':mode==='guided'?'② 請親自操作':'自由操作';
}
function drawScore(){
 const s=get('score');s.replaceChildren();node('rect',{x:0,y:0,width:400,height:132,fill:'#fff'},s);
 for(let i=0;i<5;i++){node('line',{x1:15,x2:388,y1:20+i*11,y2:20+i*11,stroke:'#344154','stroke-width':1},s);node('line',{x1:15,x2:388,y1:81+i*11,y2:81+i*11,stroke:'#344154','stroke-width':1},s);}
 node('text',{x:20,y:58,'font-size':28,fill:'#1b3041'},s,'𝄞');node('text',{x:20,y:115,'font-size':24,fill:'#1b3041'},s,'𝄢');
 if(saveFlow){
  [31,92].forEach(y=>{node('text',{x:54,y,'font-size':17,'font-weight':700,fill:'#25384d'},s,'4');node('text',{x:54,y:y+21,'font-size':17,'font-weight':700,fill:'#25384d'},s,'4');});
  [105,180,255,330].forEach((x,i)=>{
   const y=[53,42,64,41][i];node('ellipse',{cx:x,cy:y,rx:7,ry:4,fill:'#25384d',transform:'rotate(-19 '+x+' '+y+')'},s);
   node('line',{x1:x+6,y1:y,x2:x+6,y2:y-28,stroke:'#25384d','stroke-width':1.5},s);
  });
  [105,255].forEach((x,i)=>{const y=103+i*11;node('ellipse',{cx:x,cy:y,rx:7,ry:4,fill:'white',stroke:'#25384d','stroke-width':1.7},s);node('line',{x1:x+6,y1:y,x2:x+6,y2:y-28,stroke:'#25384d','stroke-width':1.5},s);});
  node('line',{x1:380,x2:380,y1:20,y2:125,stroke:'#25384d','stroke-width':1.5},s);return;
 }
 [55,125,195,265,335].forEach((x,i)=>{
  const y=[53,42,64,41,53][i];
  node('ellipse',{cx:x,cy:y,rx:7,ry:4,fill:'#25384d',transform:'rotate(-19 '+x+' '+y+')'},s);
  node('line',{x1:x+6,y1:y,x2:x+6,y2:y-30,stroke:'#25384d','stroke-width':1.7},s);
  node('ellipse',{cx:x,cy:100+(i%3)*10,rx:7,ry:4,fill:'#25384d'},s);
  node('line',{x1:x+6,y1:100+(i%3)*10,x2:x+6,y2:72+(i%3)*10,stroke:'#25384d','stroke-width':1.7},s);
 });
}
function drawMeasures(){
 const target=get('measures');target.replaceChildren();
 (showAll?[1,2,3,4]:[2]).forEach(num=>{
  const b=document.createElement('button');b.type='button';b.dataset.measure=num;b.dataset.rtTarget='measure-'+num;
  b.className=num===2&&!exportFlow?'':'healthy';b.setAttribute('aria-current',String(num===selectedMeasure));
  const strong=document.createElement('strong');strong.textContent='第 '+num+' 小節';
  const badge=document.createElement('small');badge.textContent=num===2 && !committed?'1 項需確認':'未發現異常';
  const desc=document.createElement('span');desc.textContent=(saveFlow&&num===2?savedMeter+'/4':'4/4')+' · 4 拍';desc.style.fontSize='10px';
  b.append(strong,badge,desc);b.addEventListener('click',()=>{
   selectedMeasure=num;drawMeasures();renderHeader();
   if(mode==='guided'&&lessons[lesson].action==='measure'&&num===2)complete('已選取需要核對的第 2 小節。');
   else feedback('已選取第 '+num+' 小節；教學音符以第 2 小節為例。');
  });target.append(b);
 });
 get('measurecount').textContent=(showAll?'4':'1')+'／4';
}
function renderHeader(){
 get('measuretitle').textContent='第 '+selectedMeasure+' 小節 · '+(saveFlow?savedMeter:4)+'/4';
 get('beats').textContent='預期 '+(saveFlow?savedMeter:4)+' 拍 · 實際時間位置最遠 4 拍';
 get('summary').textContent='共 4 小節 · '+(committed?0:1)+' 小節需確認 · '+(committed?0:1)+' 項提示';
 if(saveFlow){get('warning').textContent=committed?'此小節已寫入修正版 MusicXML；原始 HOMR 檔未修改。':savedMeter===3?'超出拍號：音符延伸至第 4 拍。':'小節範圍已符合 4/4；尚未寫回 MusicXML。';return;}
 get('warning').textContent=committed?'第 2 小節已正式儲存；原始 HOMR 檔不會被覆蓋。':'第 2 小節有辨識異常：需依照原始譜面確認音高與時值。';
}
const originX=45,beatPx=101,staffTop=35,pitchPx=6.5;
function noteGeometry(n){
 return {
  x:originX+n.start*beatPx,
  y:staffTop+(n.staff===2?79:0)+(n.staff===2?60-n.pitch:79-n.pitch)*pitchPx,
  width:Math.max(15,n.dur*beatPx-5),
  height:17
 };
}
function setNoteRectangle(rect,n){
 const {x,y,width,height}=noteGeometry(n);
 rect.setAttribute('x',x);rect.setAttribute('y',y);
 rect.setAttribute('width',width);rect.setAttribute('height',height);
 rect.setAttribute('aria-label',pitchName(n.pitch)+'，'+n.start+' 拍，長度 '+n.dur+' 拍');
}
function selectionStatus(){
 const count=chosen.size;
 get('marquee-status').textContent=watchMode?'已選 '+count+' 個音符':count?'已選 '+count+' 個音符':'尚未框選音符';
 get('selected').textContent=count>=2?'批次選取 '+count+' 個音符':get('selected').textContent;
 const button=$('marquee');
 button.setAttribute('aria-pressed',String(marquee));
 button.textContent=marquee?'結束框選模式':'框選音符';
}
function activateMarquee(enabled){
 marquee=enabled;
 selectionStatus();
 makeRoll();
}
function drawMeterBoundary(s){
 const x=originX+savedMeter*beatPx;
 const shade=node('rect',{x,y:20,width:490-x,height:191,fill:'#f7dfd6',opacity:.7,'data-rt-meter-overflow':'','pointer-events':'none'},s);
 shade.style.x=x+'px';shade.style.width=(490-x)+'px';
 const group=node('g',{'data-rt-meter-boundary':'','data-beats':savedMeter,transform:'translate('+x+' 0)','pointer-events':'none'},s);
 group.style.transform='translateX('+x+'px)';
 node('line',{x1:0,x2:0,y1:20,y2:211,stroke:'#c45d37','stroke-width':3},group);
 node('text',{x:-5,y:207,'text-anchor':'end','font-size':10,fill:'#a34d2e'},group,'小節結束');
}
function extendMeterBoundary(){
 const x=originX+savedMeter*beatPx,shade=get('meter-overflow'),group=get('meter-boundary');
 if(!shade||!group){makeRoll();return;}
 shade.setAttribute('x',x);shade.setAttribute('width',490-x);shade.style.x=x+'px';shade.style.width=(490-x)+'px';
 group.dataset.beats=String(savedMeter);group.setAttribute('transform','translate('+x+' 0)');group.style.transform='translateX('+x+'px)';
}
function makeRoll(){
 const s=get('roll');
 if(!s.dataset.interactionsReady){
  // Keep listeners attached to the persistent root SVG across redraws;
  // assignment via onpointerdown is not consistently recognized in engines.
  s.addEventListener('pointerdown',handleGridDown);
  s.addEventListener('dblclick',handleDouble);
  s.dataset.interactionsReady='1';
 }
 s.replaceChildren();
 node('rect',{x:0,y:0,width:520,height:230,fill:'#f7fafc'},s);
 for(let i=0;i<5;i++){
  const x=originX+i*beatPx;
  node('line',{x1:x,y1:20,x2:x,y2:211,stroke:'#bac9d7','stroke-width':1,'pointer-events':'none'},s);
  node('text',{x:x+3,y:15,'font-size':10,fill:'#687f92','pointer-events':'none'},s,String(i));
 }
 for(let i=0;i<21;i++)node('line',{x1:originX,y1:24+i*8,x2:490,y2:24+i*8,stroke:'#dde6ed','stroke-width':.8,'pointer-events':'none'},s);
 if(saveFlow)drawMeterBoundary(s);
 const filter=get('staff').value;
 notes.filter(n=>n.m===selectedMeasure&&(filter==='all'||String(n.staff)===filter)).forEach(n=>{
  const g=noteGeometry(n);
  const marked=chosen.has(n.id)||selected===n.id;
  const rect=node('rect',{x:g.x,y:g.y,width:g.width,height:g.height,rx:4,
   fill:n.staff===2?'#29957e':'#4f85c7',stroke:marked?'#f5ae28':'none','stroke-width':marked?3:0,
   'data-id':n.id,'data-rt-target':'note-'+n.id,tabindex:0,role:'button',
   'aria-label':pitchName(n.pitch)+'，'+n.start+' 拍，長度 '+n.dur+' 拍'},s);
  rect.classList.add('rt-note');
  rect.addEventListener('click',event=>{
   if(marquee||event.shiftKey){
    if(chosen.has(n.id))chosen.delete(n.id);else chosen.add(n.id);
    selectionStatus();makeRoll();
    feedback('目前已選取 '+chosen.size+' 個音符；可再按住 Shift 點選其他音符，或使用「批次調整」。');
    return;
   }
   selected=n.id;chosen.clear();updateInspector();selectionStatus();makeRoll();
   if(mode!=='auto')feedback('已選取 '+pitchName(n.pitch)+'。在音符左側拖曳改音高或起始拍，右緣拖曳改時值。');
  });
  rect.addEventListener('keydown',event=>{
   if(event.key==='Enter'||event.key===' '){
    event.preventDefault();selected=n.id;updateInspector();selectionStatus();makeRoll();
   }
  });
  rect.addEventListener('pointerdown',event=>{
   if(marquee||event.shiftKey)return; // The SVG handles rectangular selection.
   notePointerDown(event,n,rect);
  });
 });
 if(marquee)node('text',{x:330,y:221,'font-size':10,fill:'#24788c','pointer-events':'none'},s,'框選模式：拖曳圈選音符');
 selectionStatus();
}
function handleDouble(e){
 if(mode==='auto'||marquee||e.shiftKey)return;
 const s=get('roll');
 if(e.target.closest?.('[data-id]'))return;
 const p=svgPoint(e,s);
 addNote(clamp(Math.round((p.x-originX)/beatPx*4)/4,0,3.75),Math.round(70-(p.y-40)/pitchPx),1);
 if(mode==='guided'&&lessons[lesson].action==='add')complete('雙擊新增成功！音符只存在模擬 MIDI 草稿。');
 else feedback('已在空白位置新增音符。');
}
function svgPoint(e,s){
 const r=s.getBoundingClientRect();
 if(!r.width||!r.height)return{x:0,y:0};
 return{x:(e.clientX-r.left)*520/r.width,y:(e.clientY-r.top)*230/r.height};
}
function addNote(start,pitch,staff){
 const n={id:'n'+idSeq++,m:2,pitch:clamp(pitch,52,88),start,dur:1,staff};
 notes.push(n);selected=n.id;draft=true;previewed=false;committed=false;
 makeRoll();updateInspector();renderDraft();
}
function handleGridDown(e){
 if(mode==='auto'||e.button!==0)return;
 const s=get('roll');
 const onNote=Boolean(e.target.closest?.('[data-id]'));
 // Dragging an empty part of the grid always allows marquee selection,
 // without first finding the button. Explicit marquee and Shift can also
 // start over a note; normal note drags remain unaffected.
 if(onNote&&!marquee&&!e.shiftKey)return;
 e.preventDefault();
 const start=svgPoint(e,s);
 const box=node('rect',{x:start.x,y:start.y,width:0,height:0,fill:'#86b7ff','fill-opacity':.22,
  stroke:'#2563eb','stroke-width':1.5,'stroke-dasharray':'5 3','pointer-events':'none'},s);
 const previous=new Set(chosen);
 let draggedEnough=false;
 if(s.setPointerCapture)s.setPointerCapture(e.pointerId);
 const move=event=>{
  const p=svgPoint(event,s);
  const left=Math.min(start.x,p.x),top=Math.min(start.y,p.y);
  const width=Math.abs(start.x-p.x),height=Math.abs(start.y-p.y);
  if(width>5||height>5)draggedEnough=true;
  box.setAttribute('x',left);box.setAttribute('y',top);
  box.setAttribute('width',width);box.setAttribute('height',height);
 };
 const cleanup=event=>{
  s.removeEventListener('pointermove',move);
  s.removeEventListener('pointerup',finish);
  s.removeEventListener('pointercancel',cancel);
  if(s.hasPointerCapture?.(e.pointerId))s.releasePointerCapture(e.pointerId);
 };
 const cancel=event=>{cleanup(event);box.remove();};
 const finish=event=>{
  const p=svgPoint(event,s);
  const left=Math.min(start.x,p.x),right=Math.max(start.x,p.x);
  const top=Math.min(start.y,p.y),bottom=Math.max(start.y,p.y);
  cleanup(event);
  if(!draggedEnough){
   if(onNote){
    const id=e.target.dataset.id;
    if(chosen.has(id))chosen.delete(id);else chosen.add(id);
   }else if(!e.shiftKey)chosen.clear();
  }else{
   const filter=get('staff').value;
   const found=notes.filter(n=>{
    if(n.m!==selectedMeasure||(filter!=='all'&&String(n.staff)!==filter))return false;
    const r=noteGeometry(n);
    return r.x<right&&r.x+r.width>left&&r.y<bottom&&r.y+r.height>top;
   }).map(n=>n.id);
   chosen=e.shiftKey?new Set([...previous,...found]):new Set(found);
  }
  selectionStatus();makeRoll();
  feedback(chosen.size?
   '框選完成：已選 '+chosen.size+' 個音符。可在下方「批次調整」輸入拍數並套用。':
   '未選到音符。請在空白處拖出涵蓋音符的選取框，或按 Shift 點選多個音符。');
 };
 s.addEventListener('pointermove',move);
 s.addEventListener('pointerup',finish);
 s.addEventListener('pointercancel',cancel);
}
function notePointerDown(e,n,el){
 if(mode==='auto'||marquee||e.button!==0)return;
 e.preventDefault();e.stopPropagation();
 selected=n.id;chosen.clear();selectionStatus();updateInspector();
 const s=get('roll'),start=svgPoint(e,s),g=noteGeometry(n);
 const edge=g.x+g.width-start.x<18?'duration':'body';
 const original={pitch:n.pitch,start:n.start,dur:n.dur};
 let axis=null,moved=false;
 // Follow the pointer even when it crosses an SVG boundary, embedded iframe
 // child, or a note edge. Window listeners remain active while the gesture runs.
 try { if(s.setPointerCapture)s.setPointerCapture(e.pointerId); } catch(_) {}
 const move=event=>{
  const current=svgPoint(event,s);
  const dx=current.x-start.x,dy=current.y-start.y;
  if(!moved&&Math.hypot(dx,dy)<3)return;
  moved=true;
  if(edge==='duration'){
   n.dur=clamp(Math.round((original.dur+dx/beatPx)*4)/4,.25,3);
  }else{
   if(!axis)axis=Math.abs(dx)>Math.abs(dy)*1.4?'horizontal':'vertical';
   if(axis==='horizontal')n.start=clamp(Math.round((original.start+dx/beatPx)*4)/4,0,3.75);
   else n.pitch=clamp(original.pitch-Math.round(dy/pitchPx),52,88);
  }
  // Keep the same SVG element alive throughout the gesture. Rebuilding the
  // SVG on every pointermove invalidated event targets/pointer capture.
  setNoteRectangle(el,n);
 };
 const cleanup=event=>{
  window.removeEventListener('pointermove',move);
  window.removeEventListener('pointerup',finish);
  window.removeEventListener('pointercancel',cancel);
  try { if(s.hasPointerCapture?.(e.pointerId))s.releasePointerCapture(e.pointerId); } catch(_) {}
 };
 const cancel=event=>{
  cleanup(event);Object.assign(n,original);makeRoll();updateInspector();
 };
 const finish=event=>{
  // Use the final pointer position even when the browser coalesces move events.
  move(event);
  cleanup(event);
  const changed=n.pitch!==original.pitch||n.start!==original.start||n.dur!==original.dur;
  if(changed){
   draft=true;previewed=false;committed=false;renderDraft();
   const task=lessons[lesson];
   const correct=task.action==='pitch'&&n.id==='n1'&&n.pitch===76
    ||task.action==='start'&&n.id==='n3'&&n.start>=2.5
    ||task.action==='duration'&&n.id==='n4'&&n.dur>=1.5;
   if(mode==='guided'&&correct)complete('拖曳成功！目前修改已進入 MIDI 草稿。');
   else feedback('音符已修改：'+pitchName(n.pitch)+'，起始 '+beatText(n.start)+' 拍，長度 '+beatText(n.dur)+' 拍。');
  }
  makeRoll();updateInspector();
 };
 window.addEventListener('pointermove',move);
 window.addEventListener('pointerup',finish);
 window.addEventListener('pointercancel',cancel);
}
function updateInspector(){
 const l=get('note-list');l.replaceChildren();
 notes.forEach(n=>{const opt=document.createElement('option');opt.value=n.id;opt.textContent=watchMode?(n.staff===2?'左手':'右手')+' · '+pitchName(n.pitch)+' · '+beatText(n.start)+' + '+beatText(n.dur)+' 拍':pitchName(n.pitch)+' · 第 '+n.m+' 小節 · '+beatText(n.start)+'+'+beatText(n.dur)+' 拍';l.append(opt)});
 if(!notes.some(n=>n.id===selected))selected=notes[0]?.id||'';
 l.value=selected;
 const n=notes.find(n=>n.id===selected);if(!n)return;
 get('note-staff').value=String(n.staff);get('pitch').value=pitchName(n.pitch);get('start').value=beatText(n.start);get('duration').value=beatText(n.dur);
 const name=pitchName(n.pitch),parts=/^([A-G])(♯?)(-?\d+)$/.exec(name);
 if(parts){get('pitch-step').value=parts[1];get('pitch-alter').value=parts[2]?'1':'0';get('pitch-octave').value=parts[3];}
 get('inspector-selection').textContent='選取 '+name+' / 譜表 '+n.staff+' / 聲部 1';
 get('selected').textContent='已選：'+name;
}
function parsePitch(s){
 const found=/^([A-G])([#♯b♭]?)(-?\d+)$/.exec(String(s).trim().toUpperCase());if(!found)return null;
 const map={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
 return (Number(found[3])+1)*12+map[found[1]]+(found[2]==='#'||found[2]==='♯'?1:found[2]==='B'||found[2]==='♭'?-1:0);
}
function renderDraft(){
 if(saveFlow){get('draft').textContent=committed?'✓ 此小節已寫入修正版 MusicXML；原始 HOMR 檔未修改。':draft?'已儲存此小節 4/4 草稿；尚未寫回 MusicXML。':'尚未修改此小節 MIDI 草稿';return;}
 get('draft').textContent=committed?'✓ 已正式寫入修正版 MusicXML':previewed?'✓ MusicXML 小節預覽完成，仍須確定儲存':draft?'MIDI 草稿已修改，尚未寫回 MusicXML':'MIDI 草稿：尚未修改';
}
function applyTaskVisual(i){
 resetData();const t=lessons[i];
 if(i>=1){selectedMeasure=2;}
 if(i>=3){notes[0].pitch=76;draft=true;}
 if(i>=4){notes[2].start=2.5;draft=true;}
 if(i>=5){notes[3].dur=1.5;draft=true;}
 if(i>=6){notes.push({id:'n7',m:2,pitch:71,start:3.5,dur:.5,staff:1});idSeq=8;selected='n7';draft=true;}
 if(i>=7){notes=notes.filter(n=>n.id!=='n7');selected='n1';draft=true;}
 if(i>=8){notes[0].start=.5;notes[1].start=1.5;notes[1].pitch=notes[0].pitch;draft=true;chosen=new Set(['n1','n2']);selected='n1';}
 if(i>=10)previewed=true;
 if(i>=11){committed=true;previewed=true;draft=false;}
 if(i>=12)diagnosed=true;
 if(i>=13)generated=true;
 if(exportFlow){
  // All edits have already been saved; the final export is not yet generated.
  notes=cloneNotes();notes[0].pitch=77;
  notes.slice(0,4).forEach((n,k)=>{n.start=k;n.dur=1;});
  selected='n1';chosen.clear();draft=false;previewed=false;committed=true;diagnosed=false;generated=false;completed=false;showAll=true;
 }
 if(saveFlow){
  // A complete four-beat source measure; only the recognized meter is wrong.
  notes.slice(0,4).forEach((n,k)=>{n.start=k;n.dur=1;});
  notes[4].start=0;notes[4].dur=2;notes[5].start=2;notes[5].dur=2;
  chosen.clear();selected='n4';draft=false;previewed=false;committed=false;
  get('meter-num').value='3';get('meter-den').value='4';
 }
}
function setWorkflow(w){
 root.dataset.workflow=w;all('stage').forEach(b=>{if(b.dataset.rtStage===w)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
 get('hint').textContent=w==='review'?'先選小節，對照原始譜面與 Piano Roll。':w==='edit'?'拖曳音高、起點、時值；修改先存 MIDI 草稿。':'重新檢查整份樂譜，再產生 MuseScore 驗證檔。';
}
function updateTask({reset=true}={}){
 const t=lessons[lesson];if(reset)applyTaskVisual(lesson);
 setWorkflow(t.stage);
 get('task').textContent=t.title;get('instruction').textContent=t.hint;
 if(window.parent!==window)window.parent.postMessage({type:'pss-course-chapter',chapter:t.chapter},location.origin);
 get('count').textContent='單元 '+(Object.keys(first).indexOf(t.chapter)+1)+' / 5';
 get('progress').textContent=(lesson+1)+' / '+lessons.length;
 all('chapter').forEach(b=>{if(b.dataset.rtChapter===t.chapter)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
 showAll=t.action==='measure'&&!reviewFlow?true:showAll;get('showall').checked=showAll;
 drawMeasures();renderHeader();drawScore();makeRoll();updateInspector();renderDraft();
 selectionStatus();
 get('diagnostics').textContent=diagnosed?'✓ 小節拍數與 MIDI 時間回讀檢查通過（示範）':'尚未重新檢查。';
 get('export-status').textContent=generated?'✓ 已產生 MuseScore 驗證檔（僅示範，不會真的下載）':'此處不會真的建立或下載檔案。';
 if(exportFlow){$('download').hidden=!generated;$('generate').disabled=false;get('export-status').textContent=generated?'已通過音符時間回讀驗證，請下載並使用 MuseScore 開啟確認。':'所有小節修改已儲存；請執行匯出前檢查。';}
 get('play').textContent=running?'Ⅱ 暫停示範':'▶ 重看這個任務';
 root.querySelectorAll('.rt-active-target').forEach(el=>el.classList.remove('rt-active-target'));
 const target=root.querySelector('[data-rt-target="'+t.target+'"]')||
  (t.target==='roll'?get('roll'):t.target==='delete'?$('delete'):t.target==='marquee'?$('marquee'):t.target==='tie'?$('tie'):
   t.target.startsWith('stage-')?stageButton(t.target.slice(6)):t.target==='preview'?$('preview'):t.target==='commit'?$('commit'):t.target==='diagnostics'?$('diagnostics'):t.target==='generate'?$('generate'):t.target==='download'?$('download'):null);
 if(target){target.classList.add('rt-active-target');if(mode==='auto'&&!watchMode)requestAnimationFrame(()=>pointAt(target,t.hint));}
 feedback(mode==='guided'?'輪到你操作：'+t.hint:mode==='free'?'自由練習：所有修改會保留，除非主動按重設。':'請先觀看完整示範，結束後會自動進入你的操作回合。');
}
function pointAt(target,text){
 if(!target)return;const box=get('app').getBoundingClientRect(),r=target.getBoundingClientRect();
 if(!r.width||!r.height)return;
 const x=clamp(r.left-box.left+Math.min(r.width/2,70),2,box.width-20),y=clamp(r.top-box.top+Math.min(r.height/2,20),3,box.height-32);
 if(watchMode){moveDemoCursor({x,y},text);return;}
 get('pointer').style.transform='translate('+x+'px,'+y+'px)';
 const tx=clamp(x+18,10,box.width-190),ty=clamp(y+26,6,box.height-65);
 get('pointer-label').style.left=tx+'px';get('pointer-label').style.top=ty+'px';get('pointer-label').textContent=text;
}
function complete(msg){
 taskCompleted=true;
 feedback('✓ '+msg+'　你可以繼續自由調整，或按「下個任務」。');
 get('phase-label').textContent='✓ 任務完成';
 // Do not auto-advance or reset user edits; moving on is a deliberate action.
}

const watchParams=new URLSearchParams(location.search);
const watchMode=watchParams.get('watch')==='1';
const watchChapter=['review','edit','advanced','save','export'].includes(watchParams.get('chapter'))?watchParams.get('chapter'):'review';
const saveFlow=watchMode&&watchChapter==='save';
const exportFlow=watchMode&&watchChapter==='export';
const requestedDemo=exportFlow?'diagnostics':saveFlow?'meter':watchMode&&watchChapter==='advanced'&&watchParams.get('action')==='bulk'?'marquee':watchParams.get('action');
const reviewFlow=watchMode&&watchChapter==='review';
const watchGroups={
 review:['review','showall','measure','zoom','refresh','help'],
 edit:['editstage','staff','select','drag-pitch','input-pitch','drag-start','input-start','drag-duration','input-duration','note-staff'],
 advanced:['add','delete','marquee','tie'],
 save:['meter'],
 export:['diagnostics']
};
const tourSteps=[
 {lesson:0,action:'review',target:'[data-rt-stage="review"]',label:'查看辨識檢查階段'},
 {lesson:0,action:'showall',target:'[data-rt-showall]',label:'顯示全部小節'},
 {lesson:0,action:'measure',target:'[data-rt-target="measure-2"]',label:'選擇要修正的小節'},
 {lesson:1,action:'editstage',target:'[data-rt-stage="edit"]',label:'切換至音符編輯'},
 {lesson:2,action:'zoom',target:'[data-rt-zoom]',label:'放大原始掃描譜面'},
 {lesson:2,action:'staff',target:'[data-rt-staff]',label:'只顯示右手譜表'},
 {lesson:2,action:'select',target:'[data-rt-note-list]',label:'從選單選取音符'},
 {lesson:2,action:'drag-pitch',target:'[data-rt-target="note-n1"]',label:'拖曳第一個右手音符 D5 → E5'},
 {lesson:2,action:'input-pitch',target:'[data-rt-pitch]',label:'右側輸入 E5，再套用音高'},
 {lesson:3,action:'drag-start',target:'[data-rt-target="note-n3"]',label:'水平拖曳音符改變起始拍'},
 {lesson:3,action:'input-start',target:'[data-rt-start]',label:'右側輸入起始拍 1'},
 {lesson:4,action:'drag-duration',target:'[data-rt-target="note-n4"]',label:'拖曳音符右緣改變時值'},
 {lesson:4,action:'input-duration',target:'[data-rt-duration]',label:'右側輸入時值 2/3'},
 {lesson:2,action:'note-staff',target:'[data-rt-note-staff]',label:'使用右側譜表欄位'},
 {lesson:5,action:'add',target:'[data-rt-action="add"]',label:'新增漏掉的音符：複製後拖曳與直接雙擊'},
 {lesson:6,action:'delete',target:'[data-rt-action="delete"]',label:'刪除多餘的音符'},
 {lesson:7,action:'marquee',target:'[data-rt-action="marquee"]',label:'框選兩個音符與批次調整起始拍、長度'},
 {lesson:7,action:'bulk',target:'[data-rt-bulk-start]',label:'批次套用起始拍 +1/3'},
 {lesson:8,action:'tie',target:'[data-rt-action="tie"]',label:'合併相鄰且同音的音符'},
 {lesson:9,action:'meter',target:'[data-rt-meter-num]',label:'調整小節拍號'},
 {lesson:9,action:'preview',target:'[data-rt-action="preview"]',label:'產生 MusicXML 小節預覽'},
 {lesson:10,action:'commit',target:'[data-rt-action="commit"]',label:'確定儲存 MIDI 草稿到 MusicXML'},
 {lesson:11,action:'diagnostics',target:'[data-rt-action="diagnostics"]',label:'重新檢查整份樂譜'},
 {lesson:12,action:'generate',target:'[data-rt-action="generate"]',label:'產生 MuseScore 驗證檔'},
 {lesson:13,action:'download',target:'[data-rt-action="download"]',label:'下載驗證檔（教學模擬）'},
 {lesson:0,action:'refresh',target:'[data-rt-action="refresh"]',label:'重新分析小節'},
 {lesson:0,action:'help',target:'[data-rt-action="help"]',label:'查看操作說明'}
];
const tourSequence=watchMode?tourSteps.filter(step=>
 watchGroups[watchChapter].includes(step.action) && (!requestedDemo || step.action===requestedDemo)
):tourSteps;
const pitchWatch=action=>watchMode&&watchChapter==='edit'&&['drag-pitch','input-pitch'].includes(action);
function performTourAction(action){
 const find=id=>notes.find(n=>n.id===id);
 function choose(id){selected=id;updateInspector();makeRoll();}
 function change(id,patch){
  const n=find(id);if(!n)return;
  Object.assign(n,patch);draft=true;previewed=false;committed=false;
  makeRoll();updateInspector();renderDraft();
 }
 if(action==='review')setWorkflow('review');
 else if(action==='showall'){
  showAll=true;get('showall').checked=true;drawMeasures();
 }
 else if(action==='measure'){
  selectedMeasure=2;drawMeasures();renderHeader();
 }
 else if(action==='editstage')setWorkflow('edit');
 else if(action==='zoom'){
  get('zoom').value='150';get('zoom').dispatchEvent(new Event('input',{bubbles:true}));
 }
 else if(action==='staff'){
  get('staff').value='1';makeRoll();
 }
 else if(action==='select'){choose('n3');}
 else if(action==='drag-pitch'){choose('n1');change('n1',{pitch:pitchWatch(action)?77:76});}
 else if(action==='input-pitch'){
  choose('n1');get('pitch').value=pitchWatch(action)?'F5':'E5';doAction('apply',true);
 }
 else if(action==='drag-start'){choose('n3');change('n3',{start:2.5});}
 else if(action==='input-start'){
  choose('n3');get('start').value=watchMode?'1':'1/3';doAction('apply',true);
 }
 else if(action==='drag-duration'){choose('n4');change('n4',{dur:1.5});}
 else if(action==='input-duration'){
  choose('n4');get('duration').value='2/3';doAction('apply',true);
 }
 else if(action==='note-staff'){
  choose('n1');get('note-staff').value='2';doAction('apply',true);
 }
 else if(action==='add')doAction('add',true);
 else if(action==='delete')doAction('delete',true);
 else if(action==='marquee'){
  marquee=true;chosen=new Set(['n1','n2']);makeRoll();selectionStatus();
 }
 else if(action==='bulk'){
  chosen=new Set(['n1','n2']);
  get('bulk-start').value='+1/3';makeRoll();doAction('bulk',true);
 }
 else if(action==='tie')doAction('tie',true);
 else if(action==='meter'){
  get('meter-num').value='3';get('meter-den').value='4';doAction('meter',true);
 }
 else if(action==='preview')doAction('preview',true);
 else if(action==='commit')doAction('commit',true);
 else if(action==='diagnostics')doAction('diagnostics',true);
 else if(action==='generate')doAction('generate',true);
 else if(action==='download')doAction('download',true);
 else if(action==='refresh'||action==='help')doAction(action,true);
}
function finishTour(cancelled=false){
 if(!tourActive)return;
 clearTimeout(tourTimeout);tourTimeout=null;tourActive=false;
 const state=tourSaved;tourSaved=null;
 if(state){
  lesson=state.lesson;notes=state.notes;idSeq=state.idSeq;
  selected=state.selected;selectedMeasure=state.selectedMeasure;
  chosen=state.chosen;marquee=state.marquee;draft=state.draft;
  previewed=state.previewed;committed=state.committed;
  diagnosed=state.diagnosed;generated=state.generated;completed=state.completed;
  showAll=state.showAll;savedMeter=state.savedMeter;
  setMode(state.mode==='auto'?'guided':state.mode);
  get('staff').value=state.staff;
  get('zoom').value=state.zoom;
  get('meter-num').value=state.meterNum;
  get('meter-den').value=state.meterDen;
  get('bulk-start').value=state.bulk;
  updateTask({reset:false});
  get('zoom').dispatchEvent(new Event('input',{bubbles:true}));
 }
 get('tour').textContent='▶ 完整功能巡覽';
 get('tour-status').textContent=cancelled?'已停止巡覽，原本的音符修改已保留。':'巡覽完成！所有工具都已示範，可以自己操作，也可以重新播放。';
 feedback(cancelled?'巡覽已停止；原本的編輯資料已恢復。':'完整功能示範結束。現在可以用滑鼠拖曳，或在右側填入 1/3、2/3 等拍數自由練習。');
}

/* Animated cursor gestures are separate from the note data mutations.
   Users should see WHERE a note is dragged or WHERE a numeric value is typed,
   not just a cursor teleporting to an already changed result. */
let motionLayer=null,motionPath=null,motionAnchor=null;
let cursorMotion=null;
function ensureMotionLayer(){
 if(motionLayer)return;
 const app=get('app');
 motionLayer=document.createElementNS(svgNS,'svg');
 motionLayer.setAttribute('class','rt-motion-layer');
 motionLayer.setAttribute('aria-hidden','true');
 motionPath=document.createElementNS(svgNS,'path');
 motionPath.setAttribute('class','rt-motion-path');
 motionAnchor=document.createElementNS(svgNS,'circle');
 motionAnchor.setAttribute('class','rt-motion-anchor');
 motionAnchor.setAttribute('r','5');
 motionLayer.append(motionPath,motionAnchor);
 app.insertBefore(motionLayer,get('pointer'));
}
function demoTargetPoint(element,edge=false){
 const app=get('app').getBoundingClientRect(),r=element.getBoundingClientRect();
 return {
  x:clamp(r.left-app.left+(edge?Math.max(3,r.width-5):Math.min(r.width*.5,70)),2,app.width-20),
  y:clamp(r.top-app.top+Math.min(r.height*.5,20),3,app.height-32)
 };
}
function moveDemoCursor(point,label){
 const app=get('app').getBoundingClientRect();
 const straight=get('pointer').classList.contains('rt-dragging')||Boolean(get('app').style.getPropertyValue('--rt-motion-duration').trim());
 if(window.pssCreateCursorMotion&&!straight){
  cursorMotion??=window.pssCreateCursorMotion(get('pointer'),get('pointer-label'),get('app'));
  cursorMotion.move(point);
 }else{
  cursorMotion?.move(point,{straight:true});
  get('pointer').style.transform='translate('+point.x+'px,'+point.y+'px)';
 }
 get('pointer-label').style.left=clamp(point.x+18,10,app.width-190)+'px';
 get('pointer-label').style.top=clamp(point.y+26,6,app.height-65)+'px';
 get('pointer-label').textContent=label;
}
function drawDemoPath(start,end){
 ensureMotionLayer();
 const app=get('app').getBoundingClientRect();
 motionLayer.setAttribute('viewBox','0 0 '+Math.max(1,app.width)+' '+Math.max(1,app.height));
 motionPath.setAttribute('d','M'+start.x+' '+start.y+' L'+end.x+' '+end.y);
 motionAnchor.setAttribute('cx',start.x);
 motionAnchor.setAttribute('cy',start.y);
 motionLayer.style.opacity='1';
}
function resetMotionPath(){
 get('pitch-menu').hidden=true;get('pitch-step').classList.remove('rt-demo-selecting');
 get('app').classList.remove('rt-pitch-menu-open');
 get('pitch-menu').querySelectorAll('.rt-pitch-hover').forEach(e=>e.classList.remove('rt-pitch-hover'));
 get('app').style.removeProperty('--rt-motion-duration');
 get('pointer').classList.remove('rt-demo-click');
 if(motionLayer)motionLayer.style.opacity='0';
 root.querySelectorAll('.rt-typing,.rt-demo-selecting').forEach(e=>{e.classList.remove('rt-typing','rt-demo-selecting');if(e===document.activeElement)e.blur();});
}
function scheduleTour(fn,delay){clearTimeout(tourTimeout);tourTimeout=setTimeout(()=>{if(tourActive)fn();},delay);}
function finishWatchScene(){
 // Keep the finished pitch/timing change visible before the next loop.
 resetMotionPath();
 scheduleTour(()=>{tourIndex++;runTourStep();},requestedDemo?1750:950);
}
function resetReviewView(){
 get('app').classList.remove('rt-review-show-output');
 get('review-output').hidden=true;get('review-filelist').hidden=true;
 get('review-caption').hidden=true;get('review-back').hidden=true;
}
function reviewCaption(label,body,tone='neutral'){
 const caption=get('review-caption');caption.hidden=false;caption.dataset.tone=tone;
 get('review-label').textContent=label;get('review-text').textContent=body;
 get('tour-status').textContent=label+'：'+body;
}
function reviewPoint(el,label){
 root.querySelectorAll('.rt-active-target').forEach(e=>e.classList.remove('rt-active-target'));
 el.classList.add('rt-active-target');pointAt(el,label);
}
function runReviewFlow(){
 resetReviewView();lesson=0;applyTaskVisual(0);showAll=false;updateTask({reset:false});
 get('review-back').hidden=false;get('task').textContent='辨識結果檢查';
 root.querySelectorAll('.rt-active-target').forEach(e=>e.classList.remove('rt-active-target'));
 reviewCaption('待確認 · 1／4','預設只列出有提示、需人工核對的小節。');
 reviewPoint(get('showall'),'顯示全部小節（未勾選）');
 scheduleTour(()=>{
  showAll=true;get('showall').checked=true;drawMeasures();
  reviewCaption('全部小節 · 4／4','勾選後列出全部四個小節；第 2 小節仍標示需確認。');
  reviewPoint(get('showall'),'✓ 已勾選');
  scheduleTour(()=>{
   reviewCaption('情境 A｜確認無誤','不需要修改音符時，可直接取得 HOMR 已輸出的 MusicXML。','ok');
   reviewPoint(get('review-back'),'返回譜表裁切');
   scheduleTour(()=>{
    get('app').classList.add('rt-review-show-output');get('review-output').hidden=false;
    reviewCaption('情境 A｜取得輸出檔','左側「目前專案」會顯示輸出資料夾位置。','ok');
    reviewPoint(get('review-folder'),'開啟輸出資料夾');
    scheduleTour(()=>{
     get('review-filelist').hidden=false;
     reviewCaption('情境 A｜MusicXML 已完成','在 piano_score_output 找到 piano_only_merged.musicxml；也可直接下載。','ok');
     reviewPoint(get('review-xml'),'或按「下載 MusicXML」');
     scheduleTour(()=>{
      reviewCaption('情境 B｜發現錯誤','若核對後仍需修正，重新開啟 Piano Roll，進入音符編輯。','warn');
      reviewPoint(get('review-open'),'開啟 Piano Roll 預覽');
      scheduleTour(()=>{
       get('app').classList.remove('rt-review-show-output');get('review-output').hidden=true;
       setWorkflow('review');get('review-back').hidden=false;
       reviewCaption('情境 B｜進入音符編輯','選擇待確認的小節，再切換「2 音符編輯」。','warn');
       reviewPoint(stageButton('edit'),'2 音符編輯');
       scheduleTour(()=>{
        setWorkflow('edit');
        reviewCaption('下一章｜音符編輯','現在可用 Piano Roll 拖曳音符，或在右側輸入數值修正。','warn');
        scheduleTour(runReviewFlow,2600);
       },1350);
      },1400);
     },3400);
    },1500);
   },1500);
  },2300);
 },1700);
}
function rollDemoPoint(x,y){
 const svg=get('roll'),a=get('app').getBoundingClientRect(),r=svg.getBoundingClientRect();
 const m=svg.getScreenCTM?.();
 if(m)return {x:m.a*x+m.c*y+m.e-a.left,y:m.b*x+m.d*y+m.f-a.top};
 return {x:r.left-a.left+x*r.width/520,y:r.top-a.top+y*r.height/230};
}
function watchClick(point,label,next){
 moveDemoCursor(point,label);
 scheduleTour(()=>{
  get('pointer').classList.add('rt-demo-click');
  scheduleTour(()=>{get('pointer').classList.remove('rt-demo-click');next();},180);
 },1100);
}
function animateAddMethods(){
 const source=notes.find(n=>n.id==='n1');
 const target=root.querySelector('[data-rt-target="note-n1"]');
 get('hint').textContent='方法一：先選取既有音符，再使用右側「新增音符」';
 watchClick(demoTargetPoint(target),'選取既有音符',()=>{
  selected=source.id;makeRoll();updateInspector();
  watchClick(demoTargetPoint($('add')),'新增相同音符',()=>{
   const copy={...source,id:'n'+idSeq++};notes.push(copy);selected=copy.id;draft=true;makeRoll();updateInspector();renderDraft();
   get('hint').textContent='已新增相同音高、起始拍與長度的音符；目前重疊在原音符上';
   const el=root.querySelector('[data-rt-target="note-'+copy.id+'"]');
   const g=noteGeometry(copy),start=rollDemoPoint(g.x+12,g.y+8);
   moveDemoCursor(start,'抓住重疊的新音符');
   scheduleTour(()=>{
    const end=rollDemoPoint(g.x+3*beatPx+12,g.y+8);
    get('pointer').classList.add('rt-dragging');get('app').style.setProperty('--rt-motion-duration','1100ms');
    el.style.transition='transform 1100ms cubic-bezier(.42,0,.58,1)';el.style.transform='translate('+3*beatPx+'px,0px)';
    drawDemoPath(start,end);moveDemoCursor(end,'拖曳至第 3 拍');
    scheduleTour(()=>{
     copy.start=3;get('pointer').classList.remove('rt-dragging');resetMotionPath();makeRoll();updateInspector();renderDraft();
     get('hint').textContent='方法二（推薦）：直接在想新增的位置雙擊';
     scheduleTour(()=>{
      const g=noteGeometry({start:2,pitch:79,staff:1,dur:1}),p=rollDemoPoint(g.x+2,g.y+8);
      watchClick(p,'空白處第 1 下',()=>{
       get('pointer').classList.add('rt-demo-click');
       moveDemoCursor(p,'第 2 下 · 雙擊新增');
       scheduleTour(()=>{
        get('pointer').classList.remove('rt-demo-click');addNote(2,79,1);
        get('hint').textContent='雙擊即可直接在目標位置新增四分音符，不必先複製再拖曳';
        moveDemoCursor(p,'✓ 直接新增完成');
        scheduleTour(finishWatchScene,1700);
       },180);
      });
     },1300);
    },1100);
   },1150);
  });
 });
}
function animateBulkFields(){
 const apply=$('bulk');
 function enter(field,value,label,done){
  const p=demoTargetPoint(field);moveDemoCursor(p,label);
  scheduleTour(()=>{
   field.classList.add('rt-typing','rt-demo-selecting');field.focus({preventScroll:true});field.select();
   moveDemoCursor(p,'全選原值：'+field.value);
   scheduleTour(()=>{
    field.value='';field.classList.remove('rt-demo-selecting');
    let i=0;moveDemoCursor(p,'刪除原值');
    function type(){
     if(i<value.length){field.value=value.slice(0,++i);moveDemoCursor(p,'輸入：'+field.value);scheduleTour(type,300);}
     else{field.blur();done();}
    }
    scheduleTour(type,500);
   },550);
  },1100);
 }
 function applyChange(label,done){
  watchClick(demoTargetPoint(apply),'套用至所選音符',()=>{
   doAction('bulk',true);get('hint').textContent=label;resetMotionPath();scheduleTour(done,1400);
  });
 }
 get('hint').textContent='已框選兩個音符 · 批次修改起始拍';
 enter(get('bulk-start'),'+0.5','起始拍變化',()=>{
  applyChange('兩個音符一起向右移動半拍，長度不變',()=>{
   get('hint').textContent='接著批次調整長度：起始拍變化歸零，避免再次移動';
   enter(get('bulk-start'),'0','起始拍變化歸零',()=>{
    enter(get('bulk-duration'),'+0.5','長度變化',()=>{
     applyChange('兩個音符同時延長半拍，起始位置不變',finishWatchScene);
    });
   });
  });
 });
}
function animateMeterSave(){
 const field=get('meter-num'),save=$('meter'),commit=$('commit');
 get('reference-note').textContent='原譜：4/4 拍；辨識結果誤判為 3/4 拍。';
 get('hint').textContent='偵測拍號：3/4 · 預期 3 拍，音符延伸至第 4 拍（橘色區域為超出範圍）';
 root.querySelectorAll('.rt-active-target').forEach(e=>e.classList.remove('rt-active-target'));
 const p=demoTargetPoint(field);
 scheduleTour(()=>watchClick(p,'將拍號分子由 3 改成 4',()=>{
  field.value='4';
  get('hint').textContent='修正拍號：4/4 · 尚未儲存，Piano Roll 邊界仍在第 3 拍';
  scheduleTour(()=>watchClick(demoTargetPoint(save),'儲存拍號',()=>{
   doAction('meter',true);
   get('hint').textContent='已儲存拍號：4/4 · 小節邊界向右延伸一拍，音符已納入範圍';
   scheduleTour(()=>watchClick(demoTargetPoint(commit),'確定儲存小節',()=>{
    get('hint').textContent='正在驗證並寫入修正版 MusicXML…';
    scheduleTour(()=>{
     doAction('commit',true);
     get('hint').textContent='已確定儲存小節 · 修正版 MusicXML 已寫入，原始 HOMR 檔保留';
     scheduleTour(finishWatchScene,2400);
    },850);
   }),2000);
  }),1200);
 }),1600);
}
function animateExportFlow(){
 const diagnose=$('diagnostics'),generate=$('generate'),download=$('download');
 const status=get('export-status'),result=get('diagnostics'),hint=get('hint');
 root.querySelectorAll('.rt-active-target').forEach(e=>e.classList.remove('rt-active-target'));
 hint.textContent='步驟 1｜確認所有小節已儲存，執行匯出前診斷';
 scheduleTour(()=>watchClick(demoTargetPoint(diagnose),'重新檢查',()=>{
  result.textContent='正在檢查整份樂譜…';
  scheduleTour(()=>{
   doAction('diagnostics',true);
   result.textContent='匯出檢查：0 項錯誤、0 項提醒；影響 0 小節';
   status.textContent='匯出前診斷通過。若有錯誤，請先返回對應小節修正。';
   hint.textContent='步驟 2｜檢查通過，產生 MuseScore 驗證檔';
   scheduleTour(()=>watchClick(demoTargetPoint(generate),'產生 MuseScore 驗證檔',()=>{
    generate.disabled=true;status.textContent='正在驗證 MIDI 時間並產生 MusicXML…';
    scheduleTour(()=>{
     doAction('generate',true);generate.disabled=false;download.hidden=!generated;
     status.textContent='已通過音符時間回讀驗證，請下載並使用 MuseScore 開啟確認。';
     hint.textContent='步驟 3｜驗證檔已產生，下載連結出現';
     scheduleTour(()=>watchClick(demoTargetPoint(download),'下載驗證檔',()=>{
      doAction('download',true);
      hint.textContent='匯出完成｜使用 MuseScore 開啟 MusicXML，確認最終樂譜';
      status.textContent='示範完成：正式 App 會下載 MusicXML 驗證檔；本動畫不會真的下載。';
      scheduleTour(finishWatchScene,2400);
     }),1800);
    },1400);
   }),1600);
  },900);
 }),1200);
}
function animateWatchScene(scene){
 const action=scene.action;
 if(exportFlow&&action==='diagnostics'){animateExportFlow();return;}
 if(saveFlow&&action==='meter'){animateMeterSave();return;}
 if(action==='add'){animateAddMethods();return;}
 const drag={
  'drag-pitch':{dx:0,dy:-6.5,id:'n1'},
  'drag-start':{dx:101*.5,dy:0,id:'n3'},
  'drag-duration':{dx:101*.5,dy:0,id:'n4',edge:true}
 }[action];
 if(drag){
  const el=root.querySelector('[data-rt-target="note-'+drag.id+'"]');
  if(!el){performTourAction(action);finishWatchScene();return;}
  const start=demoTargetPoint(el,drag.edge);
  // Transform the desired MIDI-grid movement to the current displayed SVG scale.
  const svg=get('roll').getBoundingClientRect();
  const end={x:start.x+drag.dx*(svg.width/520),y:start.y+drag.dy*(svg.height/230)};
  moveDemoCursor(start,'按住音符 · 開始拖曳');
  scheduleTour(()=>{
   drawDemoPath(start,end);
   get('pointer').classList.add('rt-dragging');
   // Preserve the same SVG note while the cursor drags it. The actual MIDI
   // edit is committed after releasing the cursor, just like in the App.
   const noteDx=drag.dx, noteDy=drag.dy;
   get('app').style.setProperty('--rt-motion-duration',1100+'ms');
   const originalWidth=Number(el.getAttribute('width'));
   const easing='cubic-bezier(.42,0,.58,1)';
   el.style.transition=(drag.edge?'width':'transform')+' '+1100+'ms '+easing;
   if(drag.edge)el.style.width=(originalWidth+noteDx)+'px';
   else el.style.transform='translate('+noteDx+'px,'+noteDy+'px)';
   moveDemoCursor(end,'拖曳軌跡 · '+scene.label);
   scheduleTour(()=>{
    el.style.transition='none';
    el.style.transform='';
    el.style.width='';
    get('app').style.removeProperty('--rt-motion-duration');
    performTourAction(action);
    get('pointer').classList.remove('rt-dragging');
    moveDemoCursor(end,'放開滑鼠 · 已修改音符');
    finishWatchScene();
   },1100);
  },950);
  return;
 }

 if(action==='marquee'){
  const svg=get('roll'),r=svg.getBoundingClientRect(),app=get('app').getBoundingClientRect();
  const scaleX=r.width/520,scaleY=r.height/230;
  const start=rollDemoPoint(38,40);
  const end=rollDemoPoint(245,122);
  const overlay=document.createElementNS(svgNS,'rect');
  overlay.setAttribute('x','38');overlay.setAttribute('y','40');
  overlay.setAttribute('width','0');overlay.setAttribute('height','0');
  overlay.setAttribute('fill','#7cb6fa');overlay.setAttribute('fill-opacity','.22');
  overlay.setAttribute('stroke','#2386b8');overlay.setAttribute('stroke-width','2');
  overlay.setAttribute('stroke-dasharray','5 3');overlay.setAttribute('pointer-events','none');
  svg.append(overlay);
  moveDemoCursor(start,'按住空白處 · 開始框選');
  scheduleTour(()=>{
   drawDemoPath(start,end);
   get('app').style.setProperty('--rt-motion-duration',1100+'ms');
   overlay.style.transition=['width','height'].map(prop=>prop+' '+1100+'ms cubic-bezier(.42,0,.58,1)').join(',');
   overlay.setAttribute('width','207');overlay.setAttribute('height','82');
   moveDemoCursor(end,'拖曳矩形 · 選取兩個音符');
   scheduleTour(()=>{
    overlay.remove();
    get('app').style.removeProperty('--rt-motion-duration');
    performTourAction(action);
    moveDemoCursor(end,'放開滑鼠 · 選取完成');
    scheduleTour(animateBulkFields,1000);
   },1100);
  },950);
  return;
 }
 if(action==='bulk'){
  marquee=true;chosen=new Set(['n1','n2']);makeRoll();selectionStatus();
  const field=get('bulk-start'),apply=$('bulk');
  const start=demoTargetPoint(field),end=demoTargetPoint(apply);
  moveDemoCursor(start,'批次調整 · 輸入拍點變化');
  field.classList.add('rt-typing');field.value='';
  const value='+1/3';let at=0;
  const write=()=>{
   if(at<value.length){
    field.value+=value[at++];
    moveDemoCursor(start,'輸入：'+field.value);
    scheduleTour(write,320);
   }else{
    drawDemoPath(start,end);moveDemoCursor(end,'套用至所選音符');
    scheduleTour(()=>{
     performTourAction(action);
     moveDemoCursor(end,'✓ 兩個音符同時修改');
     finishWatchScene();
    },1000);
   }
  };
  scheduleTour(write,950);
  return;
 }
 if(action==='input-pitch'){
  selected='n1';makeRoll();updateInspector();
  const field=get('pitch-step'),menu=get('pitch-menu'),option=root.querySelector('[data-rt-pitch-option="F"]'),apply=$('apply');
  const start=demoTargetPoint(field,true);
  get('hint').textContent='目前音高 E5 · 點開「音名」下拉選單';
  moveDemoCursor(start,'點開音名選單');
  scheduleTour(()=>{
   const app=get('app'),a=app.getBoundingClientRect(),r=field.getBoundingClientRect();
   menu.style.left=(r.left-a.left-app.clientLeft)+'px';
   menu.style.top=(r.bottom-a.top-app.clientTop+3)+'px';
   menu.style.width=Math.max(96,r.width)+'px';
   menu.querySelectorAll('[role="option"]').forEach(e=>e.setAttribute('aria-selected',String(e.dataset.rtPitchOption===field.value)));
   menu.hidden=false;field.classList.add('rt-demo-selecting');app.classList.add('rt-pitch-menu-open');
   get('hint').textContent='音名選單已展開 · E 為原值，接著選擇 F';
   // Hold the open dropdown before moving to the actual F option.
   scheduleTour(()=>{
    const pick=demoTargetPoint(option);moveDemoCursor(pick,'選擇 F');
    scheduleTour(()=>{
     option.classList.add('rt-pitch-hover');
     scheduleTour(()=>{
      field.value='F';get('pitch').value='F5';menu.hidden=true;field.classList.remove('rt-demo-selecting');app.classList.remove('rt-pitch-menu-open');
      option.classList.remove('rt-pitch-hover');
      get('hint').textContent='音名 F · 升降 ♮ · 八度 5，尚未套用';
      const end=demoTargetPoint(apply);drawDemoPath(pick,end);moveDemoCursor(end,'點擊「套用音符修改」');
      scheduleTour(()=>{doAction('apply',true);get('hint').textContent='已套用：E5 → F5 · Piano Roll 音高同步更新';moveDemoCursor(end,'✓ 已套用 F5');finishWatchScene();},1150);
     },650);
    },1050);
   },1050);
  },1150);
  return;
 }
 const fields={
  'input-start':{name:'start',value:'1',id:'n3'},
  'input-duration':{name:'duration',value:'2/3',id:'n4'}
 };
 if(fields[action]){
  const info=fields[action];
  selected=info.id;makeRoll();updateInspector();
  const field=get(info.name),apply=$('apply');
  const start=demoTargetPoint(field),end=demoTargetPoint(apply);
  moveDemoCursor(start,'點擊右側欄位 · '+scene.label);
  // Show the actual old value until the cursor has arrived. Select it,
  // visibly erase it, then replace the whole value from an independent buffer.
  const old=field.value;
  let letter=0;
  const typeNext=()=>{
   if(letter<info.value.length){
    field.value=info.value.slice(0,++letter);
    field.setSelectionRange(field.value.length,field.value.length);
    moveDemoCursor(start,'輸入數值：'+field.value);
    scheduleTour(typeNext,340);
   }else{
    field.blur();
    drawDemoPath(start,end);
    moveDemoCursor(end,'點擊「套用音符修改」');
    scheduleTour(()=>{
     // Apply the value visibly entered, rather than silently rewriting it.
     doAction('apply',true);
     moveDemoCursor(end,'✓ 已套用 '+info.value);
     finishWatchScene();
    },1150);
   }
  };
  scheduleTour(()=>{
   field.classList.add('rt-typing','rt-demo-selecting');
   field.focus({preventScroll:true});field.select();
   moveDemoCursor(start,'全選原值：'+old);
   scheduleTour(()=>{
    field.value='';field.classList.remove('rt-demo-selecting');
    field.setSelectionRange(0,0);
    moveDemoCursor(start,'刪除原值');
    scheduleTour(typeNext,550);
   },650);
  },1150);
  return;
 }
 const target=root.querySelector(scene.target);
 if(target)pointAt(target,'滑鼠移向：'+scene.label);
 scheduleTour(()=>{
  performTourAction(action);
  const changed=root.querySelector(scene.target)||target;
  if(changed)pointAt(changed,'✓ 已完成：'+scene.label);
  finishWatchScene();
 },1250);
}
function runTourStep(){
 if(!tourActive)return;
 if(reviewFlow){runReviewFlow();return;}
 if(tourIndex>=tourSequence.length){
  if(watchMode){tourIndex=0;runTourStep();return;}
  finishTour();return;
 }
 const originalScene=tourSequence[tourIndex];
 const scene=pitchWatch(originalScene.action)?{...originalScene,target:originalScene.action==='input-pitch'?'[data-rt-pitch-step]':originalScene.target,label:originalScene.action==='drag-pitch'?'拖曳第一個右手音符 E5 → F5':'右側選擇 F5，再套用音高'}:originalScene;
 lesson=scene.lesson;
 applyTaskVisual(lesson);
 if(pitchWatch(scene.action))notes.find(n=>n.id==='n1').pitch=76;
 if(watchMode){get('bulk-start').value='0';get('bulk-duration').value='0';get('replace-notations').checked=false;}
 updateTask({reset:false});
 if(pitchWatch(scene.action))get('reference-note').textContent='模擬原圖：第 2 小節第一顆右手音符需從 E5 修正為 F5。';
 else get('reference-note').textContent=exportFlow?'所有小節已完成核對與儲存；接著進行整份樂譜驗證。':saveFlow?'原譜：4/4 拍；辨識結果誤判為 3/4 拍。':'模擬原圖：第 2 小節有一個音符應上移至 E5，並有音符時值需要確認。';
 get('task').textContent=exportFlow?'驗證並下載 MusicXML':saveFlow?'修正拍號並儲存小節':'完整功能巡覽 · '+scene.label;
 get('instruction').textContent='示範 '+(tourIndex+1)+' / '+tourSequence.length+'，動畫期間不會修改你原有的練習資料。';
 get('tour-status').textContent='示範 '+(tourIndex+1)+'／'+tourSequence.length+'：'+scene.label;
 root.querySelectorAll('.rt-active-target').forEach(el=>el.classList.remove('rt-active-target'));
 let target=root.querySelector(scene.target);
 if(target){
  target.classList.add('rt-active-target');
  if(!watchMode)requestAnimationFrame(()=>pointAt(target,'正在示範：'+scene.label));
 }
 if(watchMode){resetMotionPath();animateWatchScene(scene);return;}
 tourTimeout=setTimeout(()=>{
  if(!tourActive)return;
  performTourAction(scene.action);
  target=root.querySelector(scene.target);
  if(target)requestAnimationFrame(()=>pointAt(target,'完成：'+scene.label));
  tourTimeout=setTimeout(()=>{tourIndex++;runTourStep();},1100);
 },1400);
}
function startTour(){
 stop();
 tourSaved={
  mode,lesson,notes:notes.map(n=>({...n})),idSeq,selected,selectedMeasure,
  chosen:new Set(chosen),marquee,draft,previewed,committed,diagnosed,generated,completed,showAll,
  staff:get('staff').value,zoom:get('zoom').value,
  meterNum:get('meter-num').value,meterDen:get('meter-den').value,savedMeter,
  bulk:get('bulk-start').value
 };
 tourActive=true;tourIndex=0;
 setMode('auto');
 get('tour').textContent='■ 停止巡覽';
 runTourStep();
}
function stop(){
 if(reviewFlow)resetReviewView();
 cursorMotion?.cancel();
 resetMotionPath();
 get('pointer').classList.remove('rt-dragging');
 if(tourActive)finishTour(true);
 running=false;clearTimeout(timeout);timeout=null;
 lessonRevision++;
 get('play').textContent='▶ 重看這個任務';
}
function demonstrationChange(){
 // All mutations below are applied only to the simulated demonstration copy.
 const action=lessons[lesson].action;
 if(action==='pitch'){notes[0].pitch=76;draft=true;}
 else if(action==='start'){notes[2].start=2.5;draft=true;}
 else if(action==='duration'){notes[3].dur=1.5;draft=true;}
 else if(action==='add'){addNote(3.5,71,1);}
 else if(action==='delete'){notes=notes.filter(n=>n.id!=='n7');selected='n1';draft=true;}
 else if(action==='bulk'){notes[0].start=.75;notes[1].start=1.75;draft=true;chosen=new Set(['n1','n2']);}
 else if(action==='tie'){
  const a=notes.find(n=>n.id==='n1'),b=notes.find(n=>n.id==='n2');
  if(a&&b&&a.pitch===b.pitch){a.dur+=b.dur;notes=notes.filter(n=>n.id!=='n2');draft=true;}
 }
 else if(action==='preview')previewed=true;
 else if(action==='commit'){previewed=true;committed=true;draft=false;}
 else if(action==='diagnostics')diagnosed=true;
 else if(action==='generate')generated=true;
 else if(action==='download')completed=true;
 renderHeader();drawMeasures();makeRoll();updateInspector();renderDraft();
 // Move the demo pointer along with the edited SVG note, not just its button.
 if(mode==='auto'&&['pitch','start','duration'].includes(action)){
  requestAnimationFrame(()=>{
   const moved=root.querySelector('[data-rt-target="'+lessons[lesson].target+'"]');
   if(moved)pointAt(moved,'完成：'+lessons[lesson].title);
  });
 }
 get('diagnostics').textContent=diagnosed?'✓ 匯出前檢查通過（教學示範）':'尚未重新檢查。';
 get('export-status').textContent=generated?'✓ 已產生驗證檔（模擬）':'不會實際下載檔案。';
}
function enterPractice(){
 stop();
 // A clean copy of this task is handed to the user. The demo copy is discarded.
 applyTaskVisual(lesson);
 setMode('guided');
 taskCompleted=false;
 updateTask({reset:false});
 feedback('輪到你了！'+lessons[lesson].hint+'　示範動畫已停止，操作不會被定時重設。');
}
function playback(){
 clearTimeout(timeout);
 if(!running||mode!=='auto'||!visible||document.hidden)return;
 const thisRevision=lessonRevision, thisLesson=lesson;
 const t=lessons[thisLesson];
 const target=root.querySelector('[data-rt-target="'+t.target+'"]')||$(t.target)||get('roll');
 if(target)pointAt(target,'第一步：'+t.hint);
 timeout=setTimeout(()=>{
  if(!running||mode!=='auto'||lesson!==thisLesson||lessonRevision!==thisRevision)return;
  demonstrationChange();
  feedback('示範結果：'+t.title+'。接著換你操作相同的任務。');
  timeout=setTimeout(()=>{
   if(!running||mode!=='auto'||lesson!==thisLesson||lessonRevision!==thisRevision)return;
   enterPractice();
  },1500);
 },2200);
}
function play(){
 stop();setMode('auto');
 applyTaskVisual(lesson);
 running=true;lessonRevision++;
 updateTask({reset:false});
 get('play').textContent='Ⅱ 暫停示範';
 playback();
}
function setLesson(i){
 stop();lesson=clamp(i,0,lessons.length-1);taskCompleted=false;
 if(mode==='free'){
  // Do not throw away exploratory edits when changing the lesson tab.
  updateTask({reset:false});
  feedback('自由練習：切換單元不會清空你目前的音符資料。');
 } else {
  // Enter immediately into an editable lesson. The former 3.7s automatic
  // animation silently swallowed the user's first drag after navigation.
  // Demonstrations remain available using explicit playback controls.
  enterPractice();
 }
}
function doAction(action,demonstration=false){
 if(mode==='auto'&&!demonstration){feedback('示範播放中。按「立即操作」可停止動畫並自己修改音符。');return;}
 if(action==='marquee'){
   activateMarquee(!marquee);
   feedback(marquee?'框選模式已開啟：可從空白或音符上開始拖曳。也可以按 Shift 點選多個音符。':'已回到一般音符編輯；在空白處拖曳仍可直接框選。');
   return;
 }
 if(action==='delete'){if(selected){notes=notes.filter(n=>n.id!==selected);selected=notes[0]?.id||'';draft=true;previewed=false;committed=false;makeRoll();updateInspector();renderDraft();if(mode==='guided'&&lessons[lesson].action==='delete')complete('多餘音符已從草稿中刪除。');else feedback('已刪除選取音符。');}return;}
 if(action==='add'){addNote(3,69,1);if(mode==='guided'&&lessons[lesson].action==='add')complete('音符已新增至 MIDI 草稿。');return;}
 if(action==='apply'){const n=notes.find(n=>n.id===selected);if(!n)return;const p=parsePitch(watchMode?get('pitch-step').value+({'-1':'♭','0':'','1':'♯'}[get('pitch-alter').value]||'')+get('pitch-octave').value:get('pitch').value);if(p===null)return feedback('請輸入 C4、E5、F♯4 等音名。',true);const start=parseBeat(get('start').value),dur=parseBeat(get('duration').value);if(start===null||dur===null||start<0||start>4||dur<=0||dur>4)return feedback('起始拍需在 0～4；長度需大於 0、至多 4。可輸入 1/3、2/3、0.5 等格式。',true);Object.assign(n,{pitch:p,start,dur,staff:Number(get('note-staff').value)});draft=true;previewed=false;committed=false;makeRoll();updateInspector();renderDraft();
 if(mode==='guided'&&lessons[lesson].action==='pitch'&&n.id==='n1'&&n.pitch===76)complete('正確！D5 已調整成 E5。');
 else if(mode==='guided'&&lessons[lesson].action==='start'&&n.id==='n3'&&n.start>=2.5)complete('正確！音符起點已往後移半拍。');
 else if(mode==='guided'&&lessons[lesson].action==='duration'&&n.id==='n4'&&n.dur>=1.5)complete('正確！音符長度已增加半拍。');
 else feedback('已套用音符修改（MIDI 草稿）。');
 return;}
 if(action==='bulk'){if(chosen.size<2)return feedback('請先開啟「框選」，在 Piano Roll 拖曳框住兩個以上音符。',true);const delta=parseBeat(get('bulk-start').value),durationDelta=parseBeat(get('bulk-duration').value);if(delta===null||durationDelta===null)return feedback('請輸入有效的拍數或分數，例如 +1/3、-1/2。',true);notes.filter(n=>chosen.has(n.id)).forEach(n=>{n.start=clamp(n.start+delta,0,3.75);n.dur=clamp(n.dur+durationDelta,.125,4);});draft=true;previewed=false;committed=false;makeRoll();updateInspector();renderDraft();if(mode==='guided'&&lessons[lesson].action==='bulk')complete('已將框選的音符批次往後移動。');else feedback('批次修改完成。');return;}
 if(action==='tie'){
   const first=notes.find(n=>n.id===selected);
   const following=first&&notes.find(n=>n.id!==first.id && n.m===first.m&&n.staff===first.staff&&n.pitch===first.pitch&&Math.abs(n.start-(first.start+first.dur))<.001);
   if(!following)return feedback('Tie 合併需要先選取前音，且後方有同音、同譜表、時間相鄰的音符。',true);
   first.dur+=following.dur;notes=notes.filter(n=>n.id!==following.id);draft=true;previewed=false;committed=false;makeRoll();updateInspector();renderDraft();
   if(mode==='guided'&&lessons[lesson].action==='tie')complete('相鄰的相同音高已合併到 MIDI 草稿（示範）。');
   else feedback('已合併相鄰同音至 MIDI 草稿；記得預覽並正式儲存。');
   return;
 }
 if(action==='meter'){if(saveFlow){savedMeter=Number(get('meter-num').value);draft=true;previewed=false;committed=false;extendMeterBoundary();renderHeader();drawMeasures();renderDraft();feedback('已儲存此小節 '+savedMeter+'/4 草稿；尚未寫回 MusicXML。');return;}feedback('已調整示範拍號；真實程式會存入小節 MIDI 草稿。');draft=true;renderDraft();return;}
 if(action==='preview'){if(!draft&&!committed)return feedback('請先修改一個音符，形成 MIDI 草稿，再產生預覽。',true);previewed=true;renderDraft();if(mode==='guided'&&lessons[lesson].action==='preview')complete('已完成 MusicXML 小節預覽（示範）。');else feedback('MusicXML 預覽完成，記得正式儲存小節。');return;}
 if(action==='commit'){if(saveFlow){if(savedMeter!==4||!draft||notes.some(n=>n.start+n.dur>savedMeter+1e-8))return feedback('尚有音符超出小節或拍號尚未儲存。',true);committed=true;draft=false;renderDraft();renderHeader();drawMeasures();feedback('此小節已寫入修正版 MusicXML；原始 HOMR 檔未修改。');return;}if(!previewed)return feedback('尚未產生 MusicXML 預覽，請先完成預覽。',true);committed=true;draft=false;renderDraft();renderHeader();if(mode==='guided'&&lessons[lesson].action==='commit')complete('此小節已寫入修正版 MusicXML（示範）。');else feedback('已正式儲存小節，原始 HOMR 檔保留不變。');return;}
 if(action==='diagnostics'){diagnosed=true;get('diagnostics').textContent=committed?'✓ 已通過整份樂譜匯出前檢查（示範）':'⚠ 尚有未寫入修正版 MusicXML 的 MIDI 草稿。';if(mode==='guided'&&lessons[lesson].action==='diagnostics')complete('已執行匯出診斷。');else feedback('已完成匯出前診斷。');return;}
 if(action==='generate'){if(!committed||!diagnosed)return feedback('請先預覽、確定儲存小節並執行匯出前診斷。',true);generated=true;get('export-status').textContent='✓ 已產生 MuseScore 驗證檔（教學模擬）';if(mode==='guided'&&lessons[lesson].action==='generate')complete('已產生整合的 MuseScore 驗證檔（示範）。');else feedback('已產生驗證檔（示範）。');return;}
 if(action==='download'){if(!generated)return feedback('尚未產生驗證檔。',true);completed=true;if(mode==='guided'&&lessons[lesson].action==='download')complete('完成全部課程！此處不會實際下載檔案。');else feedback('完成！請回正式軟體下載真正的 MusicXML。');return;}
 if(action==='refresh'){feedback('已重新分析示範小節。');return;}
 if(action==='help')feedback('本頁提供五個單元的互動式教學。可切換自動示範、跟著操作、自由練習。');
}
all('action').forEach(b=>b.addEventListener('click',()=>doAction(b.dataset.rtAction)));
all('stage').forEach(b=>b.addEventListener('click',()=>{
 const st=b.dataset.rtStage;setWorkflow(st);
 if(mode==='guided'&&lessons[lesson].action==='editstage'&&st==='edit')complete('已切換至「音符編輯」。');
 else feedback('已切換至 '+(st==='review'?'辨識檢查':st==='edit'?'音符編輯':'驗證匯出')+'工作階段。');
}));
all('chapter').forEach(b=>b.addEventListener('click',()=>setLesson(first[b.dataset.rtChapter])));
all('mode').forEach(b=>b.addEventListener('click',()=>{
 const nextMode=b.dataset.rtMode;
 stop();
 if(nextMode==='auto'){play();return;}
 if(nextMode==='guided'){enterPractice();return;}
 // Free exploration preserves edits when switching from guided practice.
 setMode('free');setWorkflow('edit');updateTask({reset:false});
 feedback('自由練習模式：動畫完全停止，音符可以任意編輯。除非你主動重設，不會改動現有資料。');
}));
get('tour').addEventListener('click',()=>{if(tourActive)stop();else startTour();});
get('skip').addEventListener('click',()=>{
 if(tourActive){stop();return;}
 enterPractice();
});
get('play').addEventListener('click',()=>{if(running){stop();feedback('示範已暫停。你可繼續播放或切換「換你試試看」。');}else play();});
get('reset').addEventListener('click',()=>{
 stop();applyTaskVisual(lesson);taskCompleted=false;
 if(mode==='auto')play();
 else {updateTask({reset:false});feedback('已重設目前示範樂譜，現在可以重新操作。');}
});
get('prev').addEventListener('click',()=>setLesson((lesson-1+lessons.length)%lessons.length));
get('next').addEventListener('click',()=>setLesson((lesson+1)%lessons.length));
get('showall').addEventListener('change',e=>{showAll=e.target.checked;drawMeasures();});
get('staff').addEventListener('change',makeRoll);
get('zoom').addEventListener('input',e=>{get('score').style.width=e.target.value+'%';get('zoomout').textContent=e.target.value+'%';});
get('note-list').addEventListener('change',e=>{selected=e.target.value;makeRoll();updateInspector();});
document.addEventListener('keydown',e=>{
 if(!root.contains(document.activeElement))return;
 if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 if(mode==='auto')return;
 if(e.key==='d'||e.key==='D'){e.preventDefault();doAction('delete');}
 if(e.key==='t'||e.key==='T'){e.preventDefault();doAction('tie');}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timeout);else if(running)playback();});
if('IntersectionObserver'in window)new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;if(!visible)clearTimeout(timeout);else if(running)playback();},{threshold:.02}).observe(root);
window.addEventListener('resize',()=>{if(mode==='auto')updateTask({reset:false});});
// When embedded in the unified nine-unit tutorial, the host controls the
// chapter changes while the user still interacts with the *same* Piano Roll UI.
if(window.parent!==window){
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.source!==window.parent||!event.data)return;
    if(event.data.type==='pss-course-pause'){stop();return;}
    if(event.data.type==='pss-course-select'){
      const chapter=String(event.data.chapter||'');
      if(Object.hasOwn(first,chapter)){
        setLesson(first[chapter]);
      }
    }
  });
  if('ResizeObserver' in window){
    new ResizeObserver(()=>{
      // Measure the real workbench content rather than the iframe viewport.
      // Otherwise a body min-height:100vh rule could create a resize loop.
      const panel=document.querySelector('.rt-container');
      const height=panel ? panel.getBoundingClientRect().bottom+16 : 1200;
      window.parent.postMessage({type:'pss-course-height',height},location.origin);
    }).observe(document.querySelector('.rt-container')||document.body);
  }
}
if(watchMode){
 const tie=$('tie');tie.textContent='Tie 向後合併（T）';get('note-actions').append(tie);
 lesson=first[watchChapter];setMode('guided');updateTask();
 if(saveFlow){get('reference-note').textContent='原譜：4/4 拍；辨識結果誤判為 3/4 拍。';get('hint').textContent='偵測拍號：3/4 · 預期 3 拍，音符延伸至第 4 拍';}
 if(exportFlow){get('reference-note').textContent='所有小節已完成核對與儲存；接著進行整份樂譜驗證。';get('hint').textContent='步驟 1｜確認所有小節已儲存，執行匯出前診斷';}
 if(pitchWatch(requestedDemo)){
  notes.find(n=>n.id==='n1').pitch=76;makeRoll();updateInspector();
  get('reference-note').textContent='模擬原圖：第 2 小節第一顆右手音符需從 E5 修正為 F5。';
 }
 // Wait for the host IntersectionObserver; offscreen workstations remain idle.
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==window.parent)return;
  if(event.data?.type==='pss-demo-play'&&!tourActive)startTour();
  if(event.data?.type==='pss-demo-pause')stop();
 });
}else{
 setMode('auto');updateTask();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play();else{enterPractice();feedback('偵測到偏好減少動態效果，已直接進入手動練習。');}
}
if(window.parent!==window){
 window.parent.postMessage({type:'pss-course-ready'},location.origin);
 if(watchMode)window.parent.postMessage({type:'pss-demo-ready'},location.origin);
}
})();
