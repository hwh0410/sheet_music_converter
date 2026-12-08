(() => {
  'use strict';
  const root = document.getElementById('pss-interactive');
  if (!root) return;
  const shell = root.querySelector('[data-shell]');
  const side = root.querySelector('[data-side]');
  const cursor = root.querySelector('[data-cursor]');
  const tooltip = root.querySelector('[data-tooltip]');
  const stepLabel = root.querySelector('[data-step-label]');
  const status = root.querySelector('[data-status]');
  const feedback = root.querySelector('[data-feedback]');
  const progress = root.querySelector('[data-progress]');
  const empty = root.querySelector('[data-empty]');
  const score = root.querySelector('[data-score]');
  const crop = root.querySelector('[data-crop]');
  const editor = root.querySelector('[data-editor]');
  const exportPanel = root.querySelector('[data-export-panel]');
  const overlay = root.querySelector('[data-overlay]');
  const cropSecond = root.querySelector('[data-crop-second]');
  const cropDraw = root.querySelector('[data-crop-draw]');
  const cropHelp = root.querySelector('[data-crop-help]');
  const modeToggle = root.querySelector('[data-action="mode"]');
  let guideTimers = [], cropFrame=null;
  const workspace=root.querySelector('[data-workspace]');
  const cursorType=type=>{cursor.dataset.cursorType=type;};
  function cancelCropGesture(){
    if(cropFrame!==null)cancelAnimationFrame(cropFrame);
    cropFrame=null;delete shell.dataset.cropGesture;cursor.classList.remove('crop-direct');
  }
  function clearCropGeometry(el){for(const prop of ['left','right','top','width','height','transition'])el.style[prop]='';}
  function boxAt(el){const r=el.getBoundingClientRect(),w=workspace.getBoundingClientRect();return {x:r.left-w.left-workspace.clientLeft,y:r.top-w.top-workspace.clientTop,w:r.width,h:r.height};}
  function writeBox(el,b){el.style.left=b.x+'px';el.style.right='auto';el.style.top=b.y+'px';el.style.width=b.w+'px';el.style.height=b.h+'px';}
  function shellPoint(x,y){const w=workspace.getBoundingClientRect(),s=shell.getBoundingClientRect();return {x:w.left+workspace.clientLeft-s.left+x,y:w.top+workspace.clientTop-s.top+y};}
  function moveCropPointer(point){cursorMotion?.move(point,{straight:true});cursor.style.transform='translate('+point.x+'px,'+point.y+'px)';}
  function cropGeometry(key,box){
    if(key==='addcrop')return {start:{x:box.x,y:box.y},end:{x:box.x+box.w,y:box.y+box.h},boxAt:t=>({x:box.x,y:box.y,w:box.w*t,h:box.h*t})};
    if(key==='movecrop')return {start:{x:box.x+box.w/2,y:box.y+box.h/2},end:{x:box.x+box.w/2,y:box.y+box.h/2-11},boxAt:t=>({...box,y:box.y-11*t})};
    return {start:{x:box.x+box.w/2,y:box.y+box.h},end:{x:box.x+box.w/2,y:box.y+box.h+23},boxAt:t=>({...box,h:box.h+23*t})};
  }
  function animateCropGesture(key){
    const s=stage,b=beat,el=key==='addcrop'?cropSecond:crop;
    // Measure the same final rectangle that will remain after mouse-up.
    // A visible border is never pre-drawn before the crosshair reaches its start.
    el.style.transition='none';
    if(key==='addcrop')el.classList.add('visible');
    const box=boxAt(el);
    if(key==='addcrop')el.classList.remove('visible');
    if(!box.w||!box.h)return;
    const g=cropGeometry(key,box),start=shellPoint(g.start.x,g.start.y);
    cursorType(key==='addcrop'?'crosshair':'grab');
    cursor.classList.remove('clicking');
    if(window.pssCreateCursorMotion){cursorMotion??=window.pssCreateCursorMotion(cursor,tooltip,shell);cursorMotion.move(start);}
    else cursor.style.transform='translate('+start.x+'px,'+start.y+'px)';
    tooltip.textContent=key==='addcrop'?'移至新增框左上角':'移至保留框'+(key==='movecrop'?'中央':'下緣');
    tooltip.style.left=Math.max(8,Math.min(shell.clientWidth-198,start.x+24))+'px';tooltip.style.top='8px';
    guideTimers.push(setTimeout(()=>{
      if(stage!==s||beat!==b||mode!=='auto'||!playing)return;
      shell.dataset.cropGesture='dragging';cursor.classList.add('crop-direct');
      cursorType(key==='addcrop'?'crosshair':'grabbing');
      cursorMotion?.cancel();
      if(key==='addcrop')el.classList.add('visible');
      let origin=null;
      const draw=(time)=>{
        if(stage!==s||beat!==b||!playing){cropFrame=null;return;}
        if(origin===null)origin=time;
        const t=Math.min(1,Math.max(0,(time-origin)/900)),u=t*t*(3-2*t);
        const rect=g.boxAt(u);writeBox(el,rect);
        const x=g.start.x+(g.end.x-g.start.x)*u,y=g.start.y+(g.end.y-g.start.y)*u;
        moveCropPointer(shellPoint(x,y));
        if(t<1)cropFrame=requestAnimationFrame(draw);
        else{cropFrame=null;delete shell.dataset.cropGesture;cursorType(key==='addcrop'?'crosshair':'grab');}
      };
      writeBox(el,g.boxAt(0));moveCropPointer(start);
      if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){writeBox(el,g.boxAt(1));moveCropPointer(shellPoint(g.end.x,g.end.y));delete shell.dataset.cropGesture;cursorType(key==='addcrop'?'crosshair':'grab');}
      else cropFrame=requestAnimationFrame(draw);
    },1100));
  }
  const overlayTitle = root.querySelector('[data-overlay-title]');
  const overlayText = root.querySelector('[data-overlay-text]');
  const overlayField = root.querySelector('[data-overlay-field]');
  const overlayBtn = root.querySelector('[data-overlay-button]');
  const shiftedNote = root.querySelector('[data-note-primary]');
  const modeButtons = [...root.querySelectorAll('[data-mode]')];
  const tabs = [...root.querySelectorAll('[data-stage]')];
  const actionButtons = [...root.querySelectorAll('[data-action]')];
  const title = root.querySelector('[data-title]');
  const current = root.querySelector('[data-current]');
  const help = root.querySelector('[data-help]');
  const autoButton = root.querySelector('[data-play]');
  const watchMode = new URLSearchParams(location.search).get('watch')==='1';
  const requestedStage = Number(new URLSearchParams(location.search).get('stage'));
  const initialStage = watchMode && Number.isInteger(requestedStage) && requestedStage>=0 && requestedStage<=3 ? requestedStage : 0;
  const combinedIntro=watchMode && initialStage===0 && new URLSearchParams(location.search).get('through')==='1';
  let cursorMotion=null;
  let stage = initialStage, beat = 0, mode = 'auto', playing = false, task = null, visible = true;
  const stages = [
    {
      title: '建立專案', desc: '先建立有名稱、有儲存位置的樂譜工作區。',
      beats: [
        ['create', '點選「以樂譜建立專案」', '先按左側的「＋ 以樂譜建立專案」'],
        ['confirm', '輸入名稱並選擇儲存位置', '輸入「詩班練習曲」後確認建立']
      ]
    }, {
      title: '匯入 PDF', desc: '從電腦選取掃描樂譜，不需要重新打譜。',
      beats: [
        ['import', '點選「＋ 上傳 PDF」', '使用「＋ 上傳 PDF」匯入示範樂譜']
      ]
    }, {
      title: '偵測與調整譜表', desc: '自動偵測的綠框可能不完整；用新增框選補上漏掉的譜表，再切換調整框選修正邊界。',
      beats: [
        ['detect', '先執行自動偵測', '自動辨識可能漏掉或裁掉部分譜線'],
        ['addcrop', '新增框選：拖曳補一組譜表', '以十字游標從左上角拖至右下角，新增綠色保留框'],
        ['mode', '切換為調整框選', '按「編輯模式」切換成「調整框選」'],
        ['movecrop', '移動既有保留框', '張開手掌移到綠框內，抓住後向上移動整個保留框'],
        ['resizecrop', '拖曳邊界補齊譜線', '拖曳綠框下緣，向下加高框選範圍'],
        ['save', '確認框選後儲存', '確認所有鋼琴譜表已完整保留，再儲存裁切設定']
      ]
    }, {
      title: '執行 HOMR 辨識', desc: '先整理裁切結果，再啟動光學樂譜辨識。',
      beats: [
        ['prepare', '整理譜表並輸出', '將框選後的譜表整理成辨識輸入'],
        ['homr', '開始 HOMR 辨識', '啟動 HOMR 並觀察下方進度'],
        ['progress', '等待辨識完成', '完成後即可進入小節檢查']
      ]
    }

  ];
  if(combinedIntro)stages[1].beats.push(['imported','PDF 已載入','確認樂譜出現在工作台，接下來可進行譜表框選']);
  const labels = ['建立專案','匯入 PDF','偵測譜表','HOMR 辨識'];
  const targets = {
    create: 'create', confirm: 'confirm', import: 'import',
    detect: 'detect', addcrop: 'addcrop', mode: 'mode', movecrop: 'movecrop', resizecrop: 'resizecrop', save: 'save', prepare: 'prepare',
    homr: 'homr', progress: 'progress', openeditor: 'openeditor',
    note: 'note', commit: 'commit', validate: 'validate',
    generate: 'generate', download: 'download', score:'detect'
  };
  const q = id => root.querySelector('[data-action="' + id + '"]');
  function setVisible(el, isVisible, className = 'show') {
    if (!el) return;
    el.classList.toggle(className, !!isVisible);
  }
  function isAtLeast(s, b) { return stage > s || (stage === s && beat >= b); }
  function showState() {
    guideTimers.forEach(clearTimeout); guideTimers=[];cancelCropGesture();
    clearCropGeometry(crop);clearCropGeometry(cropSecond);cursorType('arrow');
    const key = stages[stage].beats[beat][0];
    const hasProject = isAtLeast(1,0);
    const hasPdf = isAtLeast(2,0) || (combinedIntro && stage===1 && beat>=1);
    const hasCrop = isAtLeast(2,1);
    const addedCrop = stage>2 || (stage===2 && beat>=2);
    const adjustMode = stage>2 || (stage===2 && beat>=3);
    const movedCrop = stage>2 || (stage===2 && beat>=4);
    const resizedCrop = stage>2 || (stage===2 && beat>=5);
    const hasEditor = false;
    const isExport = false;
    empty.hidden = hasPdf;
    score.hidden = !hasPdf || hasEditor;
    setVisible(crop,hasCrop && !hasEditor,'visible');
    setVisible(cropSecond,addedCrop && !hasEditor,'visible');
    setVisible(cropDraw,stage===2 && key==='addcrop' && !(watchMode&&mode==='auto'),'show');
    cropDraw.classList.remove('drawing');
    crop.classList.toggle('adjustable',stage===2 && adjustMode);
    crop.classList.toggle('moved',movedCrop);
    crop.classList.toggle('expanded',resizedCrop);
    modeToggle.textContent = stage>=2 ? ('編輯模式：'+(adjustMode?'調整框選':'新增框選')) : '編輯模式：選取／調整';
    cropHelp.textContent=stage===2 ? ({
      detect:'自動辨識的第一組框偏小，請人工確認。',
      addcrop:'新增框選：十字游標從左上角按住，斜向右下拖曳。',
      mode:'按「編輯模式」切換到調整框選。',
      movecrop:'調整框選：拖曳框內，移動整個保留區域。',
      resizecrop:'調整框選：拖曳框上下邊緣修正框選高度。',
      save:'已補齊譜表，請儲存裁切設定。'
    }[key] || '') : '';
    setVisible(cropHelp,stage===2,'show');
    setVisible(editor,hasEditor,'show');
    setVisible(exportPanel,isExport,'show');
    setVisible(overlay,key === 'confirm' || key === 'progress');
    overlayBtn.dataset.action = key === 'progress' ? 'progress' : 'confirm';
    if (key === 'confirm') {
      overlayTitle.textContent = '建立新專案';
      overlayText.textContent = '專案名稱 → 選擇儲存位置';
      overlayField.textContent = '詩班練習曲';
      overlayField.hidden = false;
      overlayBtn.hidden = false;
      overlayBtn.textContent = '下一步：選擇儲存位置';
    } else if (key === 'progress') {
      overlayTitle.textContent = 'HOMR 樂譜辨識';
      overlayText.textContent = '正在辨識示範圖片（此處不會真的執行模型）';
      overlayField.textContent = '辨識完成：100%';
      overlayField.hidden = false;
      overlayBtn.hidden = false;
      overlayBtn.textContent = '辨識完成，查看結果 →';
    }
    progress.style.width = key === 'progress' ? '100%' : stage >= 4 ? '100%' : '0%';
    shiftedNote.classList.toggle('shift', stage > 4);
    root.querySelector('[data-commit-status]').textContent = (stage > 4)
      ? '✓ 已產生預覽並確定儲存小節' : 'MIDI 草稿：尚未正式寫入 MusicXML';
    root.querySelector('[data-export-status]').textContent = stage === 5 && beat >= 2
      ? '✓ choir-practice.musicxml 準備完成' : 'MusicXML 匯出前診斷：示範檢查通過';
    root.querySelector('[data-filecount]').textContent = hasPdf ? '已匯入 1 份 PDF' : '尚未匯入';
    root.querySelector('[data-projectname]').textContent = hasProject ? '詩班練習曲' : '尚未開啟專案';
    title.textContent = hasProject ? '詩班練習曲' : '開始一份新樂譜';
    root.querySelector('[data-work-title]').textContent = hasEditor ? 'MusicXML 音符編輯' : hasPdf ? '掃描鋼琴樂譜 · 第 1 頁' : '將 PDF 或掃描圖片匯入這裡';
    const descr = stages[stage].beats[beat];
    stepLabel.textContent = combinedIntro ? '01 / 08 · 建立專案與匯入 PDF' : String(watchMode&&stage>=2?stage:stage+1).padStart(2,'0') + (watchMode?' / 08 · ':' / 09 · ') + stages[stage].title;
    status.textContent = descr[1];
    help.textContent = stages[stage].desc;
    feedback.textContent = mode === 'practice'
      ? '請點擊畫面中綠色高亮的控制項：' + descr[2]
      : '自動示範：' + descr[2];
    tabs.forEach((tab,i) => {
      if (i===stage) tab.setAttribute('aria-current','step');
      else tab.removeAttribute('aria-current');
    });
    actionButtons.forEach(b => b.classList.remove('target'));
    const cropGesture=watchMode&&mode==='auto'&&['addcrop','movecrop','resizecrop'].includes(key);
    let target = cropGesture?null:q(targets[key]);
    if(cropGesture&&playing)animateCropGesture(key);
     if (key === 'progress') target = overlayBtn;
    if (key==='imported') tooltip.textContent='✓ PDF 已載入，可進行譜表框選';
    if (target) target.classList.add('target');
    if (target) {
      if (side.contains(target)) {
        // Scroll only inside the simulated sidebar. Never scroll the actual page.
        const y = target.offsetTop - side.offsetTop - side.clientHeight / 2 + target.offsetHeight / 2;
        side.scrollTo({top:Math.max(0,y),behavior:'auto'});
      }
      requestAnimationFrame(()=>movePointer(target,descr[1]));
      if(mode==='auto' && ['addcrop','movecrop','resizecrop'].includes(key)){
        const s=stage,b=beat;
        guideTimers.push(setTimeout(()=>{
          if(stage!==s||beat!==b||mode!=='auto'||!playing)return;
          const rect=target.getBoundingClientRect(),wr=shell.getBoundingClientRect();
          const x=Math.max(4,Math.min(wr.width-28,rect.left-wr.left+rect.width*.52));
          const y=Math.max(4,Math.min(wr.height-30,rect.top-wr.top+rect.height*.5+(key==='movecrop'?-16:22)));
          cursorMotion?.move({x,y},{straight:true});
          cursor.style.transform='translate('+x+'px,'+y+'px)';
          if(key==='addcrop')cropDraw.classList.add('drawing');
          if(key==='movecrop')crop.style.top='78px';
          if(key==='resizecrop')crop.style.height='69px';
        },950));
      }
    }
    current.textContent = combinedIntro?'1／8':watchMode?(stage>=2?stage:stage+1)+'／8':(stage+1)+'／9';
    root.querySelector('[data-previous]').disabled = stage === 0 && beat === 0;
    root.querySelector('[data-next]').textContent = stage === 3 && beat === stages[3].beats.length-1 ? '進入音符編輯教學 →' : '下一步 →';
    window.dispatchEvent(new CustomEvent('pss-intro-stage-changed',{detail:{stage}}));
  }
  function movePointer(el, message) {
    const a=el.getBoundingClientRect(), b=shell.getBoundingClientRect();
    if (!a.width || !a.height) return;
    const x=Math.max(4,Math.min(b.width-28,a.left-b.left+a.width*.54));
    const y=Math.max(4,Math.min(b.height-30,a.top-b.top+a.height*.45));
    if(watchMode&&window.pssCreateCursorMotion){cursorMotion??=window.pssCreateCursorMotion(cursor,tooltip,shell);cursorMotion.move({x,y});}
    else cursor.style.transform='translate('+x+'px,'+y+'px)';
    let tx=Math.max(8,Math.min(b.width-198,x+24));
    let ty=Math.max(8,Math.min(b.height-79,y+35));
    tooltip.style.left=tx+'px';tooltip.style.top=ty+'px';tooltip.textContent=message;
  }
  function stop() { cancelCropGesture();cursorMotion?.cancel();guideTimers.forEach(clearTimeout);guideTimers=[];playing=false;clearTimeout(task);task=null;autoButton.textContent='▶ 播放循環';autoButton.setAttribute('aria-pressed','false');}
  function next(){
    if (beat < stages[stage].beats.length - 1) beat++;
    else if(combinedIntro){stage=stage===0?1:0;beat=0;}
    else if(watchMode){beat=0;}
    else if(stage<3){stage++;beat=0;}
    else{
      stop();
      window.dispatchEvent(new CustomEvent('pss-intro-complete'));
      return;
    }
    showState();
  }
  function previous(){
    if(beat>0)beat--;
    else if(stage>0){stage--;beat=stages[stage].beats.length-1;}
    showState();
  }
  function schedule(){
    clearTimeout(task);
    if (!playing || !visible || document.hidden) return;
    task=setTimeout(()=>{
      cursor.classList.remove('clicking');
      void cursor.offsetWidth;
      if(!['imported','addcrop','movecrop','resizecrop'].includes(stages[stage].beats[beat][0]))cursor.classList.add('clicking');
      next();
      schedule();
    },2400);
  }
  function play(){
    mode='auto';setModeButtons();
    playing=true;autoButton.textContent='Ⅱ 暫停示範';autoButton.setAttribute('aria-pressed','true');
    showState();schedule();
  }
  function setModeButtons(){
    modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  }
  modeButtons.forEach(b=>b.addEventListener('click',()=>{
    stop();mode=b.dataset.mode;setModeButtons();stage=0;beat=0;showState();
    if(mode==='auto') play();
  }));
  autoButton.addEventListener('click',()=>{if(playing)stop();else play();});
  root.querySelector('[data-next]').addEventListener('click',()=>{stop();next();});
  root.querySelector('[data-previous]').addEventListener('click',()=>{stop();previous();});
  root.querySelector('[data-restart]').addEventListener('click',()=>{stop();stage=0;beat=0;showState();if(mode==='auto')play();});
  tabs.forEach((t,i)=>t.addEventListener('click',()=>{stop();stage=i;beat=0;showState();if(mode==='auto')play();}));
  // Unified guide owns the chapter navigation. The early steps may be revisited
  // from anywhere without creating a second animated editor.
  window.addEventListener('pss-select-intro-stage',event=>{
    const i=Number(event.detail?.stage);
    if(!Number.isInteger(i)||i<0||i>3)return;
    stop();stage=i;beat=0;showState();
    if(event.detail?.autoplay)play();
  });
  window.addEventListener('pss-pause-intro',()=>stop());
  root.addEventListener('click',event=>{
    const tab=event.target.closest('[data-stage]');
    if(tab)window.dispatchEvent(new CustomEvent('pss-intro-stage-changed',{detail:{stage:Number(tab.dataset.stage)}}));
  });
  let lastDragFinished=0;
  actionButtons.forEach(b=>b.addEventListener('click',()=>{
    if(Date.now()-lastDragFinished<350)return;
    if(mode !== 'practice') {stop();mode='practice';setModeButtons();showState();return;}
    const key=stages[stage].beats[beat][0];
    if(['addcrop','movecrop','resizecrop'].includes(key)){
      feedback.textContent='這個步驟要按住綠色高亮區域並拖曳，不是直接點一下。';
      return;
    }
    if (b.dataset.action===targets[key]) {
      cursor.classList.remove('clicking');void cursor.offsetWidth;cursor.classList.add('clicking');
      next();
    } else {
      feedback.textContent='這不是目前的目標按鈕。請尋找綠色高亮的位置。';
    }
  }));
  // Pointer-based editing practice: users must actually drag to proceed.
  // Keyboard Enter/Space is available as an accessible alternative.
  [cropDraw,q('movecrop'),q('resizecrop')].forEach(el=>{
    let startY=null;
    el.addEventListener('pointerdown',e=>{
      if(mode!=='practice')return;
      const key=stages[stage].beats[beat][0];
      if(el.dataset.action!==key)return;
      startY=e.clientY;
      if(el.setPointerCapture)el.setPointerCapture(e.pointerId);
      if(key==='addcrop')cropDraw.classList.add('drawing');
    });
    el.addEventListener('pointermove',e=>{
      if(startY===null || mode!=='practice')return;
      const key=stages[stage].beats[beat][0];
      if(el.dataset.action!==key)return;
      const dy=e.clientY-startY;
      if(key==='addcrop'){
        cropSecond.classList.add('visible');
        cropSecond.style.height=Math.max(5,Math.min(66,dy))+'px';
      }else if(key==='movecrop'){
        crop.style.top=Math.max(65,Math.min(115,89+dy))+'px';
      }else if(key==='resizecrop'){
        crop.style.height=Math.max(26,Math.min(95,46+dy))+'px';
      }
    });
    el.addEventListener('pointerup',e=>{
      if(startY===null)return;
      const key=stages[stage].beats[beat][0];
      const delta=e.clientY-startY;
      startY=null;
      cropDraw.classList.remove('drawing');
      const valid=key==='addcrop'?delta>12:(key==='movecrop'?delta< -8:delta>8);
      if(valid){lastDragFinished=Date.now();next();}
      else {showState();feedback.textContent='請按住綠色高亮區域，拖曳一小段距離再放開。';}
    });
    el.addEventListener('pointercancel',()=>{startY=null;cropDraw.classList.remove('drawing');});
    el.addEventListener('keydown',e=>{
      if(mode!=='practice'||!['Enter',' '].includes(e.key))return;
      const key=stages[stage].beats[beat][0];
      if(el.dataset.action===key){e.preventDefault();next();}
    });
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&playing)schedule();else clearTimeout(task);});
  if('IntersectionObserver' in window){
    new IntersectionObserver(entries=>{
      visible=entries[0]?.isIntersecting??true;
      if(playing)schedule();
    },{threshold:0.04}).observe(root);
  }
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  setModeButtons();showState();
  if(!watchMode && !reduced)play();
  // In the long guide the host starts only visible frames; all other frames
  // remain motionless. The original workstation/animation code is unchanged.
  if(watchMode){
    window.addEventListener('message',event=>{
      if(event.origin!==location.origin || event.source!==window.parent)return;
      if(event.data?.type==='pss-demo-play'){if(!playing)play();}
      if(event.data?.type==='pss-demo-pause'){stop();}
    });
    if(window.parent!==window)window.parent.postMessage({type:'pss-demo-ready'},location.origin);
  }
  window.addEventListener('resize',()=>showState());
})();
