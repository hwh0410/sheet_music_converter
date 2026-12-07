"""Isolated, lossless-by-default MIDI-first measure draft.

Drafts do not replace MusicXML until a separate commit/export pipeline validates them.
Quarter-note beats are stored as exact decimal strings.
"""
import json
import copy
from decimal import Decimal
from fractions import Fraction
from pathlib import Path
from xml.etree import ElementTree as ET
from musicxml_timeline import analyze_musicxml
from midi_timeline import xml_for
from editor_project_output import publish,output_directory

def draft_path(project):
    return Path(project)/'output'/'midi_first_drafts.json'

def load(project):
    file=draft_path(project)
    if not file.is_file():
        file=output_directory(project)/'midi_first_drafts.json'
    if not file.is_file():return {}
    obj=json.loads(file.read_text('utf8'))
    if not isinstance(obj,dict):raise ValueError('MIDI 編輯草稿格式錯誤')
    return obj

def _dec(value):
    return Fraction(str(value))

def _time(value):
    amount=_dec(value)
    denominator=amount.denominator
    while denominator%2==0:denominator//=2
    while denominator%5==0:denominator//=5
    if denominator==1:
        return format(Decimal(amount.numerator)/Decimal(amount.denominator),'f').rstrip('0').rstrip('.') if amount.denominator!=1 else str(amount.numerator)
    return f'{amount.numerator}/{amount.denominator}'

def _import_time(value):
    """Recover simple rational tuplets from float-rounded analysis, conservatively."""
    raw=_dec(value)
    simple=raw.limit_denominator(96)
    if abs(raw-simple)<=Fraction(1,10000000):
        return _time(simple)
    return _time(raw)

def _pitch(event):
    pitch=event['pitch']
    return (pitch['step'],int(pitch.get('alter',0)),int(pitch['octave']))

def get_measure(project,part,measure):
    source=analyze_musicxml(xml_for(project))
    if not isinstance(part,int) or not 0<=part<len(source['parts']):
        raise ValueError('聲部組索引錯誤')
    bars=source['parts'][part]['measures']
    if not isinstance(measure,int) or not 1<=measure<=len(bars):
        raise ValueError('小節索引錯誤')
    key=f'{part}:{measure}'
    saved=load(project).get(key)
    if saved is not None:return copy.deepcopy(saved)
    bar=bars[measure-1]
    notes=[]
    for e in bar['events']:
        if e['rest'] or not e['pitch']:continue
        notes.append({'id':str(e['note_index']), 'pitch':e['pitch'],
                      'start':_import_time(e['start']), 'duration':_import_time(e['duration']), 'staff':str(e['staff'])})
    auto=_auto_convert_slurs(project,part,measure,bar,notes)
    result={'part':part,'measure':measure,'original_meter':bar['time_signature'],
            'meter':bar['time_signature'], 'notes':notes,'draft':bool(auto),
            'normalized_slur_ids':auto}
    return _save(project,part,measure,result) if auto else result

def tie_forward(project,part,measure,note_id):
    draft=get_measure(project,part,measure)
    notes=draft['notes']
    selected=next((n for n in notes if n['id']==str(note_id)),None)
    if selected is None:raise ValueError('請先選取要向後合併的音符')
    end=_dec(selected['start'])+_dec(selected['duration'])
    same=[n for n in notes if n['id']!=selected['id'] and _pitch(n)==_pitch(selected)
          and _dec(n['start'])==end and str(n.get('staff','1'))==str(selected.get('staff','1'))]
    if not same:
        meter=draft.get('meter') or draft.get('original_meter')
        if not meter:raise ValueError('沒有明確拍號，無法判斷跨小節延音')
        numerator,denominator=map(int,meter.split('/'))
        bar=Fraction(numerator*4,denominator)
        if end!=bar:raise ValueError('後面沒有時間相接、音高相同的音符')
        next_draft=get_measure(project,part,measure+1)
        candidates=[n for n in next_draft['notes']
                    if _pitch(n)==_pitch(selected) and _dec(n['start'])==0
                    and str(n.get('staff','1'))==str(selected.get('staff','1'))]
        if len(candidates)!=1:raise ValueError('下一小節起點沒有唯一、可連接的同音')
        following=candidates[0]
        if selected.get('tie_next') or following.get('tie_prev'):
            raise ValueError('這組音符已建立跨小節 Tie')
        selected['tie_next']=True
        following['tie_prev']=True
        draft['draft']=True
        next_draft['draft']=True
        draft['last_action']='tie_to_next_measure'
        next_draft['last_action']='tie_from_previous_measure'
        contents=load(project)
        contents[f'{part}:{measure}']=draft
        contents[f'{part}:{measure+1}']=next_draft
        path=draft_path(project);path.parent.mkdir(parents=True,exist_ok=True)
        temp=path.with_suffix('.tmp')
        temp.write_text(json.dumps(contents,ensure_ascii=False,indent=2),encoding='utf8')
        temp.replace(path)
        publish(project,'midi_first_drafts.json')
        return draft
    if len(same)>1:raise ValueError('後方有多個同音候選，請先清理重複音符')
    next_note=same[0]
    selected['duration']=_time(_dec(selected['duration'])+_dec(next_note['duration']))
    notes.remove(next_note)
    draft['draft']=True
    draft['last_action']='tie_forward'
    # Write a separate draft; never mutate source/edited MusicXML in this step.
    return _save(project,part,measure,draft)

def _save(project,part,measure,draft):
    contents=load(project)
    contents[f'{part}:{measure}']=draft
    path=draft_path(project);path.parent.mkdir(parents=True,exist_ok=True)
    temp=path.with_suffix('.tmp')
    temp.write_text(json.dumps(contents,ensure_ascii=False,indent=2),encoding='utf8')
    temp.replace(path)
    publish(project,'midi_first_drafts.json')
    return draft

def set_meter(project,part,measure,numerator,denominator):
    """Change just this draft measure's meter; never edit neighboring measures."""
    if type(numerator)!=int or type(denominator)!=int or numerator<=0 or denominator<=0:
        raise ValueError('拍號分子與分母必須為正整數')
    if denominator & (denominator-1):
        raise ValueError('MusicXML 拍號分母須為 2 的次方')
    if numerator>256 or denominator>256:
        raise ValueError('拍號超出目前可安全表示的範圍')
    draft=get_measure(project,part,measure)
    bar=Fraction(numerator*4,denominator)
    if any(_dec(note['start'])<0 or _dec(note['duration'])<=0 for note in draft['notes']):
        raise ValueError('MIDI 草稿有不合法的音符時間')
    latest=max((_dec(n['start'])+_dec(n['duration']) for n in draft['notes']),default=Fraction(0))
    draft['meter']=f'{numerator}/{denominator}'
    draft['bar_beats']=_time(bar)
    draft['latest_note_end']=_time(latest)
    draft['overhang_beats']=_time(max(Fraction(0),latest-bar))
    draft['draft']=True
    draft['last_action']='set_meter'
    return _save(project,part,measure,draft)

def edit_event(project,part,measure,operation,note_id=None,pitch=None,start=None,duration=None,staff=None):
    """CRUD on only the MIDI draft; reject invalid events before persisting."""
    draft=get_measure(project,part,measure)
    notes=draft['notes']
    def valid(p,s,d):
        if not isinstance(p,dict) or p.get('step') not in 'ABCDEFG':
            raise ValueError('音名不正確')
        if type(p.get('octave'))!=int or not 0<=p['octave']<=9 or type(p.get('alter',0))!=int or not -2<=p.get('alter',0)<=2:
            raise ValueError('八度或升降記號不正確')
        if _dec(s)<0 or _dec(d)<=0:
            raise ValueError('開始時間與時值必須有效')
        if _dec(s)>Fraction(128) or _dec(d)>Fraction(128):
            raise ValueError('音符時間超過編輯上限')
    if staff is not None and (str(staff) not in ('1','2')):
        raise ValueError('目前僅支援鋼琴上下兩個譜表')
    if operation=='add':
        valid(pitch,start,duration)
        ids={n['id'] for n in notes}
        i=0
        while f'new{i}' in ids:i+=1
        notes.append({'id':f'new{i}','pitch':pitch,'start':_time(start),'duration':_time(duration),'staff':str(staff or '1')})
    elif operation in ('update','delete'):
        selected=next((n for n in notes if n['id']==str(note_id)),None)
        if selected is None:raise ValueError('找不到選取音符')
        if operation=='delete':notes.remove(selected)
        else:
            next_pitch=pitch if pitch is not None else selected['pitch']
            next_start=start if start is not None else selected['start']
            next_duration=duration if duration is not None else selected['duration']
            valid(next_pitch,next_start,next_duration)
            selected.update(pitch=next_pitch,start=_time(next_start),duration=_time(next_duration))
            if staff is not None:selected['staff']=str(staff)
    else:raise ValueError('不支援的 MIDI 編輯操作')
    draft['draft']=True
    draft['last_action']='note_'+operation
    return _save(project,part,measure,draft)

def _auto_convert_slurs(project,part,measure,bar,notes):
    """Convert only unambiguous, same-staff, same-voice, touching same-pitch slurs."""
    root=ET.parse(xml_for(project)).getroot()
    def child(e,name):return next((x for x in e if x.tag.rsplit('}',1)[-1]==name),None)
    def children(e,name):return [x for x in e if x.tag.rsplit('}',1)[-1]==name]
    all_notes=children(children(children(root,'part')[part],'measure')[measure-1],'note')
    pairs={}
    for idx,element in enumerate(all_notes):
        nt=child(element,'notations')
        for mark in (children(nt,'slur') if nt is not None else []):
            number=mark.get('number','1')
            kind=mark.get('type')
            if kind in ('start','stop'):pairs.setdefault(number,[]).append((kind,idx))
    removed=[]
    available={int(n['id']):n for n in notes}
    for _number,marks in pairs.items():
        if len(marks)!=2 or marks[0][0]!='start' or marks[1][0]!='stop':continue
        first,second=marks[0][1],marks[1][1]
        a,b=available.get(first),available.get(second)
        if a is None or b is None or a is b:continue
        original=bar['events']
        if first>=len(original) or second>=len(original):continue
        e1,e2=original[first],original[second]
        if e1['staff']!=e2['staff'] or e1['voice']!=e2['voice']:continue
        if e1['tie_start'] or e2['tie_stop']:continue
        if _pitch(a)!=_pitch(b) or _dec(a['start'])+_dec(a['duration'])!=_dec(b['start']):continue
        a['duration']=_time(_dec(a['duration'])+_dec(b['duration']))
        notes.remove(b);available.pop(second,None)
        removed.extend([first,second])
    return removed

def bulk_adjust(project,part,measure,note_ids,start_delta='0',duration_delta='0'):
    """Atomic relative change on selected events, using rational beat arithmetic."""
    if not isinstance(note_ids,list) or not note_ids or len(note_ids)>1000:
        raise ValueError('請先框選要批次編輯的音符')
    ids=[str(v) for v in note_ids]
    if len(ids)!=len(set(ids)):raise ValueError('選取音符不可重複')
    ds=_dec(start_delta);dd=_dec(duration_delta)
    draft=get_measure(project,part,measure)
    chosen=[n for n in draft['notes'] if n['id'] in ids]
    if len(chosen)!=len(ids):raise ValueError('選取音符已改變，請重新框選')
    changed=[]
    for n in chosen:
        start=_dec(n['start'])+ds
        duration=_dec(n['duration'])+dd
        if start<0 or duration<=0 or start>128 or duration>128:
            raise ValueError('批次修改後有音符時間超出允許範圍，已取消整批操作')
        changed.append((n,_time(start),_time(duration)))
    for n,start,duration in changed:
        n['start']=start;n['duration']=duration
    draft['draft']=True;draft['last_action']='bulk_adjust'
    return _save(project,part,measure,draft)
