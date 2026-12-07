const $=id=>document.getElementById(id);let pid=null,files=[],sel={},index=0,img=null,drag=null,loading=false,poll=null,editMode=false,selected=-1,history=[],redoStack=[],action=null,managed=false,projectName='';
const setStatus=t=>$('status').textContent=t;
async function api(url,opts){let r=await fetch(url,opts);let d=await r.json();if(!r.ok)throw Error(d.error||r.statusText);return d}
const key=()=>files[index]?.file;const bands=()=>sel[key()]||[];
function update(){ $('filecount').textContent=files.length?`${files.length} 張掃描圖片`:'尚未匯入';$('title').textContent=files.length?files[index].name:(projectName||'開始一份新樂譜');$('page').textContent=files.length?`${index+1} / ${files.length}`:'0 / 0';$('prev').disabled=index<=0;$('next').disabled=index>=files.length-1;$('count').textContent=`本頁 ${bands().length} 組 · 總計 ${Object.values(sel).reduce((n,a)=>n+a.length,0)} 組`}
function snapshot(){history.push(JSON.stringify(sel));if(history.length>90)history.shift();redoStack=[]}
function restore(raw){sel=JSON.parse(raw);update();paint();save(true).catch(console.error)}
function setProject(d){window.rhythmReset?.();pid=d.project;files=d.files;sel=d.selections;managed=!!d.managed;projectName=d.name||(managed&&d.folder?d.folder.split('/').filter(Boolean).pop():'');index=0;selected=-1;history=[];redoStack=[];img=null;$('canvas').classList.add('hidden');$('empty').classList.remove('hidden');['pdf','xml','loglink'].forEach(x=>$(x).classList.add('hidden'));update();if(files.length)show(0);$('projecthint').textContent=managed?'匯入 PDF 或圖片會追加至目前專案；所有輸出保存在下方資料夾。':'這是舊版或臨時專案。您可以在 Finder 查看來源與輸出位置。';setStatus(d.resumed?'已還原專案，裁切設定已載入':`已開啟 ${files.length} 張圖片`);refreshLocations()}
async function recent(){try{const d=await api('/api/projects');$('recent').innerHTML='<option value="">最近使用的專案…</option>';d.projects.forEach(p=>{let opt=document.createElement('option');opt.value=p.project;opt.textContent=`${p.name}（${p.count} 張）`;$('recent').append(opt)})}catch(e){console.error(e)}}


async function refreshLocations(){
 if(!pid)return;
 const current=pid;
 try{
  const d=await api('/api/'+current+'/locations');
  if(pid!==current)return;
  $('projectname').textContent=d.project_name||'目前專案';
  $('projectpath').textContent=d.project_folder;
  $('projectpath').title=d.project_folder;
  $('outputpath').textContent=d.output_folder;
  $('outputpath').title=d.output_folder;
  $('revealproject').disabled=false;
  $('revealoutput').disabled=false;
 }catch(e){setStatus('無法讀取專案路徑：'+e.message)}
}
async function revealFolder(kind){
 if(!pid)return;
 try{
  const d=await api('/api/'+pid+'/reveal/'+kind,{method:'POST'});
  setStatus('已在 Finder 開啟：'+d.path);
  await refreshLocations()
 }catch(e){alert('無法開啟資料夾：'+e.message)}
}
$('revealproject').onclick=()=>revealFolder('project');
$('revealoutput').onclick=()=>revealFolder('output');

let createWithImport=false;
function openProjectDialog(withImport){
 createWithImport=withImport;
 $('dialogtitle').textContent=withImport?'以樂譜建立新專案':'建立空白專案';
 $('dialognext').textContent=withImport?'步驟 3：建立完成後，再選擇要匯入的 PDF 或圖片。':'建立完成後，你可以隨時加入 PDF 或圖片。';
 $('projectinput').value='';
 $('projectconfirm').disabled=false;
 $('projectdialog').showModal();
 $('projectinput').focus();
}
$('createblank').onclick=()=>openProjectDialog(false);
$('createimport').onclick=()=>openProjectDialog(true);
$('projectcancel').onclick=()=>$('projectdialog').close();
$('projectform').onsubmit=async e=>{
 e.preventDefault();
 const name=$('projectinput').value.trim();
 if(!name)return;
 $('projectconfirm').disabled=true;
 setStatus('步驟 2：請在 Finder 選擇「儲存位置」，不是樂譜檔案…');
 try{
  const d=await api('/api/create-project',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});
  setProject(d);await recent();$('projectdialog').close();
  setStatus('專案已建立：'+name+(createWithImport?'。步驟 3：選擇要匯入的樂譜。':'。可隨時加入樂譜。'));
  if(createWithImport)$('newimports').click()
 }catch(e){alert('建立專案失敗：'+e.message);setStatus(e.message)}
 finally{$('projectconfirm').disabled=false}
};
async function addToProject(input){
 if(!input.length)return;
 const fd=new FormData();input.forEach(f=>fd.append('files',f));
 setStatus('正在加入專案，PDF 會轉成逐頁圖片…');
 try{
  const d=await api('/api/'+pid+'/add-files',{method:'POST',body:fd});
  setProject(d);await recent();setStatus('檔案已加入，目前共 '+files.length+' 張圖片')
 }catch(e){alert('加入專案失敗：'+e.message);setStatus(e.message)}
}
$('newimports').onchange=e=>{addToProject([...e.target.files]);e.target.value=''};

async function importPdf(file){
 if(!file)return;
 if(managed){await addToProject([file]);return}
 const fd=new FormData();fd.append('file',file);
 setStatus('正在將 PDF 轉成逐頁圖片，頁數較多時可能需要一些時間…');
 try{const d=await api('/api/upload-pdf',{method:'POST',body:fd});setProject(d);await recent();setStatus(`PDF 已匯入：${d.pdf_pages} 頁${d.pdf_reused?'（沿用現有圖片與裁切）':''}`)}
 catch(e){alert('PDF 匯入失敗：'+e.message);setStatus('PDF 匯入失敗')}
}
$('openpdf').onclick=async()=>{
 if(managed){$('pdfupload').click();return}
 setStatus('正在選擇 PDF 並轉換成圖片…');$('openpdf').disabled=true;
 try{const d=await api('/api/open-pdf',{method:'POST'});setProject(d);await recent();setStatus(`已載入 PDF：${d.pdf_pages} 頁${d.pdf_reused?'，沿用既有裁切專案':''}`)}
 catch(e){setStatus(e.message)}finally{$('openpdf').disabled=false}
};
$('pdfupload').onchange=e=>{const f=e.target.files[0];importPdf(f);e.target.value=''};
$('openfolder').onclick=async()=>{setStatus('正在開啟 Mac 資料夾選擇器…');try{setProject(await api('/api/open-folder',{method:'POST'}));await recent()}catch(e){setStatus(e.message)}};
$('recent').onchange=async e=>{let id=e.target.value;if(!id)return;try{let d=await api(`/api/${id}/state`);setProject({...d,project:id,resumed:true})}catch(e){alert(e.message)}};
function paint(){let canvas=$('canvas');if(!img)return;let wrap=$('drop');const width=Math.min(img.naturalWidth,Math.max(300,wrap.clientWidth-48));const scale=width/img.naturalWidth;canvas.width=Math.round(width*devicePixelRatio);canvas.height=Math.round(img.naturalHeight*scale*devicePixelRatio);canvas.style.width=width+'px';canvas.style.height=(img.naturalHeight*scale)+'px';let c=canvas.getContext('2d');c.scale(canvas.width/img.naturalWidth,canvas.height/img.naturalHeight);c.drawImage(img,0,0);const w=img.naturalWidth,h=img.naturalHeight;
function line(a,b,n,temp=false){c.fillStyle=temp?'rgba(191,69,32,.12)':'rgba(21,149,104,.11)';c.strokeStyle=temp?'#bf4520':(n===selected+1?'#bf4520':'#159568');c.lineWidth=Math.max(3,w/480);c.setLineDash(temp?[11,8]:[]);let x=w*.035,y=a*h,bw=w*.94,bh=(b-a)*h;c.fillRect(x,y,bw,bh);c.strokeRect(x,y,bw,bh);c.setLineDash([]);if(!temp){let tag=`鋼琴譜表 ${n}`;c.font=`bold ${Math.max(14,w/95)}px sans-serif`;let tw=c.measureText(tag).width+18;c.fillStyle='#159568';c.fillRect(x,y,tw,Math.max(23,w/60));c.fillStyle='white';c.fillText(tag,x+8,y+Math.max(16,w/83))}}
bands().forEach((x,i)=>line(x[0],x[1],i+1));if(drag)line(Math.min(...drag),Math.max(...drag),'',true)}
function yFrom(e){let r=$('canvas').getBoundingClientRect();return Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))}
async function show(i){if(!files.length)return;selected=-1;index=Math.max(0,Math.min(files.length-1,i));update();const current=key();img=new Image();img.onload=()=>{if(current===key()){ $('empty').classList.add('hidden');$('canvas').classList.remove('hidden');paint()}};img.src=`/api/${pid}/image/${current}`}
async function save(silent=false){if(!pid)return;await api(`/api/${pid}/selections`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({selections:sel})});if(!silent)setStatus('裁切設定已儲存')}
$('files').onchange=async e=>{let input=[...e.target.files];if(!input.length)return;if(managed){await addToProject(input);e.target.value='';return}let fd=new FormData();input.forEach(f=>fd.append('files',f));setStatus('圖片匯入中…');try{let d=await api('/api/upload',{method:'POST',body:fd});setProject(d);await recent();setStatus(`已匯入 ${files.length} 張圖片，請框選鋼琴譜表`)}catch(err){alert(err.message);setStatus('匯入失敗')}e.target.value=''};
$('drop').ondragover=e=>{e.preventDefault()};$('drop').ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length){if(e.dataTransfer.files.length===1&&e.dataTransfer.files[0].name.toLowerCase().endsWith('.pdf')){importPdf(e.dataTransfer.files[0]);return;}let input=$('files');const dt=new DataTransfer();[...e.dataTransfer.files].forEach(f=>dt.items.add(f));input.files=dt.files;input.dispatchEvent(new Event('change'))}};
function hit(y){let arr=bands();for(let i=arr.length-1;i>=0;i--){let [a,b]=arr[i],epsilon=.016;if(Math.abs(y-a)<epsilon)return {i,kind:'top'};if(Math.abs(y-b)<epsilon)return {i,kind:'bottom'};if(a<=y&&y<=b)return {i,kind:'move'}}return null}
$('canvas').addEventListener('pointerdown',e=>{if(!img)return;let y=yFrom(e);let h=editMode?hit(y):null;selected=h?h.i:-1;action={start:y,kind:h?h.kind:'create',i:h?.i,original:h?[...bands()[h.i]]:null};if(!h)snapshot();else snapshot();drag=h?null:[y,y];$('canvas').setPointerCapture(e.pointerId);paint()});
$('canvas').addEventListener('pointermove',e=>{if(!action)return;let y=yFrom(e);if(action.kind==='create'){drag=[action.start,y]}else{let [a,b]=action.original;let delta=y-action.start,lo=.006;if(action.kind==='move'){delta=Math.max(-a,Math.min(1-b,delta));bands()[action.i]=[a+delta,b+delta]}if(action.kind==='top')bands()[action.i]=[Math.max(0,Math.min(b-lo,y)),b];if(action.kind==='bottom')bands()[action.i]=[a,Math.min(1,Math.max(a+lo,y))]}paint()});
$('canvas').addEventListener('pointerup',async e=>{if(!action)return;let y=yFrom(e);if(action.kind==='create'){let [a,b]=[action.start,y].sort((x,y)=>x-y);if(b-a>=.008){bands().push([a,b]);bands().sort((x,y)=>x[0]-y[0]);selected=bands().findIndex(x=>x[0]===a)}}else{bands().sort((x,y)=>x[0]-y[0])}drag=null;action=null;update();paint();await save(true).catch(console.error)});
$('mode').onclick=()=>{editMode=!editMode;$('mode').classList.toggle('active',editMode);$('mode').textContent='編輯模式：'+(editMode?'調整框選':'新增框選');$('drop').classList.toggle('edit',editMode);setStatus(editMode?'編輯：拖曳框內或框邊界；點選後可刪除':'新增：拖曳空白區域新增框')};
$('delete').onclick=()=>{if(selected<0)return alert('請先點選一個框');snapshot();bands().splice(selected,1);selected=-1;update();paint();save(true)};
$('redo').onclick=()=>{if(!redoStack.length)return;history.push(JSON.stringify(sel));restore(redoStack.pop())};
$('autodetect').onclick=async()=>{if(!pid)return alert('請先開啟專案');try{let d=await api(`/api/${pid}/detect/${key()}`);if(!d.candidates.length)return alert(d.warning);if(!confirm(`找到 ${d.staves} 個五線譜，推測 ${d.candidates.length} 組鋼琴大譜表。\n這會取代本頁現有框選，確認後請人工檢查。`))return;snapshot();sel[key()]=d.candidates;selected=-1;update();paint();await save(true);setStatus(d.warning)}catch(e){alert(e.message)}};
$('detectall').onclick=async()=>{if(!pid)return alert('請先開啟專案');if(!confirm('只對尚未框選的頁面自動提議框選，原有手動框選會保留。結果仍需逐頁檢查，確定嗎？'))return;snapshot();let total=0;for(const f of files){if((sel[f.file]||[]).length)continue;try{let d=await api(`/api/${pid}/detect/${f.file}`);if(d.candidates.length){sel[f.file]=d.candidates;total++}}catch(e){console.error(e)}}await save(true);update();paint();setStatus(`已為 ${total} 頁建立候選框。請逐頁人工確認後輸出。`)};
$('prev').onclick=()=>show(index-1);$('next').onclick=()=>show(index+1);$('undo').onclick=()=>{if(!history.length)return;redoStack.push(JSON.stringify(sel));restore(history.pop())};$('clear').onclick=()=>{if(!files.length)return;if(confirm('清空本頁的全部框選？')){snapshot();sel[key()]=[];selected=-1;paint();update();save(true)}};
$('save').onclick=()=>save().catch(e=>alert(e.message));
$('export').onclick=async()=>{if(!pid)return alert('請先匯入圖片');try{await save(true);setStatus('正在整理譜表…');let d=await api(`/api/${pid}/export`,{method:'POST'});$('pdf').href=`/api/${pid}/download/pdf`;$('pdf').classList.remove('hidden');$('xml').classList.add('hidden');setStatus(`已輸出 ${d.pages} 頁、${d.systems} 組鋼琴譜表`+(d.skipped.length?`；${d.skipped.length} 張未框選圖片已略過`:''))}catch(e){alert(e.message);setStatus('輸出失敗')}};
$('homr').onclick=async()=>{if(!pid)return alert('請先匯入圖片');try{let d=await api(`/api/${pid}/homr`,{method:'POST'});$('xml').classList.add('hidden');$('loglink').href=`/api/${pid}/download/log`;$('loglink').classList.remove('hidden');$('homr').disabled=true;resetProgress();setStatus('HOMR 辨識中…');$('logs').textContent='正在開始…';if(poll)clearInterval(poll);poll=setInterval(check,1300);check()}catch(e){alert(e.message)}};
function clock(seconds){if(seconds===null||seconds===undefined)return '—';seconds=Math.max(0,Math.round(seconds));return `${Math.floor(seconds/60)}分 ${String(seconds%60).padStart(2,'0')}秒`}
function resetProgress(){ $('progressfill').style.width='0%';$('progressbar').setAttribute('aria-valuenow','0');$('progress').textContent='0%';$('progressdetail').textContent='準備辨識環境…';$('progresstime').textContent='經過時間 0分 00秒 · 預估剩餘 —' }
async function check(){try{let d=await api(`/api/${pid}/homr`);let pct=d.percent||0;let stage=d.stage||'idle';if(d.success)pct=100;
$('progressfill').style.width=`${pct}%`;$('progressbar').setAttribute('aria-valuenow',String(pct));$('progress').textContent=d.total?`${pct}% · ${d.done}/${d.total} 張`:'待命';
let label=stage==='merging'?'所有圖片辨識完成，正在合併 MusicXML…':stage==='completed'?'全部辨識與合併完成':stage==='failed'?'辨識失敗，請查看紀錄':stage==='starting'?'準備辨識環境…':d.running?`正在辨識：${d.current||'下一張圖片'}`:'尚未開始辨識';
$('progressdetail').textContent=label;let eta=d.eta_seconds==null?'—':`約 ${clock(d.eta_seconds)}（粗估）`;$('progresstime').textContent=`經過時間 ${clock(d.elapsed_seconds)} · 預估剩餘 ${d.running?eta:'—'}`;
$('logs').textContent=(d.lines||[]).join('\n');$('logs').scrollTop=$('logs').scrollHeight;
if(!d.running){if(poll)clearInterval(poll);poll=null;$('homr').disabled=false;if(d.success){$('xml').href=`/api/${pid}/download/xml`;$('xml').classList.remove('hidden');window.rhythmInvalidate?.();setStatus('辨識與 MusicXML 合併完成，請在 MuseScore 校正')}else if(stage==='failed'){setStatus('辨識未成功，請查看下方紀錄')}}}catch(e){if(poll)clearInterval(poll);poll=null;$('homr').disabled=false;setStatus(e.message)}}
window.addEventListener('resize',()=>{if(img)paint()});document.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;if(e.key==='ArrowLeft')show(index-1);if(e.key==='ArrowRight')show(index+1);if(e.key==='Backspace'&&files.length){e.preventDefault();$('undo').click()}});
update();recent();
