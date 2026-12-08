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
 const operations={
  review:[
   {action:'showall',title:'顯示全部小節',detail:'從清單展開所有小節，找出需要檢查的段落。'},
   {action:'measure',title:'選擇疑似錯誤的小節',detail:'點選第 2 小節，確認需人工核對的部分。'},
   {action:'zoom',title:'放大原始譜面',detail:'縮放至 150%，檢查原始音符及譜線。'}
  ],
  edit:[
   {action:'drag-pitch',title:'拖曳修改音高',detail:'拖曳第一顆右手 D5 音符至 E5，顯示完整滑鼠路徑。'},
   {action:'drag-start',title:'拖曳修改起始拍',detail:'水平拖曳音符，讓起始時間向右移動半拍。'},
   {action:'drag-duration',title:'拖曳修改音符時值',detail:'抓住右邊界，將長度從 1 拍延長至 1.5 拍。'},
   {action:'input-pitch',title:'右側欄位輸入音高',detail:'在右側音高欄輸入 E5，點選「套用音符修改」。'},
   {action:'input-start',title:'右側欄位輸入起始拍',detail:'直接輸入 1/3 拍，再套用到音符。'},
   {action:'input-duration',title:'右側欄位輸入時值',detail:'輸入 2/3 拍並套用，對照 Piano Roll 結果。'}
  ],
  advanced:[
   {action:'add',title:'新增漏掉的音符',detail:'選擇空白位置建立 MIDI 音符草稿。'},
   {action:'delete',title:'刪除多餘的音符',detail:'選取要移除的音符，按刪除音符。'},
   {action:'marquee',title:'滑鼠框選多個音符',detail:'滑鼠從空白處拖出藍色選取框，框住兩個音符。'},
   {action:'bulk',title:'批次調整起始拍',detail:'選取兩個音符後，在右側輸入 +1/3 一起移動。'},
   {action:'tie',title:'Tie 合併同音音符',detail:'選取適合的相鄰同音音符，執行合併。'}
  ],
  save:[
   {action:'meter',title:'調整小節拍號',detail:'變更拍號欄位，儲存小節設定。'},
   {action:'preview',title:'產生 MusicXML 預覽',detail:'把音符修改轉成預覽，先檢查是否正確。'},
   {action:'commit',title:'確定儲存小節',detail:'將 MIDI 草稿正式寫回修正版 MusicXML。'}
  ],
  export:[
   {action:'diagnostics',title:'匯出前診斷',detail:'重新檢查整份樂譜的節奏與草稿狀態。'},
   {action:'generate',title:'產生驗證檔',detail:'產生供 MuseScore 開啟的 MusicXML。'},
   {action:'download',title:'下載 MusicXML',detail:'展示驗證檔完成與下載步驟，不實際下載。'}
  ]
 };
 const host=document.getElementById('sg-chapters');
 const nav=document.getElementById('sg-navigation');
 if(!host||!nav)return;
 const items=[];
 chapters.forEach((chapter,i)=>{
  const id='unit-'+(i+1);
  const section=document.createElement('section');
  section.id=id;section.className='sg-chapter';
  const number=String(i+1).padStart(2,'0');
  section.innerHTML='<div class="sg-chapter-heading"><span>'+number+' / 09</span><div><h2></h2><p></p></div></div>';
  section.querySelector('h2').textContent=chapter.title;
  section.querySelector('.sg-chapter-heading p').textContent=chapter.detail;
  const link=document.createElement('a');link.href='#'+id;link.innerHTML='<b>'+number+'</b> ';
  link.append(document.createTextNode(chapter.title));nav.append(link);
  const url=new URL(chapter.url,location.href);
  const chapterName=url.searchParams.get('chapter');
  const scenes=operations[chapterName]||[{
   action:null,title:'完整操作流程',detail:'原版工作台由虛擬滑鼠連續示範此章操作。'
  }];
  scenes.forEach((scene,j)=>{
   const card=document.createElement('article');
   card.className='sg-native-card';
   card.dataset.operation=scene.action||'full';
   card.dataset.chapter=chapterName||'intro';
   const serial=String(j+1).padStart(2,'0');
   const heading=scene.action?
    '<div class="sg-operation-title"><span>'+number+'-'+serial+'</span><div><h3></h3><p></p></div></div>':'';
   card.innerHTML=heading+
    '<div class="sg-native-head"><div><strong>原版操作畫面 · 自動示範</strong><p>依照真實的操作路徑逐項示範，不需手動操作。</p></div><span class="sg-native-loop">↻ 自動循環</span></div>'+
    '<iframe class="sg-native-frame" title="原版 Piano Score Studio 操作畫面" loading="lazy" style="height:'+chapter.height+'px"></iframe>'+
    '<p class="sg-native-caption"></p>';
   if(scene.action){
    card.querySelector('h3').textContent=scene.title;
    card.querySelector('.sg-operation-title p').textContent=scene.detail;
    url.searchParams.set('action',scene.action);
   }else url.searchParams.delete('action');
   card.querySelector('iframe').title='Piano Score Studio：'+(scene.action?scene.title:chapter.title);
   card.querySelector('iframe').dataset.src=url.pathname.split('/').pop()+url.search;
   // Keep relative URLs so the same repository also works on GitHub Pages subpaths.
   card.querySelector('iframe').dataset.src='./'+url.pathname.split('/').pop()+url.search;
   card.querySelector('.sg-native-caption').textContent=scene.action?
    '操作完成後停留顯示結果，再從原始狀態循環播放。此處為教學模擬。':
    '本章連續自動播放、循環；離開畫面會暫停。';
   section.append(card);
   items.push({section:card,frame:card.querySelector('iframe'),visible:false,ready:false,playing:false});
  });
  host.append(section);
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