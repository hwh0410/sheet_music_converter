(() => {
 'use strict';
 // Reuse the ORIGINAL Piano Score Studio lesson workstations. Each chapter
 // runs its native smooth virtual-cursor demonstration, without editable UI.
 const chapters=[
  {title:'建立專案',detail:'建立工作區、設定名稱與儲存位置。',url:'./intro-demo.html?embed=1&watch=1&stage=0',height:760},
  {title:'匯入 PDF 與圖片',detail:'從原本的左側工具列載入掃描檔。',url:'./intro-demo.html?embed=1&watch=1&stage=1',height:760},
  {title:'框選鋼琴譜表',detail:'自動偵測、補框、移動與調整綠色保留範圍。',url:'./intro-demo.html?embed=1&watch=1&stage=2',height:760},
  {title:'HOMR 辨識',detail:'整理譜表，展示 HOMR 辨識與處理結果。',url:'./intro-demo.html?embed=1&watch=1&stage=3',height:760},
  {title:'辨識結果檢查',detail:'在原版編輯工作台中查看小節與原始譜面。',url:'./rhythm-tour.html?embed=1&watch=1&chapter=review',height:1220},
  {title:'音符編輯',detail:'展示滑鼠拖曳音高、拍點、時值與右側數值欄位輸入（含 1/3、2/3）。',url:'./rhythm-tour.html?embed=1&watch=1&chapter=edit',height:1220},
  {title:'進階操作',detail:'自動示範新增、刪除、框選、批次調整與 Tie。',url:'./rhythm-tour.html?embed=1&watch=1&chapter=advanced',height:1220},
  {title:'預覽與儲存',detail:'展示拍號設定、MusicXML 預覽與 MIDI 草稿寫回。',url:'./rhythm-tour.html?embed=1&watch=1&chapter=save',height:1220},
  {title:'驗證與匯出',detail:'示範整份樂譜檢查、產生及下載 MusicXML。',url:'./rhythm-tour.html?embed=1&watch=1&chapter=export',height:1220}
 ];
 const host=document.getElementById('sg-chapters');
 const nav=document.getElementById('sg-navigation');
 if(!host||!nav)return;
 const items=[];
 chapters.forEach((chapter,i)=>{
  const id='unit-'+(i+1);
  const section=document.createElement('section');
  section.id=id;section.className='sg-chapter';
  const number=String(i+1).padStart(2,'0');
  section.innerHTML='<div class="sg-chapter-heading"><span>'+number+' / 09</span><div><h2></h2><p></p></div></div>'+
   '<article class="sg-native-card"><div class="sg-native-head"><div><strong>原版操作畫面 · 自動示範</strong><p>同一個正式軟體介面，依序由虛擬滑鼠完成操作。</p></div><span class="sg-native-loop">↻ 自動循環</span></div>'+
   '<iframe class="sg-native-frame" title="原版 Piano Score Studio 操作畫面：'+chapter.title+'" loading="lazy" referrerpolicy="same-origin" style="height:'+chapter.height+'px"></iframe>'+
   '<p class="sg-native-caption">本段會自動播放、循環；離開畫面後暫停。無需點擊模擬介面。</p></article>';
  section.querySelector('h2').textContent=chapter.title;
  section.querySelector('.sg-chapter-heading p').textContent=chapter.detail;
  section.querySelector('.sg-native-frame').dataset.src=chapter.url;
  const link=document.createElement('a');link.href='#'+id;link.innerHTML='<b>'+number+'</b> ';
  link.append(document.createTextNode(chapter.title));nav.append(link);
  host.append(section);
  items.push({section,frame:section.querySelector('iframe'),visible:false,ready:false,playing:false});
 });
 function command(item,play){
  if(!item.ready||!item.frame.contentWindow)return;
  if(item.playing===play)return;
  item.playing=play;
  item.frame.contentWindow.postMessage({type:play?'pss-demo-play':'pss-demo-pause'},location.origin);
 }
 function expose(item,visible){
  item.visible=visible;
  if(visible && !item.frame.getAttribute('src')){
   item.frame.src=item.frame.dataset.src;return;
  }
  command(item,visible && !document.hidden);
 }
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||!event.data)return;
  const item=items.find(x=>x.frame.contentWindow===event.source);
  if(!item)return;
  if(event.data.type==='pss-demo-ready'){
   item.ready=true;item.playing=false;
   command(item,item.visible&&!document.hidden);
  }
  if(event.data.type==='pss-course-height'){
   const h=Number(event.data.height);
   if(Number.isFinite(h)&&h>=500&&h<=2500)item.frame.style.height=Math.ceil(h+12)+'px';
  }
 });
 if('IntersectionObserver'in window){
  const observer=new IntersectionObserver(entries=>{
   for(const event of entries){
    const item=items.find(x=>x.section===event.target);
    if(item)expose(item,event.isIntersecting);
   }
  },{rootMargin:'160px 0px',threshold:.04});
  items.forEach(item=>observer.observe(item.section));
 }else{
  const inspect=()=>{
   const viewport=window.innerHeight||900;
   items.forEach(item=>{
    const r=item.section.getBoundingClientRect();
    expose(item,r.top<viewport+160&&r.bottom>-160);
   });
  };
  window.addEventListener('scroll',inspect,{passive:true});inspect();
 }
 document.addEventListener('visibilitychange',()=>{
  items.forEach(item=>command(item,item.visible&&!document.hidden));
 });
 if(/^#unit-[1-9]$/.test(location.hash)){
  requestAnimationFrame(()=>{
   document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'});
  });
 }
})();