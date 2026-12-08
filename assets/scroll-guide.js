(() => {
 'use strict';
 // Reuse the ORIGINAL Piano Score Studio lesson workstations. Each chapter
 // runs its native smooth virtual-cursor demonstration, without editable UI.
 const chapters=[
  {title:'建立專案與匯入 PDF',detail:'建立專案、設定名稱與儲存位置，再匯入 PDF 樂譜，確認載入結果。',url:'./intro-demo.html?embed=1&watch=1&stage=0&through=1',height:760},
  {title:'框選鋼琴譜表',detail:'自動偵測、補框、移動與調整綠色保留範圍。',url:'./intro-demo.html?embed=1&watch=1&stage=2',height:760},
  {title:'HOMR 辨識',detail:'整理譜表，展示 HOMR 辨識與處理結果。',url:'./intro-demo.html?embed=1&watch=1&stage=3',height:760},
  {title:'辨識結果檢查',detail:'先查看待確認小節，再展開全部小節；確認無誤直接取得 MusicXML，有問題則進入音符編輯。',url:'./rhythm-tour.html?embed=1&watch=1&chapter=review',height:1220},
  {title:'音符編輯',detail:'展示滑鼠拖曳音高、拍點、時值與右側數值欄位輸入（含 1/3、2/3）。',url:'./rhythm-tour.html?embed=1&watch=1&chapter=edit',height:1220},
  {title:'進階操作',detail:'自動示範新增、刪除、框選、批次調整與 Tie。',url:'./rhythm-tour.html?embed=1&watch=1&chapter=advanced',height:1220},
  {title:'拍號修正與儲存',detail:'辨識 3/4、原譜 4/4；儲存拍號後延伸小節範圍，再直接確定儲存小節。',url:'./rhythm-tour.html?embed=1&watch=1&chapter=save',height:1220},
  {title:'驗證與匯出',detail:'示範整份樂譜檢查、產生及下載 MusicXML。',url:'./rhythm-tour.html?embed=1&watch=1&chapter=export',height:1220}
 ];
 // Keep existing shared URLs stable: former unit 2 now aliases unit 1.
 const unitNumber=index=>index===0?1:index+2;
 const operations={
  edit:[
   {action:'drag-pitch',title:'拖曳修改音高',detail:'拖曳第一顆右手 E5 音符上移一個半音至 F5，顯示完整滑鼠路徑。'},
   {action:'drag-start',title:'拖曳修改起始拍',detail:'水平拖曳音符，讓起始時間向右移動半拍。'},
   {action:'drag-duration',title:'拖曳修改音符時值',detail:'抓住右邊界，將長度從 1 拍延長至 1.5 拍。'},
   {action:'input-pitch',title:'右側欄位修改音高',detail:'從音名下拉選單將 E 改為 F，保留還原記號與八度 5，再點選「套用音符修改」。'},
   {action:'input-start',title:'右側欄位輸入起始拍',detail:'全選並刪除原起始拍，輸入 1 拍（原值 2），再套用到音符。'},
   {action:'input-duration',title:'右側欄位輸入時值',detail:'全選並刪除原時值，輸入 2/3 拍並套用，對照 Piano Roll 結果。'}
  ],
  advanced:[
   {action:'add',title:'新增漏掉的音符',detail:'示範選取既有音符後新增相同音符、拖曳定位，以及更方便的直接雙擊新增。'},
   {action:'delete',title:'刪除多餘的音符',detail:'選取要移除的音符，按刪除音符。'},
   {action:'marquee',title:'框選與批次調整音符',detail:'從空白處框選兩個音符，批次移動起始拍，再將位置變化歸零並批次延長時值。'},
   {action:'tie',title:'Tie 合併同音音符',detail:'選取適合的相鄰同音音符，執行合併。'}
  ],
  save:[
   {action:'meter',title:'修正拍號並儲存小節',detail:'將誤判的 3/4 修正為 4/4，儲存拍號、延伸小節範圍，再直接確定儲存小節。'}
  ],
  export:[
   {action:'diagnostics',title:'驗證並下載 MusicXML',detail:'確認所有小節已儲存，執行匯出前診斷；通過後產生 MuseScore 驗證檔，下載並開啟確認。'}
  ]
 };

 const host=document.getElementById('sg-chapters');
 const nav=document.getElementById('sg-navigation');
 const title=document.getElementById('sg-current-title');
 const detail=document.getElementById('sg-current-detail');
 const counter=document.getElementById('sg-current-counter');
 const frame=document.getElementById('sg-active-frame');
 const frameStatus=document.getElementById('sg-frame-status');
 const previous=document.getElementById('sg-previous');
 const next=document.getElementById('sg-next');
 if(!host||!nav||!frame||!title||!detail||!previous||!next)return;
 // One live original App preview at a time. Never preload 16 whole workstations.
 const lessons=chapters.flatMap((chapter,chapterIndex)=>{
   const chapterUrl=new URL(chapter.url,location.href);
   const group=chapterUrl.searchParams.get('chapter');
   const scenes=operations[group]||[{
     action:null,title:'完整操作流程',detail:chapter.detail
   }];
   return scenes.map((scene,sceneIndex)=>{
     const url=new URL(chapter.url,location.href);
     if(group==='edit'||group==='advanced'||group==='save'||group==='export')url.searchParams.set('rev','2.13');
     if(scene.action)url.searchParams.set('action',scene.action);
     return {
       chapterIndex,sceneIndex,chapter:chapter.title,action:scene.action,
       title:scene.action?scene.title:chapter.title,
       detail:scene.detail,
       url:'./'+url.pathname.split('/').pop()+url.search,
       height:chapter.height,
       key:scene.action?'demo-'+unitNumber(chapterIndex)+'-'+scene.action:'unit-'+unitNumber(chapterIndex)
     };
   });
 });
 const groups=[];
 let selected=-1;
 let ready=false,playing=false,pendingSrc='',nativeHeight=760;
 const viewport=frame.parentElement;
 function fitFrame(){
   const width=viewport.clientWidth;
   if(!width)return;
   const nativeWidth=Math.max(940,width),scale=width/nativeWidth;
   frame.style.width=nativeWidth+'px';
   frame.style.height=nativeHeight+'px';
   frame.style.transform='scale('+scale+')';
   frame.style.marginBottom=(nativeHeight*(scale-1))+'px';
 }
 if('ResizeObserver' in window)new ResizeObserver(fitFrame).observe(viewport);
 window.addEventListener('resize',fitFrame);
 function choose(index,{updateHash=true,scrollToPlayer=false}={}){
   if(!Number.isInteger(index)||index<0||index>=lessons.length)return;
   const lesson=lessons[index];
   selected=index;
   ready=false;playing=false;
   frameStatus.textContent='正在載入示範畫面…';
   title.textContent=lesson.title;
   detail.textContent=lesson.detail;
   counter.textContent='第 '+(lesson.chapterIndex+1)+' 章 · '+String(index+1).padStart(2,'0')+' / '+lessons.length;
   frame.title='Piano Score Studio 操作動畫：'+lesson.title;
   nativeHeight=lesson.height;
   frame.style.height=nativeHeight+'px';fitFrame();
   // Force iframe recreation on switch: reset notes, cursor and timers cleanly.
   const src=lesson.url;
   pendingSrc=src;
   // Recreate the loaded page for a deterministic start, including if
   // the user selects the same operation again.
   frame.removeAttribute('src');
   frame.setAttribute('src',src);
   groups.forEach((group,chapterNo)=>{
     const active=chapterNo===lesson.chapterIndex;
     group.head.classList.toggle('is-active',active);
     if(group.panel){
       group.head.setAttribute('aria-expanded',String(active));
       group.panel.hidden=!active;
     }else{
       if(active)group.head.setAttribute('aria-current','step');
       else group.head.removeAttribute('aria-current');
     }
     group.actions.forEach((button,sceneNo)=>{
       const current=active&&sceneNo===lesson.sceneIndex;
       button.classList.toggle('is-active',current);
       button.setAttribute('aria-current',current?'step':'false');
     });
   });
   previous.disabled=index===0;
   next.disabled=index===lessons.length-1;
   if(scrollToPlayer&&window.matchMedia?.('(max-width: 760px)').matches){
     host.scrollIntoView({block:'start',behavior:'smooth'});
   }
   if(updateHash){
     const hash='#'+lesson.key;
     if(location.hash!==hash)history.replaceState(null,'',hash);
   }
 }
 function startIfReady(){
   if(!ready||document.hidden||!frame.contentWindow||playing)return;
   playing=true;
   frameStatus.textContent='↻ 正在自動循環示範 · 無需點擊畫面';
   frame.contentWindow.postMessage({type:'pss-demo-play'},location.origin);
 }
 function pause(){
   if(!playing)return;
   playing=false;
   frame.contentWindow?.postMessage({type:'pss-demo-pause'},location.origin);
 }
 chapters.forEach((chapter,chapterIndex)=>{
   const entries=lessons.filter(l=>l.chapterIndex===chapterIndex);
   const group=document.createElement('div');
   group.className='sg-nav-group';
   group.id='unit-'+unitNumber(chapterIndex);
   const head=document.createElement('button');
   head.type='button';
   head.className='sg-nav-chapter';
   head.innerHTML='<span class="sg-nav-number">'+String(chapterIndex+1).padStart(2,'0')+'</span><span class="sg-nav-text"></span>';
   head.querySelector('.sg-nav-text').textContent=chapter.title;
   head.addEventListener('click',()=>choose(lessons.indexOf(entries[0]),{scrollToPlayer:true}));
   // Single-scene chapters are leaves, not expandable groups. Preserve
   // their existing lesson keys so old URLs and sequential navigation work.
   if(entries.length===1){
     head.classList.add('sg-nav-direct');
     head.dataset.action=entries[0].action||'full';
     head.dataset.lessonKey=entries[0].key;
     group.append(head);
     nav.append(group);
     groups.push({head,panel:null,actions:[]});
     return;
   }
   head.setAttribute('aria-controls','sg-actions-'+(chapterIndex+1));
   head.setAttribute('aria-expanded','false');
   const chevron=document.createElement('span');
   chevron.className='sg-nav-chevron';
   chevron.setAttribute('aria-hidden','true');
   chevron.textContent='⌄';
   head.append(chevron);
   const panel=document.createElement('div');
   panel.id='sg-actions-'+(chapterIndex+1);
   panel.className='sg-nav-actions';
   const actions=entries.map((entry,index)=>{
     const button=document.createElement('button');
     button.type='button';
     button.className='sg-nav-action';
     button.dataset.action=entry.action||'full';
     button.dataset.lessonKey=entry.key;
     const dot=document.createElement('span');
     dot.className='sg-action-number';
     dot.textContent=String(index+1).padStart(2,'0');
     const text=document.createElement('span');
     text.textContent=entry.title;
     button.append(dot,text);
     button.addEventListener('click',()=>choose(lessons.indexOf(entry),{scrollToPlayer:true}));
     panel.append(button);
     return button;
   });
   group.append(head,panel);
   nav.append(group);
   groups.push({head,panel,actions});
 });
 previous.addEventListener('click',()=>choose(selected-1,{scrollToPlayer:true}));
 next.addEventListener('click',()=>choose(selected+1,{scrollToPlayer:true}));
 const replay=document.getElementById('sg-replay');
 replay?.addEventListener('click',()=>{
   if(selected<0)return;
   pause();ready=false;playing=false;
   frameStatus.textContent='正在重新播放…';
   // Reset the iframe to ensure intro and Piano Roll both begin at frame 0.
   frame.removeAttribute('src');
   frame.setAttribute('src',pendingSrc);
 });
 window.addEventListener('message',event=>{
   if(event.origin!==location.origin||event.source!==frame.contentWindow)return;
   if(event.data?.type==='pss-demo-ready'){
     ready=true;
     startIfReady();
   }
   if(event.data?.type==='pss-course-height'){
     const height=Number(event.data.height);
     if(Number.isFinite(height)&&height>=350&&height<=2500){
       nativeHeight=Math.ceil(height+12);frame.style.height=nativeHeight+'px';fitFrame();
     }
   }
 });
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){
     pause();
     frameStatus.textContent='已暫停 · 切回此分頁將繼續示範';
   }else startIfReady();
 });
 window.addEventListener('hashchange',()=>{
   const hash=decodeURIComponent(location.hash.slice(1)).replace(/^demo-5-(showall|measure|zoom)$/,'unit-5').replace(/^demo-7-bulk$/,'demo-7-marquee').replace(/^demo-8-(preview|commit)$/,'demo-8-meter').replace(/^demo-9-(generate|download)$/,'demo-9-diagnostics');
   if(!hash)return;
   const chapterMatch=/^unit-([1-9])$/.exec(hash);
   const matching=chapterMatch
     ?lessons.findIndex(l=>unitNumber(l.chapterIndex)===(Number(chapterMatch[1])===2?1:Number(chapterMatch[1])))
     :lessons.findIndex(l=>l.key===hash);
   if(matching>=0)choose(matching,{updateHash:false});
 });
 function fromLocation(){
   const hash=decodeURIComponent(location.hash.slice(1)).replace(/^demo-5-(showall|measure|zoom)$/,'unit-5').replace(/^demo-7-bulk$/,'demo-7-marquee').replace(/^demo-8-(preview|commit)$/,'demo-8-meter').replace(/^demo-9-(generate|download)$/,'demo-9-diagnostics');
   const match=/^unit-([1-9])$/.exec(hash);
   if(match)return lessons.findIndex(l=>unitNumber(l.chapterIndex)===(Number(match[1])===2?1:Number(match[1])));
   return lessons.findIndex(l=>l.key===hash);
 }
 const initial=fromLocation();
 choose(initial>=0?initial:0,{updateHash:false});
})();