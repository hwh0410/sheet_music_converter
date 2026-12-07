/* V5.5.2 read-only Piano Roll preview, backed by the rhythm-analysis API. */
(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const ns = 'http://www.w3.org/2000/svg';
  function setEditorStage(stage) {
    const valid=['review','edit','export'];
    if(!valid.includes(stage))return;
    const panel=document.querySelector('.rhythm-panel');
    if(!panel)return;
    panel.dataset.editorStage=stage;
    const hints={
      review:'先選小節，對照右側掃描譜面與 Piano Roll，找出需要修正的音符。',
      edit:'點選 Piano Roll 的音符後使用編輯工具。變更會保存在修正版，不覆蓋 HOMR 原檔。',
      export:'先執行匯出前診斷，點選問題小節檢查，最後產生並下載 MuseScore 驗證檔。'
    };
    get('editorstagehint').textContent=hints[stage];
    document.querySelectorAll('[data-editor-stage]').forEach(button=>{
      const active=button.dataset.editorStage===stage;
      button.classList.toggle('active',active);
      if(active)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    });
  }
  document.querySelectorAll('[data-editor-stage]').forEach(button=>{
    button.addEventListener('click',()=>{
      setEditorStage(button.dataset.editorStage);
      if(button.dataset.editorStage==='edit' && report){
        drawMeasure();
        loadMidiDraftForMeasure();
      }
    });
  });
  get('editorhelpopen').addEventListener('click',()=>get('editorhelpdialog').showModal());
  get('editorhelpclose').addEventListener('click',()=>get('editorhelpdialog').close());
  let report = null;
  let partIndex = 0;
  let selectedMeasure = null;
  let onlyIssues = true;
  let staffFilter = 'all';
  let reference = null;
  let referencePage = 1;
  let measureLocations = null;
  let cropRequest = 0;
  let editingEvent = null;
  let restDiagnostics = [];
  let exportDiagnostics = null;
  let selectedMidiIds=new Set();
  let selectedMidiMeasureKey='';
  const beatNumber=value=>{
    const input=String(value??'0').trim();
    if(input.includes('/')){
      const pieces=input.split('/');
      if(pieces.length===2 && Number(pieces[1])!==0)return Number(pieces[0])/Number(pieces[1]);
    }
    return Number(input);
  };

  function svg(tag, attrs, title) {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs || {}).forEach(([key, value]) => node.setAttribute(key, String(value)));
    if (title) {
      const tooltip = document.createElementNS(ns, 'title');
      tooltip.textContent = title;
      node.appendChild(tooltip);
    }
    return node;
  }
  const noteName = e => {
    if (e.rest) return '休止符';
    const p = e.pitch;
    if (!p) return '未定音高';
    return `${p.step}${p.alter === 1 ? '♯' : p.alter === -1 ? '♭' : p.alter ? `(${p.alter})` : ''}${p.octave}`;
  };
  const semitone = p => p ? (p.octave + 1) * 12 + ({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[p.step] || 0) + p.alter : 0;
  const midiName = midi => {
    const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
    return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
  };
  function measureList() {
    return report?.parts[partIndex]?.measures || [];
  }
  function errorText(issue) {
    const where = issue.staff ? `譜表 ${issue.staff}／聲部 ${issue.voice}：` : '';
    const value = issue.extra_beats != null ? `（多 ${issue.extra_beats} 拍）` : issue.missing_beats != null ? `（少 ${issue.missing_beats} 拍）` : '';
    return `${where}${issue.message}${value}`;
  }
  function diagnosticsForMeasure(m) {
    return (exportDiagnostics?.checks || []).filter(c =>
      c.part === partIndex && Number(c.measure) === Number(m.index || m.number));
  }
  function renderExportDiagnostics() {
    const panel=get('exportdiagnostics');
    if (!panel) return;
    panel.replaceChildren();
    if (!exportDiagnostics) {
      panel.textContent='尚未執行匯出檢查';
      return;
    }
    const summary=document.createElement('p');
    summary.textContent=`匯出檢查：${exportDiagnostics.errors} 項錯誤、${exportDiagnostics.warnings} 項提醒；影響 ${exportDiagnostics.affected_measures} 小節`;
    panel.append(summary);
    for (const check of exportDiagnostics.checks.filter(c=>c.severity!=='ok')) {
      const button=document.createElement('button');
      button.type='button';
      button.className='export-check '+check.severity;
      button.textContent=`聲部組 ${Number(check.part ?? 0)+1}・第 ${check.measure ?? '?'} 小節：${check.message}`;
      if (Number.isInteger(check.part) && Number.isInteger(check.measure)) {
        button.addEventListener('click',()=>{
          partIndex=check.part;
          selectedMeasure=String(check.measure);
          get('rhythmpart').value=String(partIndex);
          refreshList();
          drawMeasure();
        });
      } else button.disabled=true;
      panel.append(button);
    }
  }
  async function refreshExportDiagnostics() {
    if (!pid) return;
    const current=pid;
    try {
      const data=await api(`/api/${current}/editor-export-diagnostics`);
      if (pid!==current) return;
      exportDiagnostics=data;
    } catch(e) {
      exportDiagnostics=null;
      const panel=get('exportdiagnostics');
      if(panel)panel.textContent='無法完成匯出檢查：'+e.message;
      return;
    }
    renderExportDiagnostics();
    refreshList();
  }
  function refreshList() {
    const list = get('rhythmlist');
    list.replaceChildren();
    const measures = measureList().filter(m => !onlyIssues || (m.issues.length || diagnosticsForMeasure(m).some(x=>x.severity==='error')));
    get('rhythmcount').textContent = `顯示 ${measures.length}／${measureList().length} 小節`;
    if (!measures.length) {
      const empty = document.createElement('p');
      empty.className = 'rhythm-muted';
      empty.textContent = '目前沒有符合條件的小節。';
      list.append(empty);
      return;
    }
    for (const m of measures) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rhythm-measure' + (m.number === selectedMeasure ? ' active' : '');
      const title = document.createElement('strong');
      title.textContent = `第 ${m.number} 小節`;
      const tag = document.createElement('span');
      const blocking=diagnosticsForMeasure(m).filter(x=>x.severity==='error').length;
      tag.className = (m.issues.length || blocking) ? 'rhythm-warning' : 'rhythm-ok';
      tag.textContent = blocking ? `${blocking} 項匯出阻擋` : m.issues.length ? `${m.issues.length} 項需確認` : '未發現異常';
      const sub = document.createElement('small');
      sub.textContent = `${m.time_signature || '拍號未知'} · 時間位置 ${m.furthest_beat} 拍`;
      button.append(title, tag, sub);
      button.addEventListener('click', () => {
        selectedMeasure = m.number;
        refreshList();
        drawMeasure();
        loadMidiDraftForMeasure();
      });
      list.append(button);
    }
  }
  function drawMeasure() {
    const target = get('rhythmroll');
    const warnings = get('rhythmwarnings');
    target.replaceChildren(); warnings.replaceChildren();
    editingEvent = null;
    for (const id of ['editsave','editaddrest','editaddchord','editdelete','editremoveslur','midifirsttie','editmoveleft','editmoveright']) get(id).disabled = true;
    get('rhythmnotelabel').textContent = '點選 Piano Roll 音符以編輯';
    const m = measureList().find(item => item.number === selectedMeasure);
    if (!m) { get('rhythmmeasuretitle').textContent = '請選擇小節'; return; }
    get('rhythmmeasuretitle').textContent = `第 ${m.number} 小節 · ${m.time_signature || '拍號未知'}`;
    const expected = m.expected_beats;
    get('rhythmbeatlabel').textContent = expected == null ? '無法判斷小節拍數' : `預期 ${expected} 拍 · 實際時間位置最遠 ${m.furthest_beat} 拍`;
    if (m.issues.length) {
      for (const issue of m.issues) {
        const row = document.createElement('li');
        row.textContent = errorText(issue);
        warnings.append(row);
      }
    } else {
      const row = document.createElement('li');
      row.textContent = '此小節未偵測到節奏異常。';
      warnings.append(row);
    }
    const restInfo=restDiagnostics.find(d=>d.part_index===partIndex && d.measure===m.index);
    if (restInfo) {
      for (const gap of restInfo.implied_gaps) {
        const li=document.createElement('li');
        li.textContent=`推算空白（不是 XML 休止符）：譜表 ${gap.staff}／聲部 ${gap.voice}，${gap.start}–${gap.end} 拍；需核對原圖與音符時值。`;
        warnings.append(li);
      }
      for (const gap of restInfo.overflows) {
        const li=document.createElement('li');
        li.textContent=`超出拍號：譜表 ${gap.staff}／聲部 ${gap.voice}，延伸至 ${gap.end} 拍。`;
        warnings.append(li);
      }
    }
    const events = m.events.filter(e => !e.hidden_rest && (staffFilter === 'all' || e.staff === staffFilter));
    // Hidden and implied rests belong to notation; do not turn gaps into MIDI events.
    if (!events.length) {
      target.textContent = '此譜表沒有可顯示的音符。';
      return;
    }
    const tones = events.filter(e => e.pitch).map(e => semitone(e.pitch));
    const high = tones.length ? Math.min(108, Math.max(...tones) + 2) : 72;
    const low = tones.length ? Math.max(12, Math.min(...tones) - 2) : 48;
    const lane = 20, top = 56, left = 68, beatWidth = 92;
    const beats = Math.max(4, Number(expected) || 0, Number(m.furthest_beat) || 0, ...events.map(e=>Number(e.midi_start??e.start)+Number(e.midi_duration??e.duration))) + .5;
    const width = Math.max(660, left + beats * beatWidth + 30);
    const height = top + (high - low + 1) * lane + 42;
    const chart = svg('svg', {width, height, viewBox:`0 0 ${width} ${height}`, role:'img', 'aria-label':`第 ${m.number} 小節 Piano Roll`});
    for (let note = high; note >= low; note--) {
      const y = top + (high - note) * lane;
      chart.append(svg('rect', {x:0,y,width,height:lane,fill:note % 12 === 1 || note % 12 === 3 || note % 12 === 6 || note % 12 === 8 || note % 12 === 10 ? '#e8edf3' : '#f8fafc'}));
      chart.append(svg('text', {x:58,y:y+14,'text-anchor':'end','font-size':11,fill:'#546175'}, null));
      chart.lastChild.textContent = midiName(note);
      chart.append(svg('line', {x1:left,y1:y+lane,x2:width,y2:y+lane,stroke:'#dfe5eb','stroke-width':1}));
    }
    if (expected != null && expected > 0) {
      const boundary = left + Number(expected) * beatWidth;
      chart.append(svg('rect', {x:boundary,y:top,width:Math.max(0,width-boundary),height:height-top-32,fill:'#f7dfd6',opacity:.4}));
    }
    for (let i=0; i<=Math.ceil(beats);i++) {
      const x = left + i * beatWidth;
      chart.append(svg('line', {x1:x,y1:top-7,x2:x,y2:height-32,stroke:i===expected?'#c45d37':'#a8b8c9','stroke-width':i===expected?3:1,'stroke-dasharray':i===expected?'':'3 5'}));
      const label = svg('text', {x:x+4,y:top-20,'font-size':12,fill:'#47566b'});
      label.textContent = `拍 ${i+1}`;
      chart.append(label);
    }
    events.forEach((e,index) => {
      const x = left + Number(e.midi_start ?? e.start) * beatWidth;
      const y = e.pitch ? top + (high - semitone(e.pitch)) * lane + 2 : top - 42;
      const w = Math.max(7, Number(e.midi_duration ?? e.duration) * beatWidth - 2);
      const color = e.rest ? '#ce9a53' : e.staff === '2' ? '#29957e' : '#4f85c7';
      const bar = svg('rect', {x,y,width:w,height:e.rest?15:lane-4,rx:4,fill:color, 'data-midi-id':e.midi_id??'',stroke:selectedMidiIds.has(String(e.midi_id))?'#f59e0b':e.tie_start?'#1f3555':'none','stroke-width':selectedMidiIds.has(String(e.midi_id))?3:e.tie_start?2:0,opacity:e.chord?.88:1},
        `${noteName(e)} · 譜表 ${e.staff}／聲部 ${e.voice} · ${e.start}–${e.end} 拍 · ${e.tie_start?'Tie 開始 ':''}${e.tie_stop?'Tie 結束 ':''}${e.slur.length?'Slur '+e.slur.join(','):''}`);
      if (Number.isInteger(e.note_index)) {
        bar.style.cursor = e.rest ? 'pointer' : 'ns-resize';
        const select = () => {
          editingEvent = e;
          if(e.midi_id!==undefined){
            get('midinoteselect').value=String(e.midi_id);
            loadMidiSelection();
          }
          if (e.pitch) {
            get('editstep').value = e.pitch.step;
            get('editalter').value = String(e.pitch.alter || 0);
            get('editoctave').value = String(e.pitch.octave);
          }
          const allowed = [...get('editduration').options].map(o=>Number(o.value));
          get('editduration').value = allowed.includes(Number(e.duration)) ? String(e.duration) : '';
          get('editsave').disabled = !e.pitch;
          get('editaddrest').disabled = !e.rest;
          get('editaddchord').disabled = e.rest || e.chord;
          get('editdelete').disabled = e.rest;
          get('midifirsttie').disabled = !e.pitch;
          get('editremoveslur').disabled = !e.slur?.includes('start');
          get('editmoveleft').disabled = e.rest || e.chord;
          get('editmoveright').disabled = e.rest || e.chord;
          get('rhythmnotelabel').textContent = '選取 ' + noteName(e) + '／譜表 ' + e.staff + '／聲部 ' + e.voice;
        };
        const pos = ev => {
          const pt=chart.createSVGPoint();pt.x=ev.clientX;pt.y=ev.clientY;
          return pt.matrixTransform(chart.getScreenCTM().inverse());
        };
        bar.addEventListener('pointerdown', ev => {
          if (ev.button !== 0) return;
          select();
          const p=pos(ev);
          const edge = p.x-x < 10 ? 'left' : x+w-p.x < 10 ? 'right' : 'body';
          const originalY=p.y, originalX=p.x;
          bar.setPointerCapture(ev.pointerId);
          let moved=false;
          const motion=event=>{
            const q=pos(event);
            if(Math.abs(q.y-originalY)>4 || Math.abs(q.x-originalX)>4) moved=true;
            if(edge==='body') bar.setAttribute('transform',`translate(${Math.round((q.x-originalX)/beatWidth*8)/8*beatWidth} ${e.pitch ? Math.round((q.y-originalY)/lane)*lane : 0})`);
            else {
              const delta=Math.round((q.x-originalX)/beatWidth*8)/8*beatWidth;
              const nw=Math.max(beatWidth/8, w+(edge==='right'?delta:-delta));
              bar.setAttribute('width',String(nw));
              if(edge==='left')bar.setAttribute('x',String(x+w-nw));
            }
          };
          const finish=async event=>{
            bar.removeEventListener('pointermove',motion);
            bar.removeEventListener('pointerup',finish);
            bar.removeEventListener('pointercancel',cancel);
            if(!moved) {bar.removeAttribute('transform');return;}
            const q=pos(event),change={};
            const dx=Math.round((q.x-originalX)/beatWidth*16)/16;
            const currentStart=Number(e.midi_start ?? e.start);
            const currentDuration=Number(e.midi_duration ?? e.duration);
            const isHorizontal=edge==='body' && Math.abs(q.x-originalX)>Math.abs(q.y-originalY)*1.4;
            if (edge==='left') {
              change.operation='midi';change.start=Math.max(0,currentStart+dx);
              change.duration=currentDuration-(change.start-currentStart);
            } else if (edge==='right') {
              change.operation='midi';change.start=currentStart;
              change.duration=currentDuration+dx;
            } else if (isHorizontal) {
              change.operation='midi';change.start=Math.max(0,currentStart+dx);
              change.duration=currentDuration;
            } else if(e.pitch) {
              const semis=semitone(e.pitch)-Math.round((q.y-originalY)/lane);
              const names=['C','C','D','D','E','F','F','G','G','A','A','B'];
              const alterations=[0,1,0,1,0,0,1,0,1,0,1,0];
              const pc=((semis%12)+12)%12;
              change.operation='pitch';
              change.pitch={step:names[pc],alter:alterations[pc],octave:Math.floor(semis/12)-1};
            } else {bar.removeAttribute('transform');drawMeasure();return;}
            bar.removeAttribute('transform');
            if(document.querySelector('.rhythm-panel')?.dataset.editorStage==='edit') {
              const m=measureList().find(x=>x.number===selectedMeasure);
              const payload={part:partIndex,measure:m.index,operation:'update',
                note:e.midi_id??String(e.note_index),staff:String(e.staff||'1'),
                pitch:change.pitch??e.pitch,
                start:String(change.start??currentStart),
                duration:String(change.duration??currentDuration)};
              try {
                get('midimeterstatus').textContent='正在套用 MIDI 音符數值…';
      const result=await api(`/api/${pid}/midi-first/note`,{
                  method:'POST',headers:{'Content-Type':'application/json'},
                  body:JSON.stringify(payload)
                });
                renderMidiDraft(result.measure);
                get('midifirstdownload').style.display='none';
                get('midimeterstatus').textContent='拖曳已儲存至 MIDI 草稿；尚未寫回 MusicXML。';
              }catch(error){drawMeasure();get('editstatus').textContent='MIDI 拖曳未套用：'+error.message;}
            }else{
              await submitOperation(change,e);
            }
          };
          const cancel=()=>{bar.removeEventListener('pointermove',motion);bar.removeEventListener('pointerup',finish);bar.removeEventListener('pointercancel',cancel);drawMeasure();};
          bar.addEventListener('pointermove',motion);
          bar.addEventListener('pointerup',finish);
          bar.addEventListener('pointercancel',cancel);
          ev.preventDefault();
        });
        bar.addEventListener('click',select);
      }
      chart.append(bar);
      if (e.rest || e.tie_start || e.tie_stop || e.slur.length) {
        const text = svg('text', {x:x+4,y:y+(e.rest?12:14),'font-size':10,fill:'#fff','pointer-events':'none'});
        text.textContent = e.rest ? '休止' : e.tie_start && e.tie_stop ? 'Tie↔' : e.tie_start ? 'Tie→' : e.tie_stop ? '←Tie' : 'Slur';
        chart.append(text);
      }
    });
    // Drag over empty grid space to select all intersected MIDI rectangles.
    if(document.querySelector('.rhythm-panel')?.dataset.editorStage==='edit'){
      const locate=ev=>{
        const pt=chart.createSVGPoint();pt.x=ev.clientX;pt.y=ev.clientY;
        return pt.matrixTransform(chart.getScreenCTM().inverse());
      };
      chart.addEventListener('dblclick',async ev=>{
        if(ev.target?.closest?.('[data-midi-id]'))return;
        const m=measureList().find(item=>item.number===selectedMeasure);
        if(!m||!pid)return;
        const point=locate(ev);
        const start=Math.max(0,Math.round((point.x-left)/beatWidth*8)/8);
        const pitchMidi=Math.min(127,Math.max(0,high-Math.floor((point.y-top)/lane)));
        const names=['C','C','D','D','E','F','F','G','G','A','A','B'];
        const alters=[0,1,0,1,0,0,1,0,1,0,1,0];
        const pitch={step:names[pitchMidi%12],alter:alters[pitchMidi%12],octave:Math.floor(pitchMidi/12)-1};
        const staff=get('rhythmstaff').value==='2'?'2':get('rhythmstaff').value==='1'?'1':get('midinotestaff').value||'1';
        ev.preventDefault();ev.stopPropagation();
        try{
          const result=await api(`/api/${pid}/midi-first/note`,{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({part:partIndex,measure:m.index,operation:'add',pitch,start:String(start),duration:'1',staff})
          });
          renderMidiDraft(result.measure);
          get('midifirstdownload').style.display='none';
          get('midimeterstatus').textContent='已在第 '+start+' 拍新增四分音符（MIDI 草稿）。';
        }catch(error){get('midimeterstatus').textContent='雙擊新增失敗：'+error.message;}
      });
      chart.addEventListener('pointerdown',ev=>{
        if(ev.button!==0)return;
        const onNote=!!ev.target?.getAttribute('data-midi-id');
        if(onNote)return; // Drag a note to edit; drag blank canvas to marquee-select.
        ev.stopPropagation();
        const origin=locate(ev);
        const marquee=svg('rect',{x:origin.x,y:origin.y,width:0,height:0,
          fill:'#86b7ff','fill-opacity':0.19,stroke:'#2563eb','stroke-dasharray':'5 3','pointer-events':'none'});
        chart.append(marquee);
        chart.setPointerCapture(ev.pointerId);
        const viewport=get('rhythmroll');
        let lastClientX=ev.clientX,lastClientY=ev.clientY;
        let scrollFrame=0;
        let scrolling=true;
        const redrawMarquee=()=>{
          const p=locate({clientX:lastClientX,clientY:lastClientY});
          marquee.setAttribute('x',Math.min(origin.x,p.x));
          marquee.setAttribute('y',Math.min(origin.y,p.y));
          marquee.setAttribute('width',Math.abs(origin.x-p.x));
          marquee.setAttribute('height',Math.abs(origin.y-p.y));
        };
        const autoScroll=()=>{
          if(!scrolling)return;
          const bounds=viewport.getBoundingClientRect(),edge=48;
          const speed=(point,min,max)=>{
            if(point<min+edge)return -Math.min(22,Math.max(2,(min+edge-point)*.45));
            if(point>max-edge)return Math.min(22,Math.max(2,(point-(max-edge))*.45));
            return 0;
          };
          const dy=speed(lastClientY,bounds.top,bounds.bottom);
          const dx=speed(lastClientX,bounds.left,bounds.right);
          if(dx||dy){
            viewport.scrollTop+=dy;viewport.scrollLeft+=dx;
            redrawMarquee();
          }
          scrollFrame=requestAnimationFrame(autoScroll);
        };
        scrollFrame=requestAnimationFrame(autoScroll);
        const move=e=>{
          lastClientX=e.clientX;lastClientY=e.clientY;
          const p=locate(e);
          marquee.setAttribute('x',Math.min(origin.x,p.x));
          marquee.setAttribute('y',Math.min(origin.y,p.y));
          marquee.setAttribute('width',Math.abs(origin.x-p.x));
          marquee.setAttribute('height',Math.abs(origin.y-p.y));
        };
        const end=e=>{
          scrolling=false;cancelAnimationFrame(scrollFrame);
          const p=locate(e);
          const didDrag=Math.abs(p.x-origin.x)>4 || Math.abs(p.y-origin.y)>4;
          const l=Math.min(origin.x,p.x),r=Math.max(origin.x,p.x);
          const t=Math.min(origin.y,p.y),b=Math.max(origin.y,p.y);
          marquee.remove();chart.removeEventListener('pointermove',move);
          chart.removeEventListener('pointerup',end);
          chart.removeEventListener('pointercancel',cancel);
          // Do not replace the SVG for an ordinary click: doing so destroys
          // the browser's click/dblclick target before the second click.
          if(!didDrag)return;
          selectedMidiIds=new Set();
          for(const event of events){
            if(event.midi_id===undefined)continue;
            const ex=left+Number(event.midi_start??event.start)*beatWidth;
            const ey=event.pitch?top+(high-semitone(event.pitch))*lane+2:top-42;
            const ew=Math.max(7,Number(event.midi_duration??event.duration)*beatWidth-2);
            if(ex<=r&&ex+ew>=l&&ey<=b&&ey+lane-4>=t)selectedMidiIds.add(String(event.midi_id));
          }
          get('midibulkcount').textContent='已選 '+selectedMidiIds.size+' 個音符';
          drawMeasure();
        };
        const cancel=()=>{scrolling=false;cancelAnimationFrame(scrollFrame);marquee.remove();chart.removeEventListener('pointermove',move);chart.removeEventListener('pointerup',end);chart.removeEventListener('pointercancel',cancel);};
        chart.addEventListener('pointermove',move);
        chart.addEventListener('pointerup',end);
        chart.addEventListener('pointercancel',cancel);
        ev.preventDefault();
      },true);
    }
    target.append(chart);
    selectSourceForMeasure();
    displayMeasureCrop();
  }
  function showReferencePage(page) {
    if (!reference) return;
    referencePage = Math.max(1, Math.min(Number(page) || 1, reference.pages));
    get('rhythmsourcepage').value = String(referencePage);
    const image = get('rhythmsourceimg');
    image.classList.remove('hidden');
    image.src = `/api/${pid}/reference/${referencePage}`;
    const scroller = image.parentElement;
    scroller.scrollTop = 0;
    scroller.scrollLeft = 0;
  }
  function selectSourceForMeasure() {
    if (!reference) return;
    const m = measureList().find(item => item.number === selectedMeasure);
    const known = reference.page_ranges.find(range => m && range.start_measure <= m.index && m.index <= range.end_measure);
    if (known) showReferencePage(known.page);
    else if (!get('rhythmsourceimg').getAttribute('src')) showReferencePage(referencePage);
    get('rhythmsourcestatus').textContent = known
      ? `已對應到第 ${known.page} 頁（第 ${known.start_measure}–${known.end_measure} 小節）；請自行移動到該小節。`
      : '缺少精確小節對頁資料；請手動選頁、縮放與捲動對照。';
  }
  function displayMeasureCrop() {
    const img = get('rhythmsourceimg');
    const m = measureList().find(x => x.number === selectedMeasure);
    if (!m || !measureLocations) return;
    const match = measureLocations.locations?.find(x => x.index === m.index);
    if (match) {
      get('rhythmsourcepage').value = String(match.page);
      referencePage = match.page;
      img.src = `/api/${pid}/measure-crop/${m.index}`;
      img.classList.remove('hidden');
      get('rhythmsourcestatus').textContent =
        `第 ${m.number} 小節：第 ${match.page} 頁定位通過（全曲 MusicXML 小節數已核對）。`;
      return;
    }
    const system = measureLocations.systems?.find(x => x.start_index <= m.index && m.index <= x.end_index);
    if (system) {
      get('rhythmsourcepage').value = String(system.page);
      referencePage = system.page;
      img.src = `/api/${pid}/system-crop/${m.index}`;
      img.classList.remove('hidden');
      get('rhythmsourcestatus').textContent =
        `第 ${m.number} 小節的小節框未驗證通過，已鎖定第 ${system.page} 頁的整行鋼琴譜供比對。`;
      return;
    }
    const pageInfo = measureLocations.pages?.find(p => p.start_index <= m.index && m.index <= p.end_index);
    if (pageInfo && reference) {
      showReferencePage(pageInfo.page);
      get('rhythmsourcestatus').textContent =
        '第 ' + pageInfo.page + ' 頁：整行對位未通過（XML ' + (pageInfo.xml_system_count ?? '?') + ' 行、影像 ' + (pageInfo.image_system_count ?? '?') + ' 行；' + (pageInfo.system_reason || '原因待確認') + '）。小節定位：' + (pageInfo.reason || '未驗證') + '。目前顯示整頁。';
    } else {
      get('rhythmsourcestatus').textContent =
        measureLocations.reason || '此小節尚無可靠的原圖座標，請手動對照。';
    }
  }
  async function loadMeasureLocations() {
    measureLocations = null;
    const current = pid;
    try {
      const data = await api(`/api/${current}/measure-locations`);
      if (pid !== current) return;
      measureLocations = data;
      displayMeasureCrop();
    } catch (e) {
      get('rhythmsourcestatus').textContent = '自動小節定位不可用：' + e.message;
    }
  }
  async function loadReference() {
    reference = null;
    get('rhythmsourceimg').removeAttribute('src');
    get('rhythmsourceimg').classList.add('hidden');
    get('rhythmsourcestatus').textContent = '正在尋找辨識輸入譜面…';
    const current = pid;
    try {
      const data = await api(`/api/${current}/reference`);
      if (pid !== current) return;
      reference = data;
      referencePage = 1;
      const pages = get('rhythmsourcepage');
      pages.replaceChildren();
      for (let n=1; n<=data.pages; n++) {
        const option = document.createElement('option');
        option.value = String(n);
        option.textContent = `第 ${n} / ${data.pages} 頁`;
        pages.append(option);
      }
      selectSourceForMeasure();
      } catch (e) {
      get('rhythmsourcestatus').textContent = e.message;
    }
  }
  let activeMidiDraft=null;
  function showMidiDraftInRoll(draft) {
    const m=measureList().find(x=>x.number===selectedMeasure);
    if(!m)return;
    const originals=new Map(m.events.filter(e=>!e.rest).map(e=>[String(e.midi_id??e.note_index),e]));
    m.events=draft.notes.map((n,i)=>{
      const prior=originals.get(n.id)||{};
      const start=beatNumber(n.start),duration=beatNumber(n.duration);
      return {...prior,note_index:/^\\d+$/.test(n.id)?Number(n.id):-(i+1),
        midi_id:n.id,pitch:n.pitch,rest:false,hidden_rest:false,chord:false,
        tie_start:false,tie_stop:false,slur:[],staff:String(n.staff||prior.staff||'1'),
        voice:'1',start,duration,end:start+duration,midi_start:start,midi_duration:duration};
    });
    m.furthest_beat=Math.max(0,...m.events.map(e=>e.end));
    m.issues=[];
    drawMeasure();
  }
  function renderMidiDraft(draft) {
    activeMidiDraft=draft;
    selectedMidiIds=new Set([...selectedMidiIds].filter(id=>draft.notes.some(n=>n.id===id)));
    get('midibulkcount').textContent='已選 '+selectedMidiIds.size+' 個音符';
    showMidiDraftInRoll(draft);
    const list=get('midinoteselect');
    const previous=list.value;
    list.replaceChildren();
    draft.notes.forEach(n=>{
      const opt=document.createElement('option');
      opt.value=n.id;
      opt.textContent=`${n.staff==='2'?'左手':'右手'} · ${n.pitch.step}${n.pitch.alter===1?'♯':n.pitch.alter===-1?'♭':''}${n.pitch.octave} · ${n.start} + ${n.duration} 拍`;
      list.append(opt);
    });
    if(draft.notes.some(n=>n.id===previous))list.value=previous;
    loadMidiSelection();
  }
  function loadMidiSelection() {
    const item=activeMidiDraft?.notes.find(n=>n.id===get('midinoteselect').value);
    if(!item)return;
    get('midinotestaff').value=String(item.staff||'1');
    get('midinotestart').value=item.start;
    get('midinoteduration').value=item.duration;
    get('editstep').value=item.pitch.step;
    get('editalter').value=String(item.pitch.alter||0);
    get('editoctave').value=String(item.pitch.octave);
  }
  get('midinoteselect').addEventListener('change',loadMidiSelection);
  async function editMidiNote(operation) {
    if(!pid||!report)return;
    const m=measureList().find(x=>x.number===selectedMeasure);
    if(!m)return;
    const note=get('midinoteselect').value;
    const payload={part:partIndex,measure:m.index,operation,note,staff:get('midinotestaff').value,
      pitch:{step:get('editstep').value,alter:Number(get('editalter').value),
             octave:Number(get('editoctave').value)},
      start:get('midinotestart').value,duration:get('midinoteduration').value};
    try {
      const result=await api(`/api/${pid}/midi-first/note`,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
      });
      renderMidiDraft(result.measure);
      get('midifirstdownload').style.display='none';
      get('midimeterstatus').textContent='MIDI 草稿已更新；尚未寫回 MusicXML。';
    } catch(error) {get('midimeterstatus').textContent='MIDI 編輯失敗：'+error.message;}
  }
  get('midibulkapply').addEventListener('click',async()=>{
    if(!pid||!report||selectedMidiIds.size===0){
      get('midimeterstatus').textContent='請先在 Piano Roll 空白處拖曳框選音符';return;
    }
    const m=measureList().find(x=>x.number===selectedMeasure);
    if(!m)return;
    try {
      const result=await api(`/api/${pid}/midi-first/bulk`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({part:partIndex,measure:m.index,notes:[...selectedMidiIds],
          start_delta:get('midibulkstart').value,duration_delta:get('midibulkduration').value})
      });
      renderMidiDraft(result.measure);
      get('midifirstdownload').style.display='none';
      get('midimeterstatus').textContent='已一次更新 '+selectedMidiIds.size+' 個音符（MIDI 草稿）';
    }catch(error){get('midimeterstatus').textContent='批次編輯失敗：'+error.message;}
  });
  get('midinoteadd').addEventListener('click',()=>editMidiNote('add'));
  get('midinoteupdate').addEventListener('click',()=>editMidiNote('update'));
  for(const id of ['midinotestart','midinoteduration']){
    get(id).addEventListener('change',()=>editMidiNote('update'));
    get(id).addEventListener('keydown',event=>{
      if(event.key==='Enter'){event.preventDefault();editMidiNote('update');}
    });
  }
  // Keep quick actions by the timeline, with one shared source of truth.
  const quickSelect=get('midiquickselect');
  const quickTie=get('midiquicktie');
  const quickCount=get('midiquickcount');
  const marqueeControl=get('midimarqueemode');
  const syncQuickTools=()=>{
    const active=marqueeControl.checked;
    quickSelect.setAttribute('aria-pressed',String(active));
    quickSelect.textContent=active?'框選中':'框選';
    quickCount.textContent=selectedMidiIds.size?'已選 '+selectedMidiIds.size+' 音':'尚未選取';
    quickTie.disabled=get('midifirsttie').disabled;
  };
  quickSelect.addEventListener('click',()=>{
    marqueeControl.checked=!marqueeControl.checked;
    marqueeControl.dispatchEvent(new Event('change',{bubbles:true}));
  });
  quickTie.addEventListener('click',()=>get('midifirsttie').click());
  // Pitch controls should live next to start/duration, not in the legacy row.
  const notesFields=document.querySelector('.midi-edit-notes .midi-field-grid');
  for(const id of ['editoctave','editalter','editstep']){
    const field=get(id).closest('label');
    if(field){field.classList.add('midi-field');notesFields.insertBefore(field,notesFields.firstChild);}
  }
  document.querySelector('.midi-edit-notes .midi-button-row').append(get('midifirsttie'));
  const syncSelectionLabel=()=>{quickCount.textContent=selectedMidiIds.size?'已選 '+selectedMidiIds.size+' 音':'尚未選取';};
  const selectedCountObserver=new MutationObserver(syncSelectionLabel);
  selectedCountObserver.observe(get('midibulkcount'),{childList:true,characterData:true,subtree:true});
  const tieObserver=new MutationObserver(syncQuickTools);
  tieObserver.observe(get('midifirsttie'),{attributes:true,attributeFilter:['disabled']});
  syncQuickTools();
  get('midimarqueemode').checked=false;
  get('midimarqueemode').addEventListener('change',()=>{
    syncQuickTools();
    get('midimeterstatus').textContent=get('midimarqueemode').checked?'框選模式已開啟：拖曳範圍（包含從音符上開始）':'框選模式已關閉：可直接拖曳音符';
  });
  get('midinotedelete').addEventListener('click',()=>editMidiNote('delete'));
  async function loadMidiDraftForMeasure() {
    if(!pid || !report)return;
    const m=measureList().find(item=>item.number===selectedMeasure);
    if(!m)return;
    const activePid=pid,activePart=partIndex,activeMeasure=m.index;
    const selectionKey=activePid+':'+activePart+':'+activeMeasure;
    if(selectionKey!==selectedMidiMeasureKey){selectedMidiIds=new Set();selectedMidiMeasureKey=selectionKey;}
    try {
      const draft=await api(`/api/${activePid}/midi-first/${activePart}/${activeMeasure}`);
      if(pid!==activePid || partIndex!==activePart || selectedMeasure!==m.number)return;
      renderMidiDraft(draft);
      const time=String(draft.meter||draft.original_meter||'4/4').split('/');
      get('midimeternum').value=time[0]||'4';
      get('midimeterden').value=time[1]||'4';
      get('midimeterstatus').textContent=draft.draft?'已有 MIDI 草稿（尚未寫回 MusicXML）':'尚未修改此小節 MIDI 草稿';

    } catch(error) {
      get('midimeterstatus').textContent='讀取草稿失敗：'+error.message;
    }
  }
  get('midifirstcommit').addEventListener('click',async()=>{
    if(!pid||!report)return;
    const m=measureList().find(x=>x.number===selectedMeasure);
    if(!m)return;
    const button=get('midifirstcommit');
    button.disabled=true;
    get('midimeterstatus').textContent='正在驗證並寫入修正版 MusicXML…';
    try {
      await api(`/api/${pid}/midi-first/commit`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({part:partIndex,measure:m.index,replace_legacy_notations:get('midireplacenotations').checked})
      });
      get('midifirstdownload').style.display='none';
      await refreshAfterEdit('此小節已寫入修正版 MusicXML；原始 HOMR 檔未修改。');
      await loadMidiDraftForMeasure();
      await updateHistoryButtons();
    }catch(error){get('midimeterstatus').textContent='無法安全儲存：'+error.message;}
    finally{button.disabled=false;}
  });
  get('midifirstpreview').addEventListener('click',async()=>{
    if(!pid || !report)return;
    const m=measureList().find(x=>x.number===selectedMeasure);
    if(!m)return;
    const button=get('midifirstpreview');
    button.disabled=true;
    get('midifirstdownload').style.display='none';
    get('midimeterstatus').textContent='正在重建單小節並回讀驗證…';
    try {
      await api(`/api/${pid}/midi-first/preview`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({part:partIndex,measure:m.index,replace_legacy_notations:get('midireplacenotations').checked})
      });
      get('midifirstdownload').href=`/api/${pid}/midi-first/preview-download`;
      get('midifirstdownload').style.display='';
      get('midimeterstatus').textContent='單小節預覽已通過回讀驗證；原始 MusicXML 未改動。';
    }catch(error){
      get('midimeterstatus').textContent='無法產生安全預覽：'+error.message;
    }finally{button.disabled=false;}
  });
  get('midimetersave').addEventListener('click',async()=>{
    if(!pid || !report)return;
    const m=measureList().find(item=>item.number===selectedMeasure);
    if(!m)return;
    const numerator=Number(get('midimeternum').value);
    const denominator=Number(get('midimeterden').value);
    if(!Number.isInteger(numerator)||numerator<=0)return get('midimeterstatus').textContent='請輸入正整數拍號';
    try {
      const result=await api(`/api/${pid}/midi-first/meter`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({part:partIndex,measure:m.index,numerator,denominator})
      });
      get('midifirstdownload').style.display='none';
      const bar=result.measure;
      const over=Number(bar.overhang_beats||0);
      get('midimeterstatus').textContent=`已儲存此小節 ${bar.meter} 草稿${over>0?'，仍有 '+over+' 拍超出草稿小節長度':''}；尚未寫回 MusicXML。`;
      get('midixmldownload').style.display='none';
    } catch(error) {get('midimeterstatus').textContent='拍號儲存失敗：'+error.message;}
  });
  function renderReport() {
    const summary = report.summary;
    get('rhythmsummary').textContent = `共 ${summary.measures} 小節 · ${summary.affected_measures} 小節需確認 · ${summary.issue_count} 項提示（可能包含合理的特殊記譜）`;
    const partSelect = get('rhythmpart');
    partSelect.replaceChildren();
    report.parts.forEach((part,i) => {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = `聲部組 ${part.id}`;
      partSelect.append(opt);
    });
    partSelect.value = String(partIndex);
    const options = measureList();
    if (!options.some(m=>m.number===selectedMeasure)) selectedMeasure = (options.find(m=>m.issues.length)||options[0])?.number||null;
    refreshList();drawMeasure();loadMidiDraftForMeasure();
  }
  async function loadReport() {
    if (!pid) { get('rhythmsummary').textContent = '請先開啟一個專案。'; return; }
    const current = pid;
    get('rhythmrefresh').disabled = true;
    get('rhythmsummary').textContent = '正在讀取節奏分析…';
    try {
      const data = await api(`/api/${current}/midi-timeline`);
      if (pid !== current) return;
      report = data; partIndex = 0; selectedMeasure = null; renderReport();
      await loadReference();
      await loadMeasureLocations();
      try { restDiagnostics=(await api(`/api/${current}/rest-diagnostics`)).measures || []; } catch(e) { restDiagnostics=[]; }
      drawMeasure();
      // The reference/diagnostic loads redraw the roll; restore editable
      // MIDI IDs and draft events only after the final initial render.
      await loadMidiDraftForMeasure();
      await updateHistoryButtons();
      await refreshExportDiagnostics();
    } catch (e) {
      report = null;
      get('rhythmsummary').textContent = e.message;
      get('rhythmlist').replaceChildren();
      get('rhythmroll').textContent = '完成 HOMR 辨識並輸出 MusicXML 後，即可在這裡查看。';
      get('rhythmwarnings').replaceChildren();
    } finally {get('rhythmrefresh').disabled = false;}
  }
  async function refreshAfterEdit(message) {
    const current=pid;
    const previousPart=partIndex;
    const previousMeasure=selectedMeasure;
    const data=await api(`/api/${current}/midi-timeline`);
    if(pid!==current)return;
    report=data;
    partIndex=previousPart;
    selectedMeasure=previousMeasure;
    try {
      const rests=await api(`/api/${current}/rest-diagnostics`);
      restDiagnostics=rests.measures||[];
    } catch(error) {
      restDiagnostics=[];
      get('editstatus').textContent='編輯已儲存，但休止符診斷更新失敗：'+error.message;
    }
    await refreshExportDiagnostics();
    if(pid!==current)return;
    renderReport();
    if(message)get('editstatus').textContent=message;
  }
  async function submitOperation(change, event=editingEvent) {
    const m=measureList().find(x=>x.number===selectedMeasure);
    if(!m || !event) return;
    const payload={part_index:partIndex,measure_index:m.index,note_index:event.note_index,...change};
    get('editstatus').textContent='正在儲存變更…';
    try {
      let result;
      if(change.operation==='midi') {
        result=await api(`/api/${pid}/midi-edit`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({part:partIndex,measure:m.index,note:event.note_index,start:change.start,duration:change.duration})});
      } else if(change.operation==='pitch') {
        result=await api(`/api/${pid}/edit-note`,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({part_index:partIndex,measure_index:m.index,note_index:event.note_index,pitch:change.pitch})});
      } else {
        result=await api(`/api/${pid}/note-operation`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      }
      await refreshAfterEdit('修改已儲存；已重新分析需確認事項與小節提醒。');
      get('editdownload').href=`/api/${pid}/edited-musicxml`;
      get('editdownload').style.display='';
      get('editstatus').textContent='修改已儲存，Piano Roll 已重新載入；請重新點選音符確認。';
      get('midixmldownload').style.display='none';
      await updateHistoryButtons();
    } catch(error) {
      get('editstatus').textContent='操作未套用：'+error.message;
      drawMeasure();
    }
  }
  get('editaddrest').addEventListener('click',()=>submitOperation({operation:'add',mode:'rest',
    pitch:{step:get('editstep').value,alter:Number(get('editalter').value),octave:Number(get('editoctave').value)}}));
  get('editaddchord').addEventListener('click',()=>submitOperation({operation:'add',mode:'chord',
    pitch:{step:get('editstep').value,alter:Number(get('editalter').value),octave:Number(get('editoctave').value)}}));
  let tieWriting=false;
  async function tieForwardDraft() {
    if(!pid || !editingEvent || tieWriting)return;
    const m=measureList().find(x=>x.number===selectedMeasure);
    if(!m)return;
    const note=editingEvent.midi_id??editingEvent.note_index;
    const activePid=pid, activePart=partIndex, activeMeasure=m.index;
    tieWriting=true;
    get('midifirsttie').disabled=true;
    get('midimeterstatus').textContent='正在合併 Tie 並驗證 MusicXML…';
    try {
      const result=await api(`/api/${activePid}/midi-first/tie`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({part:activePart,measure:activeMeasure,note})
      });
      get('midifirstdownload').style.display='none';
      const merged=result.measure;
      renderMidiDraft(merged);
      // The independently saved draft is never presented as a completed export.
      try {
        await api(`/api/${activePid}/midi-first/commit`,{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({part:activePart,measure:activeMeasure,replace_legacy_notations:get('midireplacenotations').checked})
        });
        if(pid===activePid){
          await refreshAfterEdit('Tie 已合併並正式寫入修正版 MusicXML。原始辨識檔未變更。');
          await loadMidiDraftForMeasure();
          await updateHistoryButtons();
          get('midimeterstatus').textContent='Tie 已寫入 MusicXML，並同步到專案輸出資料夾。';
        }
      }catch(saveError){
        get('editstatus').textContent='Tie 已合併為 MIDI 草稿，但尚未正式寫入 MusicXML。';
        get('midimeterstatus').textContent='Tie 草稿已保留；MusicXML 寫回受阻：'+saveError.message+'。請先檢查樂譜，再按「確定儲存小節」。';
      }
    }catch(error){
      get('editstatus').textContent='Tie 未合併：'+error.message;
      get('midimeterstatus').textContent='Tie 未合併：'+error.message;
    }finally{
      tieWriting=false;
      get('midifirsttie').disabled=!editingEvent?.pitch;
    }
  }
  get('midifirsttie').addEventListener('click',tieForwardDraft);
  document.addEventListener('keydown',event=>{
    if(event.key.toLowerCase()!=='t' || event.altKey || event.ctrlKey || event.metaKey)return;
    const target=event.target;
    if(target && (target.isContentEditable || ['INPUT','TEXTAREA','SELECT'].includes(target.tagName)))return;
    if(!document.body.classList.contains('rhythm-open'))return;
    if(document.querySelector('.rhythm-panel')?.dataset.editorStage!=='edit')return;
    if(!editingEvent)return;
    event.preventDefault();
    tieForwardDraft();
  });
  document.addEventListener('keydown',event=>{
    if(event.key.toLowerCase()!=='d'||event.repeat||event.altKey||event.ctrlKey||event.metaKey)return;
    const el=event.target;
    if(el&&(el.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(el.tagName)))return;
    if(!document.body.classList.contains('rhythm-open'))return;
    if(document.querySelector('.rhythm-panel')?.dataset.editorStage!=='edit')return;
    const selected=get('midinoteselect').value || editingEvent?.midi_id;
    if(!selected||!activeMidiDraft?.notes.some(n=>n.id===String(selected)))return;
    get('midinoteselect').value=String(selected);
    event.preventDefault();
    editMidiNote('delete');
  });
  get('editdelete').addEventListener('click',()=>submitOperation({operation:'delete'}));
  get('editremoveslur').addEventListener('click',()=>submitOperation({operation:'remove_slur_start'}));
  get('editmoveleft').addEventListener('click',()=>submitOperation({operation:'move',direction:'left'}));
  get('editmoveright').addEventListener('click',()=>submitOperation({operation:'move',direction:'right'}));
  async function updateHistoryButtons() {
    if (!pid) return;
    try {
      const r=await api(`/api/${pid}/edit-history/status`);
      get('editundo').disabled=!r.undo;
      get('editredo').disabled=!r.redo;
      get('editdownload').style.display=r.has_edited?'':'none';
      if(r.has_edited)get('editdownload').href=`/api/${pid}/edited-musicxml`;
    } catch(e) {get('editundo').disabled=true;get('editredo').disabled=true;}
  }
  async function editTravel(direction) {
    try {
      const result=await api(`/api/${pid}/edit-history/${direction}`,{method:'POST'});
      await refreshAfterEdit(direction==='undo'?'復原完成；已重新分析小節提醒':'重做完成；已重新分析小節提醒');
      await updateHistoryButtons();
    } catch(error) {get('editstatus').textContent='操作失敗：'+error.message;}
  }
  get('exportdiagnosticsrefresh').addEventListener('click',refreshExportDiagnostics);
  get('exportmidixml').addEventListener('click',async()=>{
    const button=get('exportmidixml');
    button.disabled=true;
    get('editstatus').textContent='正在驗證 MIDI 時間並產生 MusicXML…';
    try {
      await refreshExportDiagnostics();
      if(exportDiagnostics && !exportDiagnostics.ready)throw new Error('匯出前診斷未通過，請先處理下方標示的小節');
      const result=await api(`/api/${pid}/export-midi-musicxml`,{method:'POST'});
      get('midixmldownload').href=`/api/${pid}/midi-musicxml-download`;
      get('midixmldownload').style.display='';
      get('editstatus').textContent='已通過音符時間回讀驗證，請下載並使用 MuseScore 開啟確認。';
    } catch(error) {
      get('midixmldownload').style.display='none';
      get('editstatus').textContent='無法安全匯出：'+error.message;
    } finally {button.disabled=false;}
  });
  get('editundo').addEventListener('click',()=>editTravel('undo'));
  get('editredo').addEventListener('click',()=>editTravel('redo'));
  document.addEventListener('keydown',event=>{
    if(!document.body.classList.contains('rhythm-open'))return;
    if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
    if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='z'){
      event.preventDefault();
      editTravel(event.shiftKey?'redo':'undo');
    }
  });
  for (let oct = 0; oct <= 9; oct++) {
    const option = document.createElement('option');
    option.value = String(oct);
    option.textContent = String(oct);
    get('editoctave').append(option);
  }
  get('editsave').addEventListener('click', async () => {
    if(document.querySelector('.rhythm-panel')?.dataset.editorStage==='edit'){
      await editMidiNote('update');
      return;
    }
    if (!editingEvent || !pid) return;
    const m = measureList().find(x => x.number === selectedMeasure);
    if (!m) return;
    const duration = Number(get('editduration').value);
    const payload = {
      part_index: partIndex, measure_index: m.index, note_index: editingEvent.note_index,
      pitch: {step: get('editstep').value, alter: Number(get('editalter').value),
              octave: Number(get('editoctave').value)}
    };
    if (get('editduration').value && duration !== Number(editingEvent.duration)) payload.duration = duration;
    const button = get('editsave');
    button.disabled = true;
    get('editstatus').textContent = '正在儲存修改…';
    try {
      const result = await api(`/api/${pid}/edit-note`, {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)
      });
      await refreshAfterEdit('儲存成功：已重新分析小節提醒；原始掃描圖不會改變。');
      get('editdownload').href = `/api/${pid}/edited-musicxml`;
      get('editdownload').style.display = '';
      get('editstatus').textContent = '儲存成功：Piano Roll 已重新載入；右側掃描原圖不會改變。';
      get('midixmldownload').style.display='none';
      await updateHistoryButtons();
    } catch (error) {
      get('editstatus').textContent = '儲存失敗：' + error.message;
      button.disabled = false;
    }
  });
  get('rhythmopen').addEventListener('click', () => {
    document.body.classList.add('rhythm-open');
    loadReport();
  });
  get('rhythmclose').addEventListener('click', () => document.body.classList.remove('rhythm-open'));
  get('rhythmrefresh').addEventListener('click', loadReport);
  get('rhythmshowall').addEventListener('change', e => {onlyIssues = !e.target.checked;refreshList();});
  get('rhythmstaff').addEventListener('change', e => {staffFilter=e.target.value;drawMeasure();loadMidiDraftForMeasure();});
  get('rhythmpart').addEventListener('change', e => {partIndex=Number(e.target.value);selectedMeasure=null;renderReport();});
  get('rhythmsourcepage').addEventListener('change', e => {
    measureLocations = null;
    showReferencePage(Number(e.target.value));
    get('rhythmsourcestatus').textContent = '手動選擇的來源頁面；請縮放、捲動到需要比較的小節。';
  });
  get('rhythmsourcezoom').addEventListener('input', e => {
    const percent = Number(e.target.value);
    get('rhythmsourceimg').style.width = percent + '%';
    get('rhythmsourcezoomlabel').textContent = percent + '%';
  });
  get('rhythmsourceimg').addEventListener('error', () => {
    get('rhythmsourceimg').classList.add('hidden');
    get('rhythmsourcestatus').textContent = '無法載入此頁原圖。';
  });
  window.rhythmReset = () => {setEditorStage('review');exportDiagnostics=null;renderExportDiagnostics();report=null;reference=null;measureLocations=null;selectedMeasure=null;document.body.classList.remove('rhythm-open');};
  window.rhythmInvalidate = () => {report=null;};
})();
