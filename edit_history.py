"""Persist non-destructive note editing snapshots across restarts."""
from pathlib import Path
import json
import shutil

def paths(folder):
    folder=Path(folder)
    return folder/'piano_only_edited.musicxml',folder/'edit_history'

def read(folder):
    _,history=paths(folder)
    try: return json.loads((history/'state.json').read_text('utf8'))
    except (OSError,ValueError): return {'undo':[],'redo':[],'serial':0}

def store(folder,data):
    _,history=paths(folder)
    history.mkdir(parents=True,exist_ok=True)
    tmp=history/'state.tmp'
    tmp.write_text(json.dumps(data),encoding='utf8')
    tmp.replace(history/'state.json')

def _snapshot(folder,history,serial):
    edited,_=paths(folder)
    midi=Path(folder)/'midi_note_overrides.json'
    result={}
    history.mkdir(parents=True,exist_ok=True)
    for key,path,ext in [('xml',edited,'musicxml'),('midi',midi,'json')]:
        if path.exists():
            name=f'v{serial}_{key}.{ext}'
            shutil.copy2(path,history/name)
            result[key]=name
    return result

def before_edit(folder):
    edited,history=paths(folder)
    data=read(folder)
    data['serial']+=1
    snap=_snapshot(folder,history,data['serial'])
    data['undo'].append(snap)
    data['undo']=data['undo'][-40:]
    data['redo']=[]
    store(folder,data)

def change_history(folder,direction):
    if direction not in ('undo','redo'):raise ValueError('操作不支援')
    edited,history=paths(folder)
    midi=Path(folder)/'midi_note_overrides.json'
    data=read(folder)
    if not data[direction]:raise ValueError('目前沒有可復原或重做的內容')
    previous=data[direction][-1]
    if isinstance(previous,str) or previous is None:
        previous={'xml':previous} if previous else {}
        # Legacy snapshots changed only the edited XML.
        previous['midi']='__keep__'
    for key in ('xml','midi'):
        name=previous.get(key)
        if name and name!='__keep__' and not (history/name).is_file():
            raise ValueError('歷史檔遺失')
    data['serial']+=1
    present=_snapshot(folder,history,data['serial'])
    data['redo' if direction=='undo' else 'undo'].append(present)
    data[direction].pop()
    for key,path in [('xml',edited),('midi',midi)]:
        name=previous.get(key)
        if name=='__keep__':continue
        if name:shutil.copy2(history/name,path)
        else:path.unlink(missing_ok=True)
    store(folder,data)
    return {'undo':bool(data['undo']),'redo':bool(data['redo'])}
