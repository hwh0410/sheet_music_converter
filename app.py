#!/usr/bin/env python3
"""Local-only Piano Score Studio web application."""
from __future__ import annotations
import sys, io, json, os, re, shutil, subprocess, threading, uuid, time, traceback, hashlib
import xml.etree.ElementTree as ET
from pathlib import Path
from flask import Flask, request, jsonify, send_file, render_template, abort
from PIL import Image, ImageOps, ImageFile
import fitz  # PyMuPDF: PDF rasterizer
import numpy as np
from musicxml_merge import merge_musicxml

Image.MAX_IMAGE_PIXELS = 45_000_000
ImageFile.LOAD_TRUNCATED_IMAGES = False
ROOT = Path(__file__).resolve().parent
if getattr(sys, 'frozen', False):
    if sys.platform == 'win32':
        _data_root = Path(os.environ.get('LOCALAPPDATA') or (Path.home()/'AppData'/'Local'))
        WORK = _data_root/'Piano Score Studio'/'workspace'
    else:
        WORK = Path.home()/'Library'/'Application Support'/'Piano Score Studio'/'workspace'
else:
    WORK = ROOT/'workspace'
WORK.mkdir(parents=True, exist_ok=True)
ALLOWED = {'.jpg','.jpeg','.png','.tif','.tiff','.webp'}
app=Flask(__name__,template_folder='templates',static_folder='static')
app.config['MAX_CONTENT_LENGTH']=240*1024*1024
lock=threading.Lock(); jobs={}

def order(name):
    name = name.name if isinstance(name, Path) else str(name)
    return [int(s) if s.isdigit() else s.lower() for s in re.split(r'(\d+)',name)]
def source_dir(p):
    meta=p/'source_folder.txt'
    return Path(meta.read_text('utf8')) if meta.exists() else None

def external_save(p):
    folder=source_dir(p)
    if folder:
        cfg=folder/'.piano_score_studio.json'
        tmp=folder/'.piano_score_studio.tmp'
        tmp.write_text((p/'selections.json').read_text('utf8'),'utf8')
        tmp.replace(cfg)

def pdf_to_project(pdf_path):
    """Render a PDF to a persistent sibling folder; preserve saved crop selections."""
    pdf_path=pdf_path.expanduser().resolve()
    if not pdf_path.is_file() or pdf_path.suffix.lower()!='.pdf':
        raise ValueError('請選擇有效的 PDF 檔案')
    folder=pdf_path.parent/(pdf_path.stem+'_piano_score_project')
    folder.mkdir(exist_ok=True)
    manifest=folder/'.pdf_source.json'
    stamp={'source':str(pdf_path),'size':pdf_path.stat().st_size,'mtime_ns':pdf_path.stat().st_mtime_ns}
    try:old=json.loads(manifest.read_text('utf8'))
    except Exception:old={}
    existing=sorted(folder.glob('pdf_page_*.png'),key=lambda x:order(x.name))
    if old==stamp and existing:
        result=add_project_folder(folder)
        return dict(result,pdf_pages=len(existing),pdf_reused=True)
    with fitz.open(str(pdf_path)) as doc:
        if doc.needs_pass:raise ValueError('這份 PDF 需要密碼，請先解除保護再匯入')
        if not 1<=len(doc)<=150:raise ValueError('PDF 頁數需介於 1 到 150 頁')
        # Render at 210 DPI; cap pixel area to protect memory on unusually large pages.
        temp=folder/('.render_'+uuid.uuid4().hex);temp.mkdir()
        try:
            for i,page in enumerate(doc,1):
                scale=210/72
                max_area=36_000_000
                width,height=page.rect.width*scale,page.rect.height*scale
                if width*height>max_area:
                    scale*= (max_area/(width*height))**.5
                pix=page.get_pixmap(matrix=fitz.Matrix(scale,scale),colorspace=fitz.csRGB,alpha=False)
                pix.save(str(temp/f'pdf_page_{i:03d}.png'))
            for old_png in folder.glob('pdf_page_*.png'):old_png.unlink()
            for new_png in temp.iterdir():new_png.replace(folder/new_png.name)
            manifest.write_text(json.dumps(stamp,ensure_ascii=False,indent=2),'utf8')
        finally:shutil.rmtree(temp,ignore_errors=True)
    result=add_project_folder(folder)
    return dict(result,pdf_pages=i,pdf_reused=False)

def native_pick_path(kind):
    """Pick a path locally; no arbitrary paths are accepted from HTTP clients."""
    if sys.platform == 'darwin':
        statements = {
            'pdf': 'POSIX path of (choose file with prompt "選擇完整掃描樂譜 PDF" of type {"pdf"})',
            'folder': 'POSIX path of (choose folder with prompt "選取掃描樂譜專案資料夾")',
            'parent': 'POSIX path of (choose folder with prompt "請選擇新專案的儲存位置")',
        }
        p = subprocess.run(['osascript', '-e', statements[kind]], capture_output=True, text=True, timeout=120)
    elif sys.platform == 'win32':
        # Windows PowerShell 5.1 is available on standard Windows 10/11 installations.
        body = (
            '$d = New-Object System.Windows.Forms.OpenFileDialog; '
            "$d.Filter = 'PDF files (*.pdf)|*.pdf'; "
            '$d.CheckFileExists = $true; '
        ) if kind == 'pdf' else (
            '$d = New-Object System.Windows.Forms.FolderBrowserDialog; '
            "$d.Description = '選擇樂譜專案資料夾' ; "
        )
        path_prop = 'FileName' if kind == 'pdf' else 'SelectedPath'
        ps = (
            '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; '
            'Add-Type -AssemblyName System.Windows.Forms; '
            + body +
            f"if ($d.ShowDialog() -eq 'OK') {{ Write-Output $d.{path_prop} }}"
        )
        flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
        p = subprocess.run(['powershell.exe', '-NoProfile', '-STA', '-Command', ps],
                           capture_output=True, text=True, encoding='utf-8',
                           errors='replace', timeout=120, creationflags=flags)
    else:
        raise RuntimeError('原生選檔目前支援 Windows 與 macOS')
    if p.returncode:
        raise RuntimeError(p.stderr.strip() or '檔案選擇視窗無法開啟')
    result = p.stdout.strip()
    if not result:
        raise ValueError('已取消選擇')
    return Path(result).expanduser().resolve()


@app.post('/api/open-pdf')
def open_pdf():
    try:
        return jsonify(pdf_to_project(native_pick_path('pdf')))
    except Exception as e:return jsonify(error=str(e)),400

@app.post('/api/upload-pdf')
def upload_pdf():
    incoming=request.files.get('file')
    if not incoming or Path(incoming.filename or '').suffix.lower()!='.pdf':return jsonify(error='請選擇 PDF 檔案'),400
    safe=Path(incoming.filename).stem
    # Browser uploads persist in workspace so they remain available from Recent Projects.
    dest_dir=WORK/('pdf_upload_'+uuid.uuid4().hex);dest_dir.mkdir()
    filename=dest_dir/(re.sub(r'[^\w\- ]','_',safe)[:70]+'.pdf')
    try:
        incoming.save(filename)
        return jsonify(pdf_to_project(filename))
    except Exception as e:
        shutil.rmtree(dest_dir,ignore_errors=True)
        return jsonify(error=str(e)),400

def add_project_folder(folder):
    folder=folder.expanduser().resolve()
    if not folder.is_dir():raise ValueError('資料夾不存在')
    sources=sorted((f for f in folder.iterdir() if f.is_file() and f.suffix.lower() in ALLOWED),key=lambda x:order(x.name))
    if not sources:raise ValueError('這個資料夾裡沒有 JPG、PNG 或其他支援的圖片')
    if len(sources)>150:raise ValueError('單一專案上限為 150 張圖片')
    pid=hashlib.sha256(str(folder).encode()).hexdigest()[:32]
    p=WORK/pid;p.mkdir(exist_ok=True);(p/'images').mkdir(exist_ok=True)
    (p/'source_folder.txt').write_text(str(folder),'utf8')
    existing={}
    cfg=folder/'.piano_score_studio.json'
    if cfg.exists():
        try:
            old=json.loads(cfg.read_text('utf8'))
            existing={f['name']:old.get('selections',{}).get(f['file'],[]) for f in old.get('files',[])}
        except Exception:pass
    names=[];selections={}
    for i,src in enumerate(sources):
        with Image.open(src) as im:
            im=ImageOps.exif_transpose(im).convert('RGB')
            if im.width*im.height>45_000_000:raise ValueError('圖片過大：'+src.name)
            name=f'{i:03d}.jpg';target=p/'images'/name
            if not target.exists() or src.stat().st_mtime>target.stat().st_mtime:im.save(target,quality=94)
            names.append({'name':src.name,'file':name,'width':im.width,'height':im.height})
            selections[name]=existing.get(src.name,[])
    state_obj={'files':names,'selections':selections}
    write_state(p,state_obj)
    return dict(project=pid,**state_obj,folder=str(folder),resumed=cfg.exists(),managed=managed_project(p))

@app.post('/api/open-folder')
def open_folder():
    try:
        return jsonify(add_project_folder(native_pick_path('folder')))
    except Exception as e:return jsonify(error=str(e)),400

def sys_platform():
    import sys
    return sys.platform

@app.get('/api/projects')
def projects():
    items=[]
    for folder in WORK.iterdir():
        if folder.is_dir() and (folder/'selections.json').exists():
            state_obj=state(folder)
            items.append({'project':folder.name,'name':source_dir(folder).name if source_dir(folder) else (state_obj['files'][0]['name'] if state_obj['files'] else '未命名'),'count':len(state_obj['files']),'source':str(source_dir(folder) or '')})
    return jsonify(projects=items)

@app.post('/api/<pid>/refresh-folder')
def refresh_folder(pid):
    p=project(pid);folder=source_dir(p)
    if not folder:return jsonify(error='此專案為網頁上傳，沒有本機來源資料夾'),400
    external_save(p)
    try:return jsonify(add_project_folder(folder))
    except Exception as e:return jsonify(error=str(e)),400

@app.get('/api/<pid>/detect/<name>')
def detect(pid,name):
    p=project(pid)
    if name not in {x['file'] for x in state(p)['files']}:abort(404)
    return jsonify(detect_staff_bands(p/'images'/name))

def detect_staff_bands(path):
    # Conservative staff detector: horizontal ink profiles + 5 equally spaced lines.
    with Image.open(path) as im:
        gray=np.array(im.convert('L'))
    h,w=gray.shape
    region=gray[:,round(w*.19):round(w*.86)]
    density=(region<170).mean(axis=1)
    threshold=max(.31,float(np.quantile(density,.91))*.75)
    ys=np.flatnonzero(density>threshold)
    runs=[]
    for y in ys:
        if not runs or y>runs[-1][-1]+2:runs.append([int(y)])
        else:runs[-1].append(int(y))
    centers=[int(round(sum(run)/len(run))) for run in runs if len(run)<=max(4,h*.005)]
    staves=[];i=0
    while i+4<len(centers):
        seq=centers[i:i+5];d=np.diff(seq)
        if 6<=float(np.median(d))<=25 and max(d)-min(d)<=3:
            staves.append((seq[0],seq[-1],float(np.median(d))))
            i+=5
        else:i+=1
    if len(staves)<2:return {'candidates':[],'staves':len(staves),'warning':'未能可靠找到完整五線譜，請手動框選'}
    # Infer a system's start by unusually wide gap between staves; four-staff layout
    # is a default hypothesis and must always be confirmed by user.
    top=[x[0] for x in staves]
    starts=[];count=len(staves)
    if count%4==0:
        starts=[(j,j+4) for j in range(0,count,4)]
    elif count>=2 and (count-2)%4==0:
        starts=[(0,2)]+[(j,j+4) for j in range(2,count,4)]
    else:
        # Fallback: select pairs, explicitly lower confidence.
        starts=[(j,min(j+2,count)) for j in range(0,count-1,2)]
    candidates=[]
    for a,b in starts:
        if b-a<2:continue
        pair=staves[b-2:b]
        pad=max(17,round(max(x[2] for x in pair)*2.4))
        low=max(0,(pair[0][0]-pad)/h)
        high=min(1,(pair[-1][1]+pad)/h)
        candidates.append([round(low,5),round(high,5)])
    return {'candidates':candidates,'staves':count,'warning':('偵測到非標準譜表數，候選框可信度較低；請逐一檢查。' if count%4 and (count-2)%4 else '自動框為候選結果，請逐頁確認；若有跨譜表連線或加線，請調整邊界。')}

def project(pid):
    if not re.fullmatch(r'[a-f0-9]{32}',pid):abort(400)
    p=WORK/pid
    if not p.is_dir():abort(404)
    return p

def state(p):
    f=p/'selections.json'
    return json.loads(f.read_text('utf8')) if f.exists() else {'files':[],'selections':{}}

def write_state(p,s):
    f=p/'selections.json'; tmp=p/'selections.tmp';tmp.write_text(json.dumps(s,ensure_ascii=False,indent=2),'utf8');tmp.replace(f)
    external_save(p)

@app.get('/')
def home():return render_template('index.html',editor_enabled=os.environ.get('PIANO_SCORE_EDITOR_ENABLED','1')!='0')

@app.post('/api/upload')
def upload():
    incoming=request.files.getlist('files')
    if not incoming or len(incoming)>150:return jsonify(error='請選擇 1–150 張圖片'),400
    pid=uuid.uuid4().hex;p=WORK/pid;p.mkdir();(p/'images').mkdir()
    names=[]
    try:
        for i,f in enumerate(incoming):
            name=Path(f.filename or '').name
            if Path(name).suffix.lower() not in ALLOWED:raise ValueError(f'不支援的檔案：{name}')
            safe=f'{i:03d}_{re.sub(r"[^a-zA-Z0-9_.-]","_",name)[:70]}'
            raw=f.read()
            with Image.open(io.BytesIO(raw)) as im:
                im.verify()
            with Image.open(io.BytesIO(raw)) as im:
                im=ImageOps.exif_transpose(im).convert('RGB')
                if im.width*im.height>45_000_000:raise ValueError('圖片過大')
                im.save(p/'images'/f'{i:03d}.jpg',quality=93)
                names.append({'name':name,'file':f'{i:03d}.jpg','width':im.width,'height':im.height})
        names.sort(key=lambda x:order(x['name']))
        s={'files':names,'selections':{x['file']:[] for x in names}};write_state(p,s)
        return jsonify(project=pid,**s)
    except Exception as e:
        shutil.rmtree(p,ignore_errors=True)
        return jsonify(error=str(e)),400

@app.get('/api/<pid>/state')
def getstate(pid):
    p=project(pid)
    return jsonify(**state(p),managed=managed_project(p),folder=str(source_dir(p) or ''))

@app.get('/api/<pid>/image/<name>')
def getimage(pid,name):
    p=project(pid)
    if name not in {x['file'] for x in state(p)['files']}:abort(404)
    return send_file(p/'images'/name,mimetype='image/jpeg')

@app.post('/api/<pid>/selections')
def selections(pid):
    p=project(pid);s=state(p); incoming=request.get_json(force=True).get('selections',{})
    valid={f['file'] for f in s['files']};clean={}
    for key in valid:
        bands=incoming.get(key,[])
        if not isinstance(bands,list) or len(bands)>40:return jsonify(error='框選數量無效'),400
        checked=[]
        for pair in bands:
            if not isinstance(pair,list) or len(pair)!=2:return jsonify(error='裁切範圍格式錯誤'),400
            a,b=map(float,pair)
            if not (0<=a<b<=1) or b-a<.008:return jsonify(error='裁切範圍超出圖片'),400
            checked.append([a,b])
        clean[key]=sorted(checked)
    s['selections']=clean;write_state(p,s)
    return jsonify(ok=True)

def make_export(p):
    s=state(p);out=p/'output';out.mkdir(exist_ok=True)
    bands=[];missing=[]
    for i,f in enumerate(s['files'],1):
        selected=s['selections'].get(f['file'],[])
        if not selected:missing.append(f['name']);continue
        with Image.open(p/'images'/f['file']) as im:
            im=im.convert('RGB');w,h=im.size
            for j,(a,b) in enumerate(selected,1):
                crop=im.crop((round(w*.035),round(a*h),round(w*.975),round(b*h)))
                bands.append(crop)
    if not bands:raise ValueError('請至少框選一組鋼琴大譜表')
    # Render into 1654×2339 portrait pages, preserving musical staves with no splitting.
    W,H,M,G=1654,2339,85,50;pages=[];page=Image.new('RGB',(W,H),'white');y=M
    for im in bands:
        factor=min(1.,(W-2*M)/im.width,(H-2*M)/im.height)
        nw=max(1,round(im.width*factor));nh=max(1,round(im.height*factor))
        if y+nh>H-M:
            pages.append(page);page=Image.new('RGB',(W,H),'white');y=M
        resized=im.resize((nw,nh),Image.Resampling.LANCZOS) if factor!=1 else im
        page.paste(resized,((W-nw)//2,y));y+=nh+G
    pages.append(page)
    # Isolate export to avoid stale pages after a shorter re-export.
    tmp=out/('_new_'+uuid.uuid4().hex);tmp.mkdir()
    for i,im in enumerate(pages,1):im.save(tmp/f'score_{i:03d}.png',optimize=True)
    pages[0].save(tmp/'piano_only_combined.pdf','PDF',save_all=True,append_images=pages[1:],resolution=150.)
    for old in out.glob('score_*.png'):old.unlink()
    for new in tmp.iterdir():new.replace(out/new.name)
    tmp.rmdir()
    folder=source_dir(p)
    if folder:
        published=folder/'piano_score_output';published.mkdir(exist_ok=True)
        shutil.copy2(out/'piano_only_combined.pdf',published/'piano_only_combined.pdf')
    return {'pages':len(pages),'systems':len(bands),'skipped':missing}

@app.post('/api/<pid>/export')
def export(pid):
    p=project(pid)
    with lock:
        if jobs.get(pid,{}).get('running'):return jsonify(error='辨識進行中，請稍後再匯出'),409
    try:return jsonify(ok=True,**make_export(p))
    except Exception as e:return jsonify(error=str(e)),400

@app.get('/api/<pid>/download/<kind>')
def download(pid,kind):
    out=project(pid)/'output';names={'pdf':'piano_only_combined.pdf','xml':'piano_only_merged.musicxml','log':'homr_last_run.log'}
    if kind not in names:abort(404)
    f=out/names[kind]
    if not f.is_file():abort(404)
    return send_file(f,as_attachment=True,download_name=f.name)

def get_uvx():
    """Find embedded uvx first in packaged apps, then system uvx for developers.

    Neither Windows nor macOS end users should need uv/Homebrew preinstalled.
    uvx itself prepares an isolated Python/HOMR runtime on the first OCR run.
    """
    if getattr(sys, 'frozen', False):
        root = Path(getattr(sys, '_MEIPASS', Path(sys.executable).resolve().parent))
        binary = 'uvx.exe' if sys.platform == 'win32' else 'uvx'
        # PyInstaller's macOS .app onedir mode can place binaries in
        # Contents/Frameworks, alongside the extracted _MEIPASS resources.
        bundled_paths = [root / binary]
        if sys.platform == 'darwin':
            bundled_paths += [root / 'Frameworks' / binary,
                              root.parent / 'Frameworks' / binary]
        for candidate in bundled_paths:
            if candidate.is_file() and os.access(candidate, os.X_OK):
                return str(candidate)
    candidates = [Path.home()/'.local/bin/uvx', Path('/opt/homebrew/bin/uvx'),
                  Path('/usr/local/bin/uvx')]
    if sys.platform == 'win32':
        candidates += [Path.home()/'.local/bin/uvx.exe',
                       Path(os.environ.get('LOCALAPPDATA',''))/'Programs'/'uv'/'uvx.exe',
                       Path(os.environ.get('USERPROFILE',''))/'.cargo'/'bin'/'uvx.exe']
    return shutil.which('uvx') or next((str(f) for f in candidates if f.is_file()), None)

def worker(pid):
    p=project(pid);out=p/'output';rec=jobs[pid];run=out/'homr_batch_input';run.mkdir(exist_ok=True)
    log=out/'homr_last_run.log';uvx=get_uvx();images=sorted(out.glob('score_*.png'),key=order)
    def note(msg):
        with lock:rec['lines'].append(msg);rec['lines']=rec['lines'][-400:]
        with log.open('a',encoding='utf8') as f:f.write(msg+'\n')
    try:
        log.write_text('',encoding='utf8')
        if not uvx:raise RuntimeError('找不到內建的 uvx 執行元件，請重新下載完整的官方 App。開發版請安裝 uv。')
        for old in run.iterdir():
            if old.is_file():old.unlink()
        xml=[]
        for i,source in enumerate(images,1):
            with lock:
                rec['current']=source.name
                rec['stage']='recognizing'
            shutil.copy2(source,run/source.name)
            note(f'[{i}/{len(images)}] 辨識 {source.name}')
            cmd=[uvx,'--python','3.12','--from','homr[cpu]','homr',source.name]
            proc=subprocess.Popen(cmd,cwd=run,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,bufsize=1,errors='replace',creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
            for line in proc.stdout:note(line.rstrip())
            rc=proc.wait()
            if rc:raise RuntimeError(f'{source.name} 辨識失敗（結束代碼 {rc}）')
            candidate=run/(source.stem+'.musicxml')
            if not candidate.exists():
                found=sorted(run.glob(source.stem+'*.musicxml'),key=lambda x:x.stat().st_mtime,reverse=True)
                if len(found)!=1:raise RuntimeError(f'{source.name} 未找到唯一對應 MusicXML，請檢查紀錄')
                candidate=found[0]
            xml.append(candidate)
            with lock:rec['done']=i
        with lock:
            rec['stage']='merging'
            rec['current']='正在合併 MusicXML'
        result=merge_musicxml(xml,out/'piano_only_merged.musicxml')
        folder=source_dir(p)
        if folder:
            published=folder/'piano_score_output';published.mkdir(exist_ok=True)
            shutil.copy2(out/'piano_only_merged.musicxml',published/'piano_only_merged.musicxml')
        note('合併完成：'+str(result))
        with lock:
            rec['success']=True
            rec['stage']='completed'
            rec['current']='已完成'
    except Exception as e:
        with lock:
            rec['stage']='failed'
            rec['current']='辨識失敗'
        note('ERROR: '+str(e));with_trace=traceback.format_exc();note(with_trace)
    finally:
        with lock:rec['running']=False

@app.post('/api/<pid>/homr')
def homr(pid):
    p=project(pid);files=sorted((p/'output').glob('score_*.png'))
    if not files:return jsonify(error='請先合併輸出 PNG'),400
    with lock:
        if jobs.get(pid,{}).get('running'):return jsonify(error='HOMR 已在執行中'),409
        jobs[pid]={'running':True,'done':0,'total':len(files),'success':False,'stage':'starting','current':'準備辨識環境','started_at':time.time(),'lines':['開始 HOMR 逐頁辨識…']}
    threading.Thread(target=worker,args=(pid,),daemon=True).start()
    return jsonify(ok=True)

@app.get('/api/<pid>/homr')
def homr_status(pid):
    project(pid)
    with lock:
        rec=jobs.get(pid,{'running':False,'done':0,'total':0,'success':False,'stage':'idle','current':'','started_at':0,'lines':[]}).copy()
    elapsed=max(0,time.time()-rec.get('started_at',0)) if rec.get('started_at') else 0
    rec['elapsed_seconds']=round(elapsed)
    completed=rec['done']
    rec['eta_seconds']=round(elapsed/completed*(rec['total']-completed)) if rec['running'] and completed and rec['stage']!='merging' else None
    rec['percent']=round(100*completed/rec['total']) if rec['total'] else 0
    return jsonify(**rec)


# Optional editor plugin: no editor imports are required by recognition.
if os.environ.get('PIANO_SCORE_EDITOR_ENABLED', '1') != '0':
    from editor_plugin import register_editor
    editor_api = register_editor(app, project, source_dir, order)

# V5.4: explicitly managed projects. Existing V5.2 import routes remain unchanged.
def managed_project(p):
    origin=source_dir(p)
    return bool(origin and (origin/'.piano_score_managed').is_file())

@app.post('/api/create-project')
def create_managed_project():
    try:
        name=str((request.get_json(silent=True) or {}).get('name') or '').strip()
        if not name or len(name)>70 or name in ('.','..') or any(ch in name for ch in '/\\:\0') or name.startswith('.'):
            raise ValueError('請輸入有效的專案名稱（1–70 字，不可含路徑符號或以句點開頭）')
        parent=native_pick_path('parent')
        if not parent.is_dir():
            raise ValueError('儲存位置不存在')
        folder=parent/name
        if folder.exists():
            raise ValueError('同名資料夾已存在，請使用其他名稱')
        folder.mkdir()
        (folder/'.piano_score_managed').write_text('v5.4\n','utf8')
        pid=hashlib.sha256(str(folder).encode()).hexdigest()[:32]
        p=WORK/pid
        p.mkdir(exist_ok=True)
        (p/'images').mkdir(exist_ok=True)
        (p/'source_folder.txt').write_text(str(folder),'utf8')
        st={'files':[],'selections':{}}
        write_state(p,st)
        return jsonify(project=pid,**st,folder=str(folder),name=name,managed=True)
    except Exception as e:
        return jsonify(error=str(e)),400

@app.post('/api/<pid>/add-files')
def add_files_to_managed_project(pid):
    p=project(pid)
    if not managed_project(p):
        return jsonify(error='只有新版專案可以追加檔案'),400
    with lock:
        if jobs.get(pid,{}).get('running'):
            return jsonify(error='辨識進行中，請稍後再匯入'),409
    incoming=request.files.getlist('files')
    if not incoming:
        return jsonify(error='請選擇圖片或 PDF'),400
    folder=source_dir(p)
    created=[]
    try:
        count=len(state(p)['files'])
        for incoming_file in incoming:
            ext=Path(incoming_file.filename or '').suffix.lower()
            if ext not in ALLOWED|{'.pdf'}:
                raise ValueError('不支援的檔案格式')
            safe=re.sub(r'[^\w-]','_',Path(incoming_file.filename or 'score').stem)[:45] or 'score'
            prefix=f'{safe}_{uuid.uuid4().hex[:10]}'
            saved=folder/(prefix+ext)
            incoming_file.save(saved)
            created.append(saved)
            if ext=='.pdf':
                with fitz.open(str(saved)) as doc:
                    if doc.needs_pass:
                        raise ValueError('密碼保護的 PDF 不支援')
                    if not len(doc) or count+len(doc)>150:
                        raise ValueError('匯入後超過 150 頁／張上限')
                    for index,page in enumerate(doc,1):
                        scale=210/72
                        area=page.rect.width*page.rect.height*scale*scale
                        if area>36_000_000:
                            scale*=(36_000_000/area)**.5
                        target=folder/f'{prefix}_page_{index:03d}.png'
                        page.get_pixmap(matrix=fitz.Matrix(scale,scale),colorspace=fitz.csRGB,alpha=False).save(str(target))
                        created.append(target)
                    count+=len(doc)
                originals=folder/'original_pdfs'
                originals.mkdir(exist_ok=True)
                destination=originals/saved.name
                saved.replace(destination)
                created[created.index(saved)]=destination
            else:
                count+=1
                if count>150:
                    raise ValueError('匯入後超過 150 頁／張上限')
        return jsonify(add_project_folder(folder))
    except Exception as e:
        for path in created:
            if path.is_file():
                path.unlink()
        return jsonify(error=str(e)),400


@app.get('/api/<pid>/locations')
def project_locations(pid):
    p=project(pid)
    origin=source_dir(p)
    folder=origin if origin and origin.is_dir() else p
    output=folder/'piano_score_output' if origin and origin.is_dir() else p/'output'
    return jsonify(project_folder=str(folder),output_folder=str(output),
                   output_exists=output.is_dir(),managed=managed_project(p),
                   project_name=folder.name)

@app.post('/api/<pid>/reveal/<kind>')
def reveal_project_location(pid,kind):
    if kind not in ('project','output'):
        abort(404)
    p=project(pid)
    origin=source_dir(p)
    folder=origin if origin and origin.is_dir() else p
    output=folder/'piano_score_output' if origin and origin.is_dir() else p/'output'
    target=folder if kind=='project' else output
    if kind=='output':
        from editor_project_output import sync_existing
        sync_existing(p)
        target.mkdir(parents=True,exist_ok=True)
    try:
        if sys.platform == 'win32':
            os.startfile(str(target))
        else:
            proc=subprocess.run(['/usr/bin/open',str(target)],capture_output=True,text=True,timeout=15)
            if proc.returncode:
                raise RuntimeError(proc.stderr.strip() or 'Finder 開啟失敗')
        return jsonify(ok=True,path=str(target))
    except Exception as e:
        return jsonify(error=str(e)),400


if __name__=='__main__':
    import webbrowser
    from threading import Timer
    print('本機服務：http://127.0.0.1:8765')
    Timer(1.,lambda:webbrowser.open('http://127.0.0.1:8765')).start()
    app.run(host='127.0.0.1',port=8765,debug=False,threaded=True)
