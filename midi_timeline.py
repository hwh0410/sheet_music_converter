"""MIDI timing overlay; never mutates original MusicXML."""
import json
from pathlib import Path
from musicxml_timeline import analyze_musicxml
from editor_source_guard import guard
from edit_history import before_edit
from cross_measure_span import plan_span

def xml_for(project):
    p=Path(project)
    for file in (p/'output'/'piano_only_edited.musicxml',p/'output'/'piano_only_merged.musicxml'):
        if file.is_file(): return file
    folder=p/'source_folder.txt'
    if folder.is_file():
        published=Path(folder.read_text('utf8').strip())/'piano_score_output'/'piano_only_edited.musicxml'
        if published.is_file():return published
        file=Path(folder.read_text('utf8'))/'piano_score_output'/'piano_only_merged.musicxml'
        if file.is_file(): return file
    raise ValueError('MusicXML 不存在')

def base_xml(project):
    p=Path(project)
    local=p/'output'/'piano_only_merged.musicxml'
    if local.is_file():return local
    origin=p/'source_folder.txt'
    if origin.is_file():
        external=Path(origin.read_text('utf8'))/'piano_score_output'/'piano_only_merged.musicxml'
        if external.is_file():return external
    raise ValueError('找不到原始 MusicXML')

def overlay_file(project):
    return Path(project)/'output'/'midi_note_overrides.json'

def edits(project):
    path=overlay_file(project)
    if path.exists():
        guard(project, base_xml(project))
    try:
        data=json.loads(overlay_file(project).read_text('utf8'))
        return data if isinstance(data,dict) else {}
    except (OSError,ValueError):return {}

def report(project):
    result=analyze_musicxml(xml_for(project))
    changes=edits(project)
    for i,part in enumerate(result['parts']):
        for m in part['measures']:
            for e in m['events']:
                if e['rest'] or not e['pitch']:continue
                data=changes.get(f"{i}:{m['index']}:{e['note_index']}",{})
                e['midi_start']=data.get('start',e['start'])
                e['midi_duration']=data.get('duration',e['duration'])
                if data:
                    e['midi_segments']=plan_span(part['measures'],m['index'],e['midi_start'],e['midi_duration'])
    result['midi_overrides']=len(changes)
    return result

def update(project, part, measure, note, start, duration):
    if any(type(x) is not int for x in (part,measure,note)):
        raise ValueError('音符索引錯誤')
    if any(type(x) not in (int,float) for x in (start,duration)):
        raise ValueError('時間格式錯誤')
    start=float(start);duration=float(duration)
    if start<0 or duration<=0 or start>128 or duration>128:
        raise ValueError('音符時間超出合理範圍')
    raw=analyze_musicxml(xml_for(project))
    try:
        m=raw['parts'][part]['measures'][measure-1]
        e=next(x for x in m['events'] if x['note_index']==note)
    except (IndexError,StopIteration):
        raise ValueError('找不到音符')
    if e['rest'] or not e['pitch']:
        raise ValueError('休止符不可當成 MIDI 音符拖曳')
    plan_span(raw['parts'][part]['measures'],measure,start,duration)
    changed=edits(project)
    if overlay_file(project).exists():
        guard(project,base_xml(project))
    key=f'{part}:{measure}:{note}'
    if abs(start-e['start'])<1e-7 and abs(duration-e['duration'])<1e-7:
        changed.pop(key,None)
    else:
        changed[key]={'start':start,'duration':duration}
    file=overlay_file(project)
    if changed==edits(project):
        return report(project)
    file.parent.mkdir(parents=True,exist_ok=True)
    guard(project,base_xml(project),create=True)
    before_edit(Path(project)/'output')
    temp=file.with_suffix('.tmp')
    temp.write_text(json.dumps(changed,ensure_ascii=False),encoding='utf8')
    temp.replace(file)
    (file.parent/'piano_only_midi_export.musicxml').unlink(missing_ok=True)
    return report(project)
