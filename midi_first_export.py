"""Conservative MIDI-first, one-measure MusicXML reconstruction.

Does not replace source files. Emits a separate validated score.
"""
from collections import defaultdict
from fractions import Fraction
from pathlib import Path
from xml.etree import ElementTree as ET
from midi_first import get_measure
from midi_timeline import xml_for
from musicxml_timeline import analyze_musicxml
from notation_rhythm import rational,split,required_divisions,assign_voices
from midi_musicxml_export import tag,children,get,make,number,active_divisions,notate_note
from musicxml_structure import validate as validate_structure

def _append(parent,name,text=None):
    node=make(parent,name,text);parent.append(node);return node

def _note(measure,pitch,duration,spelling,div,voice,first,last,chord=False,staff='1'):
    n=make(measure,'note')
    p=_append(n,'pitch')
    _append(p,'step',pitch['step'])
    if int(pitch.get('alter',0)):_append(p,'alter',pitch['alter'])
    _append(p,'octave',pitch['octave'])
    _append(n,'duration',number(duration,div))
    _append(n,'type',spelling['type'])
    result=notate_note(n,measure,div,duration,spelling,voice,first,last)
    _append(result,'staff',staff)
    if chord:result.insert(0,make(result,'chord'))
    return result

def _rest(measure,length,div,voice,staff='1'):
    result=[]
    for duration,spelling in split(length):
        n=make(measure,'note')
        _append(n,'rest')
        _append(n,'duration',number(duration,div))
        _append(n,'voice',voice)
        _append(n,'type',spelling['type'])
        _append(n,'staff',staff)
        for _ in range(spelling['dots']):_append(n,'dot')
        if spelling['tuplet']:
            tm=_append(n,'time-modification')
            actual,normal=spelling['tuplet']
            _append(tm,'actual-notes',actual)
            _append(tm,'normal-notes',normal)
        result.append(n)
    return result

def build(project,part,measure,destination,source_override=None,allow_incomplete_tie=False,replace_legacy_notations=False):
    draft=get_measure(project,part,measure)
    if not draft.get('draft'):raise ValueError('此小節尚無 MIDI 草稿')
    meter=draft.get('meter') or draft['original_meter']
    if not meter or '/' not in meter:raise ValueError('無法判定小節拍號')
    numerator,denominator=map(int,meter.split('/'))
    bar=Fraction(numerator*4,denominator)
    source=Path(source_override or xml_for(project))
    root=ET.parse(source).getroot()
    parts=children(root,'part')
    measures=children(parts[part],'measure')
    m=measures[measure-1]
    # Existing expressive markings and ties cannot safely be reduced
    # to MIDI onset/duration until a separate normalization pass exists.
    for old_index,old in enumerate(children(m,'note')):
        nt=get(old,'notations')
        slurs=children(nt,'slur') if nt is not None else []
        if (children(old,'tie') or (nt is not None and any(tag(x)=='tied' for x in nt)) or (slurs and old_index not in draft.get('normalized_slur_ids',[]))) and not replace_legacy_notations:
            raise ValueError('原始小節包含 Tie／Slur。若已依原圖校正所有音符，請勾選「以 MIDI 草稿取代原記譜」再儲存。')
        if get(old,'lyric') is not None:
            raise ValueError('此小節含歌詞，尚不能安全丟棄')
    rows=[]
    for i,n in enumerate(draft['notes']):
        start=rational(n['start']);duration=rational(n['duration'])
        p=n['pitch']
        if start<0 or duration<=0 or start+duration>bar:
            raise ValueError('有音符超出設定的小節長度，請先調整時間或拍號')
        if p['step'] not in 'ABCDEFG' or not 0<=int(p['octave'])<=9:
            raise ValueError('MIDI 草稿包含無效音高')
        rows.append((i,start,duration,(p,split(duration),bool(n.get('tie_prev')),bool(n.get('tie_next')))))
    by_staff=defaultdict(list)
    for row in rows:
        staff=str(draft['notes'][row[0]].get('staff','1'))
        if staff not in ('1','2'):raise ValueError('未知鋼琴譜表，無法安全寫回')
        by_staff[staff].append(row)
    groups=defaultdict(list)
    voice_staff={}
    next_voice=0
    for staff,staff_rows in sorted(by_staff.items()):
        allocation,count=assign_voices(staff_rows)
        for row in staff_rows:
            idx=next_voice+allocation[row[0]]
            groups[idx].append(row)
            voice_staff[idx]=staff
        next_voice+=count
    voices=max(next_voice,1)
    if not rows:voice_staff[0]='1'
    original_div=active_divisions(measures,measure)
    div=required_divisions([bar,*[x for _,start,duration,(_,segments,_,_) in rows for x in [start,duration,*[z for z,_ in segments]]]],minimum=original_div)
    attrs=get(m,'attributes')
    if attrs is None:
        attrs=make(m,'attributes');m.insert(0,attrs)
    if get(attrs,'divisions') is None:attrs.insert(0,make(attrs,'divisions',div))
    else:get(attrs,'divisions').text=str(div)
    time=get(attrs,'time')
    if time is None:time=_append(attrs,'time')
    for element in list(time):time.remove(element)
    _append(time,'beats',numerator);_append(time,'beat-type',denominator)
    # Explicitly restore previous meter/divisions in the following measure.
    if measure<len(measures):
        following=measures[measure]
        next_attrs=get(following,'attributes')
        if next_attrs is None:next_attrs=make(following,'attributes');following.insert(0,next_attrs)
        prior=analyze_musicxml(source)['parts'][part]['measures'][measure]['time_signature']
        if prior is None:raise ValueError('下一小節拍號未知，無法安全恢復')
        t=get(next_attrs,'time')
        if t is None:t=_append(next_attrs,'time')
        for element in list(t):t.remove(element)
        beats,beat_type=prior.split('/')
        _append(t,'beats',beats);_append(t,'beat-type',beat_type)
        if div!=original_div and get(next_attrs,'divisions') is None:
            next_attrs.insert(0,make(next_attrs,'divisions',original_div))
    stream=[]
    for voice_idx in range(max(voices,1)):
        if voice_idx:backup=make(m,'backup');_append(backup,'duration',number(bar,div));stream.append(backup)
        current=Fraction()
        staff=voice_staff[voice_idx]
        group=sorted(groups[voice_idx],key=lambda r:(r[1],r[2],r[0]))
        clusters=defaultdict(list)
        for row in group:clusters[(row[1],row[2])].append(row)
        for (start,duration),members in sorted(clusters.items()):
            if start<current:raise ValueError('聲部有時間重疊，無法安全重建')
            if start>current:stream.extend(_rest(m,start-current,div,voice_idx+1,staff))
            segments=members[0][3][1]
            for j,(length,spelling) in enumerate(segments):
                for k,(_,_,_,(p,_,tie_prev,tie_next)) in enumerate(members):
                    stream.append(_note(m,p,length,spelling,div,voice_idx+1,
                                        j==0 and not tie_prev,j==len(segments)-1 and not tie_next,chord=k>0,staff=staff))
            current=start+duration
        if current<bar:stream.extend(_rest(m,bar-current,div,voice_idx+1,staff))
    old_notes=[c for c in m if tag(c) in ('note','backup','forward')]
    index=min((list(m).index(c) for c in old_notes),default=len(m))
    for c in old_notes:m.remove(c)
    for offset,c in enumerate(stream):m.insert(index+offset,c)
    destination=Path(destination);destination.parent.mkdir(parents=True,exist_ok=True)
    tmp=destination.with_suffix('.tmp')
    try:
        ET.ElementTree(root).write(tmp,encoding='utf-8',xml_declaration=True)
        check=analyze_musicxml(tmp)
        actual=check['parts'][part]['measures'][measure-1]['events']
        expected=sorted((str(r[1]),str(r[2]),r[3][0]['step'],int(r[3][0].get('alter',0)),int(r[3][0]['octave'])) for r in rows)
        # Reconstitute pitch event fragments, merging tied note slices.
        fragments=defaultdict(list)
        for e in actual:
            if e['rest']:continue
            key=(e['pitch']['step'],e['pitch']['alter'],e['pitch']['octave'],e['voice'])
            fragments[key].append(e)
        sounding=[]
        for (step_name,alter,octave,_voice),es in fragments.items():
            for e in sorted(es,key=lambda x:x['start']):
                if sounding and sounding[-1][2:]==(step_name,alter,octave) and e['tie_stop']:
                    last=sounding[-1];sounding[-1]=(last[0],last[1]+rational(e['duration']),*last[2:])
                else:sounding.append((rational(e['start']),rational(e['duration']),step_name,alter,octave))
        wanted=sorted((r[1],r[2],r[3][0]['step'],int(r[3][0].get('alter',0)),int(r[3][0]['octave'])) for r in rows)
        if sorted(sounding)!=wanted:raise ValueError('MusicXML 回讀音高或時間與 MIDI 草稿不一致')
        actual_staff=sorted((rational(e['start']),e['pitch']['step'],int(e['pitch'].get('alter',0)),int(e['pitch']['octave']),str(e['staff'])) for e in actual if not e['rest'])
        # For split/tied notes, every resulting segment must remain on its source staff.
        for e in actual:
            if e['rest']:continue
            if not any(e['pitch']['step']==n['pitch']['step'] and int(e['pitch'].get('alter',0))==int(n['pitch'].get('alter',0)) and int(e['pitch']['octave'])==int(n['pitch']['octave']) and str(e['staff'])==str(n.get('staff','1')) and rational(n['start'])<=rational(e['start'])<rational(n['start'])+rational(n['duration']) for n in draft['notes']):
                raise ValueError('MusicXML 回讀譜表與 MIDI 草稿不一致')
        if not allow_incomplete_tie and any(x['type'] in ('orphan_tie_stop','unclosed_tie','tie_mismatch') for x in validate_structure(tmp)['issues']):
            raise ValueError('MusicXML 延音標記檢查失敗')
        tmp.replace(destination)
    finally:tmp.unlink(missing_ok=True)
    return {'file':str(destination),'part':part,'measure':measure,'meter':meter}
