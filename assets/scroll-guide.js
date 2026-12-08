(() => {
  'use strict';
  const chapters = [
    {title:'建立專案',summary:'先建立自己的工作區，再決定要匯入哪份樂譜。',items:[
      ['建立新專案','使用「以樂譜建立專案」建立資料夾與專案名稱。','project','create','新專案建立完成：詩班練習曲'],
      ['開啟既有專案','已經編輯過的樂譜可以從既有專案接續。','project','open','已開啟：詩班練習曲']
    ]},
    {title:'匯入樂譜',summary:'把掃描 PDF 或圖片載入專案，確認頁面顯示正常。',items:[
      ['匯入掃描 PDF','選取 PDF；多頁樂譜會轉成可框選的頁面。','source','pdf','已匯入：piano_score.pdf · 4 頁'],
      ['加入樂譜圖片','也可以使用 PNG／JPG 等圖片當作辨識來源。','source','image','已加入：score_01.png']
    ]},
    {title:'框選鋼琴譜表',summary:'先自動偵測；若框選不足，再補框、移動及調整邊界。',items:[
      ['自動偵測譜表','使用「偵測本頁鋼琴譜表」，產生綠色框選。','crop','detect','已偵測 1 組鋼琴譜表'],
      ['新增漏掉的譜表框','在未框選的譜表區域，拖曳新增第二個保留框。','crop','addCrop','已新增第 2 組譜表保留框'],
      ['移動整個框選','切換到調整框選模式，拖曳綠框中央移動位置。','crop','moveCrop','保留框已往上移動'],
      ['調整保留框大小','拖曳綠框邊緣，避免切掉音符或譜線。','crop','resizeCrop','框選範圍已補齊譜線'],
      ['儲存譜表框選','確認各頁框選正確後，儲存裁切設定。','crop','saveCrop','裁切設定已儲存']
    ]},
    {title:'執行 HOMR 辨識',summary:'整理裁切後的譜表，再使用本機 HOMR 做光學樂譜辨識。',items:[
      ['整理譜表並輸出','先把框選區域整理成辨識所需的頁面資料。','recognition','prepare','譜表裁切資料已準備完成'],
      ['開始 HOMR 辨識','點擊辨識；首次使用會自動準備所需的環境與模型。','recognition','homr','正在執行 HOMR 辨識'],
      ['等待辨識結果','辨識完成後，查看各小節是否需要人工校正。','recognition','progress','辨識完成，已產生 MusicXML 初稿']
    ]},
    {title:'辨識結果檢查',summary:'用原始五線譜對照辨識結果，決定哪些小節需要修正。',items:[
      ['查看小節列表','切換到「辨識檢查」，找到標示需要確認的小節。','review','measure','已選取：第 2 小節 · 需要確認'],
      ['比對掃描譜面','同時查看原譜與辨識後的 Piano Roll。','review','compare','發現第一顆右手音符需修正'],
      ['放大檢查譜面','用縮放功能檢查譜線、休止符與音符位置。','review','zoom','譜面縮放：150%']
    ]},
    {title:'修正音高、拍點與時值',summary:'既可使用滑鼠拖曳，也可直接在右側填寫音高與拍數。',items:[
      ['滑鼠拖曳音高','按住第一顆右手 D5 音符往上移動，修正成 E5。','editor','pitch','音高已修改：D5 → E5'],
      ['拖曳調整起始拍','左右拖曳音符，讓進入時間與原譜一致。','editor','onset','起始拍已調整：2 → 2.5'],
      ['拖曳音符右緣改時值','抓住右側邊界延長或縮短音符。','editor','duration','音符長度：1 → 1.5 拍'],
      ['使用右側欄位修改音高','不用滑鼠拖曳，直接在音高欄位輸入 E5 並套用。','editor','fieldPitch','右側音高 E5 已套用'],
      ['輸入分數起始拍','在右側起始拍輸入 1/3，再按「套用音符修改」。','editor','fieldStart','起始拍已套用：1/3'],
      ['輸入分數音符長度','長度可以輸入 2/3、0.5 等格式，不限整數拍。','editor','fieldDuration','音符長度已套用：2/3']
    ]},
    {title:'進階音符操作',summary:'補漏音、刪除、框選批次修改與 Tie，都有獨立示範。',items:[
      ['雙擊新增音符','在空白區雙擊建立漏掉的音符。','editor','addNote','已新增一個音符'],
      ['刪除多餘音符','選取音符後按刪除音符，或使用 D 快捷鍵。','editor','deleteNote','已刪除多餘音符'],
      ['框選多個音符','在 Piano Roll 空白處拖曳框住兩個音符。','editor','marquee','已框選 2 個音符'],
      ['批次調整音符','針對已框選音符，輸入 +1/3 並一起移動。','editor','bulk','選取的 2 個音符已平移 +1/3 拍'],
      ['Tie 合併音符','把相鄰、同音高、同譜表的音符合併。','editor','tie','符合條件的同音符已合併']
    ]},
    {title:'預覽與儲存',summary:'音符編輯先存為 MIDI 草稿，預覽確認後才寫回 MusicXML。',items:[
      ['設定小節拍號','視需要調整拍號，並儲存小節設定。','save','meter','拍號已更新：3/4'],
      ['產生 MusicXML 預覽','將 MIDI 草稿先轉成預覽，檢查音符與小節時間。','save','preview','✓ MusicXML 小節預覽完成'],
      ['確定儲存小節','預覽無誤後，把修正正式寫入 MusicXML。','save','commit','✓ 已正式儲存此小節']
    ]},
    {title:'驗證並匯出',summary:'檢查整份樂譜，再產生可交由 MuseScore 開啟的檔案。',items:[
      ['執行匯出前診斷','再次檢查草稿是否寫回、音符拍數是否合理。','export','diagnostics','✓ 匯出前診斷已通過'],
      ['產生 MuseScore 驗證檔','建立供 MuseScore 開啟的修正版 MusicXML。','export','generate','✓ MusicXML 驗證檔已產生'],
      ['下載修正版樂譜','從正式 App 下載 MusicXML，再用 MuseScore 製作音檔。','export','download','✓ 已下載修正版 MusicXML（示範）']
    ]}
  ];
  const host = document.getElementById('sg-chapters');
  const navigation = document.getElementById('sg-navigation');
  if (!host || !navigation) return;

  function esc(value) {
    return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  }
  function button(action, label, focus) {
    return '<span class="sg-ui-button'+(focus ? ' sg-focus-target':'')+'" data-action="'+action+'" '+(focus?'data-focus':'')+'>'+esc(label)+'</span>';
  }
  const sheet = '<svg viewBox="0 0 430 196" class="sg-score-svg" role="img" aria-label="模擬掃描五線譜">'+
    '<rect width="430" height="196" fill="#fff"/>'+
    '<g stroke="#536170" stroke-width="1">'+
    [0,1,2,3,4].map(i=>'<line x1="15" y1="'+(32+i*12)+'" x2="412" y2="'+(32+i*12)+'"/><line x1="15" y1="'+(113+i*12)+'" x2="412" y2="'+(113+i*12)+'"/>').join('')+
    '</g><g fill="#1f394a" font-size="26"><text x="23" y="68">𝄞</text><text x="24" y="151">𝄢</text></g>'+
    '<g stroke="#273948" fill="#273948">'+
    [110,172,240,318].map((x,i)=>'<ellipse cx="'+x+'" cy="'+([67,51,62,45][i])+'" rx="8" ry="5" transform="rotate(-20 '+x+' '+([67,51,62,45][i])+')"/><path d="M'+(x+7)+' '+([67,51,62,45][i])+'v-30"/>').join('')+
    '</g><g stroke="#273948" fill="#273948">'+
    [110,172,240,318].map((x,i)=>'<ellipse cx="'+x+'" cy="'+([151,138,161,145][i])+'" rx="8" ry="5"/><path d="M'+(x+7)+' '+([151,138,161,145][i])+'v-28"/>').join('')+'</g></svg>';

  function renderIntro(scene) {
    const a=scene.action;
    const inProject=scene.type==='project',inSource=scene.type==='source';
    const inCrop=scene.type==='crop';
    const focusAction = ({
      create:'create',open:'open',pdf:'pdf',image:'image',
      detect:'detect',addCrop:'addCrop',moveCrop:'moveCrop',resizeCrop:'resizeCrop',saveCrop:'saveCrop',
      prepare:'prepare',homr:'homr',progress:'homr'
    })[a];
    const controls = [
      ['create','＋ 以樂譜建立專案'],['open','開啟既有專案…'],
      ['pdf','＋ 上傳 PDF'],['image','＋ 加入圖片'],
      ['detect','偵測本頁鋼琴譜表'],['addCrop','新增保留框'],['moveCrop','調整框選位置'],['resizeCrop','拖曳框下緣'],['saveCrop','儲存裁切設定'],
      ['prepare','整理譜表並輸出'],['homr','開始 HOMR 辨識']
    ];
    const only = inProject?controls.slice(0,2):inSource?controls.slice(2,4):inCrop?controls.slice(4,9):controls.slice(9);
    const left = '<aside class="sg-ui-side"><span>PIANO SCORE / STUDIO</span><strong>樂譜工作台</strong><p>'+(
      inProject?'01 / 專案':inSource?'03 / 匯入來源樂譜':inCrop?'04 / 編輯譜表':'05 / 輸出與辨識'
    )+'</p>'+only.map(v=>button(v[0],v[1],focusAction===v[0])).join('')+'</aside>';
    let right;
    if(inProject) right='<div class="sg-sim-project"><span class="sg-mini-eyebrow">建立樂譜工作區</span><div class="sg-mini-dialog"><strong data-part="project-title">尚未開啟專案</strong><div class="sg-ui-field">專案名稱：<span data-part="project-name">—</span></div><div class="sg-ui-field">儲存位置：<span data-part="path">尚未選擇</span></div></div></div>';
    else if(inSource) right='<div class="sg-sim-source"><div class="sg-mini-file" data-part="source-file">將 PDF 或掃描圖片匯入這裡</div><div class="sg-source-preview" data-part="source-preview">'+sheet+'</div></div>';
    else if(inCrop) right='<div class="sg-sim-crop">'+sheet+'<div class="sg-sim-crop-rect" data-part="crop-box"><span>第 1 組 · 鋼琴譜表</span></div><div class="sg-sim-crop-rect secondary" data-part="crop-box2"><span>第 2 組 · 新增框選</span></div></div>';
    else right='<div class="sg-sim-recognition">'+sheet+'<div class="sg-recognition-status"><strong data-part="recognition-state">尚未開始辨識</strong><div class="sg-progress"><span data-part="recognition-progress"></span></div><small data-part="recognition-hint">本機 HOMR 光學樂譜辨識</small></div></div>';
    return '<div class="sg-ui-shell">'+left+'<div class="sg-ui-main"><div class="sg-ui-top">SCORE EDITOR <span>示範專案</span></div>'+right+'</div></div>';
  }
  function rollGraphic() {
    const grid = '<g stroke="#d8e4ed" stroke-width="1">'+
      [0,1,2,3,4].map(i=>'<line x1="'+(36+i*103)+'" x2="'+(36+i*103)+'" y1="18" y2="196"/>').join('')+
      [0,1,2,3,4,5,6,7,8].map(i=>'<line x1="35" x2="490" y1="'+(26+i*20)+'" y2="'+(26+i*20)+'"/>').join('')+'</g>';
    return '<svg viewBox="0 0 510 215" class="sg-roll-svg" aria-label="Piano Roll 音符編輯動畫">'+grid+
      '<rect data-note="n1" x="41" y="89" width="92" height="18" rx="5" fill="#508ac6"/>'+
      '<rect data-note="n2" x="144" y="69" width="90" height="18" rx="5" fill="#508ac6"/>'+
      '<rect data-note="n3" x="247" y="109" width="90" height="18" rx="5" fill="#508ac6"/>'+
      '<rect data-note="n4" x="350" y="129" width="92" height="18" rx="5" fill="#289a7b"/>'+
      '<rect data-note="added" x="365" y="50" width="65" height="18" rx="5" fill="#508ac6" opacity="0"/>'+
      '<rect data-part="marquee" x="30" y="54" width="220" height="80" rx="3" fill="#6b9be4" fill-opacity=".15" stroke="#4f85c7" stroke-dasharray="5 3" opacity="0"/>'+
      '<text x="40" y="13" font-size="11" fill="#537084">0</text><text x="144" y="13" font-size="11" fill="#537084">1</text><text x="248" y="13" font-size="11" fill="#537084">2</text><text x="351" y="13" font-size="11" fill="#537084">3</text></svg>';
  }
  function renderEditor(scene) {
    const a=scene.action;
    const focus={
      measure:'measure',compare:'reference',zoom:'zoom',
      pitch:'note',onset:'note',duration:'note',
      fieldPitch:'pitch',fieldStart:'start',fieldDuration:'duration',
      addNote:'add',deleteNote:'delete',marquee:'marquee',bulk:'bulk',tie:'tie',
      meter:'meter',preview:'preview',commit:'commit',
      diagnostics:'diagnostics',generate:'generate',download:'download'
    }[a]||'note';
    const target=name=>focus===name?' data-focus class="sg-focus-target"':'';
    return '<div class="sg-sim-editor">'+
      '<div class="sg-editor-top"><strong>MusicXML 音符編輯</strong><small>1 辨識檢查　·　2 音符編輯　·　3 驗證匯出</small></div>'+
      '<div class="sg-editor-inner">'+
      '<aside class="sg-measures"><strong>MEASURES</strong><span>第 1 小節</span><span'+target('measure')+'>第 2 小節 ⚠</span><span>第 3 小節</span></aside>'+
      '<div class="sg-editor-main">'+
      '<div class="sg-original-head"><span>原始譜面 / REFERENCE</span><span'+target('zoom')+'>縮放 <b data-part="zoom">100%</b></span></div>'+
      '<div class="sg-original-score"'+(focus==='reference'?' data-focus':'')+'>'+sheet+'</div>'+
      '<div class="sg-roll-head"><span>Piano Roll · MIDI EVENT TIMELINE</span><span data-part="marquee-label">框選音符</span></div>'+
      '<div class="sg-editor-roll"'+(focus==='note'||focus==='marquee'?' data-focus':'')+'>'+rollGraphic()+'</div>'+
      '<div class="sg-inspector">'+
      '<div class="sg-inspector-title">NOTE INSPECTOR · 音符屬性</div>'+
      '<div class="sg-inspector-grid">'+
      '<span class="sg-sim-field">譜表<b>右手</b></span>'+
      '<span class="sg-sim-field"'+target('pitch')+'>音高<b data-part="pitch">D5</b></span>'+
      '<span class="sg-sim-field"'+target('start')+'>起始拍<b data-part="start">1</b></span>'+
      '<span class="sg-sim-field"'+target('duration')+'>長度<b data-part="duration">1</b></span>'+
      '</div><div class="sg-editor-buttons">'+
      button('apply','套用音符修改',focus==='apply')+
      button('add','新增音符',focus==='add')+
      button('delete','刪除音符 (D)',focus==='delete')+
      button('marquee','框選音符',focus==='marquee')+
      button('bulk','批次調整 +1/3',focus==='bulk')+
      button('tie','Tie (T)',focus==='tie')+
      '</div><div class="sg-export-buttons">'+
      button('meter','拍號 4/4',focus==='meter')+
      button('preview','MusicXML 預覽',focus==='preview')+
      button('commit','確定儲存小節',focus==='commit')+
      button('diagnostics','重新檢查',focus==='diagnostics')+
      button('generate','產生驗證檔',focus==='generate')+
      button('download','下載 MusicXML',focus==='download')+
      '</div><p class="sg-editor-feedback" data-part="editor-feedback">MIDI 草稿：等待修正</p>'+
      '</div></div></div></div>';
  }
  function visual(scene) {
    return scene.type==='editor'||scene.type==='review'||scene.type==='save'||scene.type==='export'?renderEditor(scene):renderIntro(scene);
  }
  const rendered=[];
  let index=0;
  chapters.forEach((chapter,chapterNo)=>{
    const section=document.createElement('section');
    section.className='sg-chapter';section.id='unit-'+(chapterNo+1);
    const number=String(chapterNo+1).padStart(2,'0');
    section.innerHTML='<div class="sg-chapter-heading"><span>'+number+' / 09</span><div><h2>'+esc(chapter.title)+'</h2><p>'+esc(chapter.summary)+'</p></div></div>';
    const link=document.createElement('a');link.href='#unit-'+(chapterNo+1);link.innerHTML='<b>'+number+'</b> '+esc(chapter.title);navigation.append(link);
    chapter.items.forEach((item,itemNo)=>{
      const scene={id:'demo-'+(++index),chapter:chapterNo+1,title:item[0],desc:item[1],type:item[2],action:item[3],result:item[4]};
      const card=document.createElement('article');
      card.className='sg-feature';card.id=scene.id;card.dataset.scene=scene.action;
      card.innerHTML='<div class="sg-feature-heading"><div class="sg-feature-number">'+String(itemNo+1).padStart(2,'0')+'</div><div class="sg-feature-copy"><h3>'+esc(scene.title)+'</h3><p>'+esc(scene.desc)+'</p></div><span class="sg-loop-mark"><span class="sg-loop-dot"></span> 自動循環</span></div>'+
      '<div class="sg-demo-window" data-phase="0"><div class="sg-demo-chrome"><div class="sg-window-dots"><i></i><i></i><i></i></div><span>Piano Score Studio · 操作動畫</span><small>示範畫面</small></div><div class="sg-demo-stage">'+visual(scene)+'<span class="sg-cursor" aria-hidden="true"><svg viewBox="0 0 26 32"><path d="M2 1L2 26L9 19L15 30L20 27L13 16L24 16Z" fill="#fff" stroke="#15374a" stroke-width="1.8"/></svg></span><span class="sg-cursor-label" aria-hidden="true"></span></div></div>'+
      '<div class="sg-feature-footer"><p data-caption aria-live="off">示範開始前：'+esc(scene.desc)+'</p><button type="button" data-replay aria-label="重播 '+esc(scene.title)+' 動畫">↻ 重播</button><button type="button" data-pause aria-pressed="false">Ⅱ 暫停</button></div>';
      section.append(card);
      rendered.push({card,scene,timers:[],playing:false,paused:false,phase:0});
    });
    host.append(section);
  });

  function part(entry,name){return entry.card.querySelector('[data-part="'+name+'"]');}
  function setText(entry,name,text){const el=part(entry,name);if(el)el.textContent=text;}
  function changeSvg(entry,name,attrs){
    const el=entry.card.querySelector('[data-note="'+name+'"]');
    if(el)Object.keys(attrs).forEach(key=>el.setAttribute(key,String(attrs[key])));
  }
  function updateStage(entry){
    const a=entry.scene.action,after=entry.phase===2;
    entry.card.querySelector('.sg-demo-window').dataset.phase=String(entry.phase);
    const caption=entry.card.querySelector('[data-caption]');
    caption.textContent=after?entry.scene.result:entry.phase===1?'正在示範：'+entry.scene.title:'即將示範：'+entry.scene.desc;
    entry.card.classList.toggle('sg-demonstrated',after);
    const focused=entry.card.querySelector('[data-focus]');
    if(focused)focused.classList.toggle('sg-is-focus',entry.phase===1);
    const intro=['project','source','crop','recognition'].includes(entry.scene.type);
    if(intro){
      if(a==='create'||a==='open'){
        setText(entry,'project-title',after?'詩班練習曲':'尚未開啟專案');
        setText(entry,'project-name',after?'詩班練習曲':'—');
        setText(entry,'path',after?'文件 / PianoScoreStudio':'尚未選擇');
      } else if(a==='pdf'||a==='image'){
        setText(entry,'source-file',after?(a==='pdf'?'piano_score.pdf · 4 頁':'score_01.png'):'將 PDF 或掃描圖片匯入這裡');
        const preview=part(entry,'source-preview');
        if(preview)preview.style.opacity=after?'1':'.22';
      } else if(['detect','addCrop','moveCrop','resizeCrop','saveCrop'].includes(a)){
        const crop=part(entry,'crop-box'),extra=part(entry,'crop-box2');
        if(crop){
          crop.style.opacity=after?'1':'.3';
          crop.style.transform=after&&a==='moveCrop'?'translateY(-14px)':'translateY(0)';
          crop.style.height=after&&a==='resizeCrop'?'116px':'82px';
        }
        if(extra)extra.style.opacity=after&&a==='addCrop'?'1':'0';
      } else {
        setText(entry,'recognition-state',after?entry.scene.result:'尚未開始辨識');
        const bar=part(entry,'recognition-progress');
        if(bar)bar.style.width=after?(a==='prepare'?'32%':a==='homr'?'75%':'100%'):'0%';
      }
      return;
    }
    setText(entry,'pitch',after&&['pitch','fieldPitch'].includes(a)?'E5':'D5');
    setText(entry,'start',after&&a==='fieldStart'?'1/3':after&&a==='onset'?'2.5':'1');
    setText(entry,'duration',after&&a==='fieldDuration'?'2/3':after&&a==='duration'?'1.5':'1');
    setText(entry,'zoom',after&&a==='zoom'?'150%':'100%');
    setText(entry,'editor-feedback',after?entry.scene.result:'MIDI 草稿：等待修正');
    const marquee=part(entry,'marquee');
    if(marquee)marquee.style.opacity=after&&['marquee','bulk'].includes(a)?'1':'0';
    setText(entry,'marquee-label',after&&['marquee','bulk'].includes(a)?'已選取 2 音':'框選音符');
    changeSvg(entry,'n1',{y:after&&['pitch','fieldPitch'].includes(a)?'70':'89',x:after&&a==='bulk'?'75':'41',width:after&&a==='tie'?'194':'92',stroke:after&&['marquee','bulk'].includes(a)?'#efb22e':'none','stroke-width':3});
    changeSvg(entry,'n2',{x:after&&a==='bulk'?'178':'144',opacity:after&&['tie','deleteNote'].includes(a)?'0':'1',stroke:after&&['marquee','bulk'].includes(a)?'#efb22e':'none','stroke-width':3});
    changeSvg(entry,'n3',{x:after&&a==='onset'?'298':'247'});
    changeSvg(entry,'n4',{width:after&&a==='duration'?'137':'92'});
    changeSvg(entry,'added',{opacity:after&&a==='addNote'?'1':'0'});
  }
  function locateCursor(entry){
    const stage=entry.card.querySelector('.sg-demo-stage');
    const target=entry.card.querySelector('[data-focus]')||entry.card.querySelector('.sg-ui-main')||entry.card.querySelector('.sg-editor-roll');
    const cursor=entry.card.querySelector('.sg-cursor');
    const label=entry.card.querySelector('.sg-cursor-label');
    if(!stage||!target||!cursor||!label)return;
    const r=target.getBoundingClientRect(),container=stage.getBoundingClientRect();
    if(!container.width||!container.height)return;
    const x=Math.max(8,Math.min(container.width-32,r.left-container.left+Math.min(r.width*.65,125)));
    const y=Math.max(8,Math.min(container.height-32,r.top-container.top+Math.min(r.height*.55,35)));
    cursor.style.transform='translate('+x+'px,'+y+'px)';
    label.style.left=Math.max(5,Math.min(container.width-190,x+20))+'px';
    label.style.top=Math.max(5,Math.min(container.height-56,y+25))+'px';
    label.textContent=entry.scene.title;
  }
  function clear(entry){entry.timers.forEach(clearTimeout);entry.timers=[];}
  function phase(entry,value){
    entry.phase=value;updateStage(entry);
    if(value===1)requestAnimationFrame(()=>locateCursor(entry));
  }
  function schedule(entry,fn,ms){
    entry.timers.push(setTimeout(()=>{
      if(entry.playing&&!entry.paused&&!document.hidden)fn();
    },ms));
  }
  function begin(entry){
    clear(entry);
    if(entry.paused||document.hidden||!entry.playing)return;
    phase(entry,0);
    schedule(entry,()=>{phase(entry,1);schedule(entry,()=>{phase(entry,2);schedule(entry,()=>begin(entry),1700);},1600);},950);
  }
  function resume(entry){
    if(entry.paused||document.hidden||entry.playing)return;
    entry.playing=true;begin(entry);
  }
  function halt(entry){
    entry.playing=false;clear(entry);
  }
  rendered.forEach(entry=>{
    entry.card.querySelector('[data-replay]').addEventListener('click',()=>{
      entry.paused=false;
      entry.card.querySelector('[data-pause]').textContent='Ⅱ 暫停';
      entry.card.querySelector('[data-pause]').setAttribute('aria-pressed','false');
      entry.playing=true;begin(entry);
    });
    entry.card.querySelector('[data-pause]').addEventListener('click',event=>{
      entry.paused=!entry.paused;
      event.currentTarget.setAttribute('aria-pressed',String(entry.paused));
      event.currentTarget.textContent=entry.paused?'▶ 繼續':'Ⅱ 暫停';
      if(entry.paused)halt(entry);else resume(entry);
    });
    phase(entry,0);
  });
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(events=>{
      events.forEach(event=>{
        const entry=rendered.find(item=>item.card===event.target);
        if(!entry)return;
        if(event.isIntersecting)resume(entry);
        else halt(entry);
      });
    },{rootMargin:'150px 0px',threshold:.05});
    rendered.forEach(entry=>observer.observe(entry.card));
  }else{
    // Conservative fallback: run only one visible stage at a time.
    function inspect(){
      const height=window.innerHeight||800;
      rendered.forEach(entry=>{
        const r=entry.card.getBoundingClientRect();
        if(r.top<height+150&&r.bottom>-150)resume(entry);
        else halt(entry);
      });
    }
    window.addEventListener('scroll',inspect,{passive:true});
    inspect();
  }
  document.addEventListener('visibilitychange',()=>{
    rendered.forEach(entry=>{
      if(document.hidden)halt(entry);
      else {
        const r=entry.card.getBoundingClientRect();
        if(r.top<(window.innerHeight||800)+150&&r.bottom>-150)resume(entry);
      }
    });
  });
  // Native chapter anchors remain stable for bookmarks from the previous guide.
  if(location.hash.startsWith('#unit-')){
    const id=location.hash.slice(1);
    requestAnimationFrame(()=>{
      const target=document.getElementById(id);
      if(target)target.scrollIntoView({block:'start'});
    });
  }
})();