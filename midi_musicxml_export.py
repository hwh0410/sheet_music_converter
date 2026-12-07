"""Export independent MIDI note timing into valid, conservatively spelled MusicXML."""
import copy
from pathlib import Path
from fractions import Fraction
from xml.etree import ElementTree as ET
from midi_timeline import xml_for, edits
from musicxml_timeline import analyze_musicxml
from notation_rhythm import rational,split,required_divisions,assign_voices
from cross_measure_span import plan_span
from musicxml_regression import compare as compare_structure

def tag(e):return e.tag.rsplit('}',1)[-1]
def children(e,name):return [c for c in e if tag(c)==name]
def get(e,name):return next((c for c in e if tag(c)==name),None)
def make(parent,name,text=None):
    ns=parent.tag.rsplit('}',1)[0]+'}' if '}' in parent.tag else ''
    el=ET.Element(ns+name)
    if text is not None:el.text=str(text)
    return el
def number(value,divisions):
    n=rational(value)*divisions
    if n.denominator!=1:raise ValueError('拍數無法精確轉為 MusicXML divisions')
    return n.numerator
def step(parent,name,value):
    e=get(parent,name)
    if e is None:e=make(parent,name);parent.append(e)
    e.text=str(value)
    return e
def notate_note(source,measure,divisions,duration,spelling,voice,first,last,tuplet_start=False,tuplet_stop=False,preserve_original_ties=False):
    note=copy.deepcopy(source)
    for kind in ('chord','dot','time-modification') + (() if preserve_original_ties else ('tie',)):
        for element in children(note,kind):note.remove(element)
    notations=get(note,'notations')
    if notations is not None:
        if not preserve_original_ties:
            for el in children(notations,'tied'):notations.remove(el)
        if not list(notations):note.remove(notations)
    step(note,'duration',number(duration,divisions))
    v=step(note,'voice',voice)
    # MusicXML note order: duration, tie, voice, type, dot, accidental, time-modification, staff.
    note.remove(v)
    duration_node=get(note,'duration')
    note.insert(list(note).index(duration_node)+1,v)
    step(note,'type',spelling['type'])
    typ=get(note,'type')
    at=list(note).index(typ)+1
    for _ in range(spelling['dots']):
        note.insert(at,make(note,'dot'));at+=1
    tuplet=spelling['tuplet']
    if tuplet is not None:
        tm=make(note,'time-modification')
        tm.append(make(tm,'actual-notes',tuplet[0]))
        tm.append(make(tm,'normal-notes',tuplet[1]))
        note.insert(at,tm)
    if tuplet_start or tuplet_stop:
        nt=get(note,'notations')
        if nt is None:nt=make(note,'notations');note.append(nt)
        if tuplet_start:
            mark=make(nt,'tuplet');mark.set('type','start');mark.set('number','1')
            nt.append(mark)
        if tuplet_stop:
            mark=make(nt,'tuplet');mark.set('type','stop');mark.set('number','1')
            nt.append(mark)
    if not first or not last:
        # Tie is for continuation of one note, never a slur.
        ties=[]
        if not first:ties.append('stop')
        if not last:ties.append('start')
        duration_index=list(note).index(get(note,'duration'))
        for i,kind in enumerate(ties):
            tie=make(note,'tie');tie.set('type',kind)
            note.insert(duration_index+1+i,tie)
        nt=get(note,'notations')
        if nt is None:nt=make(note,'notations');note.append(nt)
        if not first:
            tied=make(nt,'tied');tied.set('type','stop');nt.append(tied)
        if not last:
            tied=make(nt,'tied');tied.set('type','start');nt.append(tied)
    # Keep the MusicXML note child sequence schema-compatible, regardless
    # of where the original OCR placed optional voice/staff/type fields.
    order={'grace':0,'cue':1,'pitch':2,'unpitched':2,'rest':2,
           'duration':3,'tie':4,'voice':5,'type':6,'dot':7,
           'accidental':8,'time-modification':9,'stem':10,
           'notehead':11,'staff':12,'beam':13,'notations':14,'lyric':15}
    note[:]=sorted(list(note),key=lambda item:order.get(tag(item),13))
    return note
def append_motion(output,measure,name,length,divisions):
    if length<=0:return
    el=make(measure,name)
    el.append(make(el,'duration',number(length,divisions)))
    output.append(el)
def active_divisions(measures,idx):
    result=1
    for measure in measures[:idx]:
        for attrs in children(measure,'attributes'):
            value=get(attrs,'divisions')
            if value is not None:result=int(value.text)
    return result

def export(project,destination):
    original_path=xml_for(project)
    root=ET.parse(original_path).getroot()
    original=analyze_musicxml(original_path)
    source_root=copy.deepcopy(root)
    modifications=edits(project)
    grouped={}
    for key,change in modifications.items():
        try:pi,mi,ni=map(int,key.split(':'))
        except (ValueError,TypeError):raise ValueError('MIDI 音符索引有誤')
        grouped.setdefault((pi,mi),{})[ni]=change
    # Expand crossing notes into per-measure segments before rebuilding.
    # The continuation measure is rebuilt together with its original notes.
    carry={}
    for (pi,mi),changes in list(grouped.items()):
        if pi<0 or pi>=len(original['parts']):raise ValueError('Part 索引超出範圍')
        measures_report=original['parts'][pi]['measures']
        for idx,change in list(changes.items()):
            if mi<1 or mi>len(measures_report):raise ValueError('小節索引超出範圍')
            event=next((e for e in measures_report[mi-1]['events'] if e['note_index']==idx),None)
            if event is None or event['rest']:raise ValueError('跨小節音符索引無效')
            start=rational(change.get('start',event['start']))
            duration=rational(change.get('duration',event['duration']))
            spans=plan_span(measures_report,mi,start,duration)
            if len(spans)>1:
                changes[idx]=dict(change,start=spans[0]['start'],duration=spans[0]['duration'],
                                  _tie_start=True)
                for seg in spans[1:]:
                    target=(pi,seg['measure_index'])
                    carry.setdefault(target,[]).append((pi,mi,idx,seg))
                    grouped.setdefault(target,{})
    parts=children(root,'part')
    validation=[]
    expected_by_measure={}
    for (pi,mi),changes in sorted(grouped.items()):
        if not 0<=pi<len(parts):raise ValueError('Part 索引超出範圍')
        measures=children(parts[pi],'measure')
        if not 1<=mi<=len(measures):raise ValueError('小節索引超出範圍')
        measure=measures[mi-1]
        record=original['parts'][pi]['measures'][mi-1]
        bar=rational(record['expected_beats']) if record['expected_beats'] is not None else None
        if bar is None:raise ValueError(f'第 {mi} 小節沒有可辨識的拍號')
        if children(measure,'note')!=[n for n in children(measure,'note') if get(n,'grace') is None]:
            raise ValueError(f'第 {mi} 小節含裝飾音，須人工確認')
        source_notes=children(measure,'note')
        events=record['events']
        if len(source_notes)!=len(events):raise ValueError('音符索引不一致')
        for idx in changes:
            if not 0<=idx<len(events):raise ValueError('修改的音符索引不存在')
            if events[idx]['rest'] or events[idx]['tie_start'] or events[idx]['tie_stop']:
                raise ValueError(f'第 {mi} 小節的休止符或既有延音鏈不得任意移動')
        # Reconstruct from the sounding notes, not from display-only rests.
        notes=[]
        for idx,(source,event) in enumerate(zip(source_notes,events)):
            if event['rest']:continue
            if not event['pitch']:raise ValueError('無音高音符需要人工確認')
            change=changes.get(idx,{})
            start=rational(change.get('start',event['start']))
            duration=rational(change.get('duration',event['duration']))
            if start<0 or duration<=0:
                raise ValueError(f'第 {mi} 小節音符起點或時值不正確')
            if start+duration>bar:
                raise ValueError(f'第 {mi} 小節仍有未拆分的超拍音符')
            # Split any representable compound duration using ties.
            # Existing tie endpoints are preserved only when their timing
            # and representation are untouched. If a tied note requires a
            # new split, fail rather than silently break its old chain.
            if event['tie_start'] or event['tie_stop']:
                if change or len(split(duration))!=1:
                    raise ValueError(f'第 {mi} 小節原有延音鏈不能安全重新分割')
            pieces=split(duration)
            notes.append((idx,start,duration,(source,event,pieces)))
        # Add note continuations while preserving existing notes in this measure.
        for origin_part,origin_measure,origin_idx,segment in carry.get((pi,mi),[]):
            source_measure=children(children(source_root,'part')[origin_part],'measure')[origin_measure-1]
            source_event=original['parts'][origin_part]['measures'][origin_measure-1]['events'][origin_idx]
            source_note=children(source_measure,'note')[origin_idx]
            if get(source_note,'notations') is not None:
                # Continuations must not duplicate original slur endpoints.
                source_note=copy.deepcopy(source_note)
                nt=get(source_note,'notations')
                for mark in children(nt,'slur'):
                    nt.remove(mark)
            length=rational(segment['duration'])
            start=rational(segment['start'])
            # Negative IDs distinguish carried notes from native XML note ordinals.
            note_id=-(len(notes)+1)
            while any(existing[0]==note_id for existing in notes):
                note_id-=1
            notes.append((note_id,start,length,(source_note,source_event,split(length))))
        if not notes:raise ValueError('編輯後沒有任何實際音符')
        expected_by_measure[(pi,mi)]=[(start,duration,event['pitch']) for _,start,duration,(_,event,_) in notes]
        allocations,num_voices=assign_voices(notes)
        groups=[[] for _ in range(num_voices)]
        for item in notes:groups[allocations[item[0]]].append(item)
        for group in groups:group.sort(key=lambda item:(item[1],item[0]))
        # Existing divisions may be insufficient for new triplets/short notes.
        values=[bar]
        for _,start,duration,(_,_,pieces) in notes:
            values.append(start)
            values.extend(length for length,_ in pieces)
        minimum=active_divisions(children(children(source_root,'part')[pi],'measure'),mi)
        div=required_divisions(values,minimum=minimum)
        # On changing divisions in the current measure, existing attributes
        # must be updated before writing any new note stream.
        attrs=get(measure,'attributes')
        if attrs is None:
            attrs=make(measure,'attributes')
            position=next((i for i,e in enumerate(measure) if tag(e) in ('note','backup','forward')),0)
            measure.insert(position,attrs)
        old_div=get(attrs,'divisions')
        if old_div is None:attrs.insert(0,make(attrs,'divisions',div))
        else:old_div.text=str(div)
        # Restore the former divisions in the next measure, or all its
        # unmodified duration integers would silently change meaning.
        if div!=minimum and mi<len(measures):
            following=measures[mi]
            next_attrs=get(following,'attributes')
            if next_attrs is None:
                next_attrs=make(following,'attributes')
                following.insert(0,next_attrs)
            if get(next_attrs,'divisions') is None:
                next_attrs.insert(0,make(next_attrs,'divisions',minimum))
        stream=[]
        for voice_idx,group in enumerate(groups,1):
            if voice_idx>1:append_motion(stream,measure,'backup',bar,div)
            current=Fraction(0)
            grouped_chords={}
            for item in group:
                grouped_chords.setdefault((item[1],item[2]),[]).append(item)
            for (start,duration),chord_members in sorted(grouped_chords.items()):
                append_motion(stream,measure,'forward',start-current,div)
                if start<current:raise ValueError('聲部內音符時間重疊')
                current=start
                # Emit one time slice at a time so that compound chord
                # durations retain correctly grouped chord tags.
                slices=chord_members[0][3][2]
                for k,(length,spelling) in enumerate(slices):
                    for member_index,(note_id,_,_,(source,event,pieces)) in enumerate(chord_members):
                        native=note_id>=0
                        cross_start=bool(changes.get(note_id,{}).get('_tie_start')) if native else False
                        cross_stop=not native
                        if cross_stop:
                            carried=next((seg for op,om,oi,seg in carry.get((pi,mi),[])
                                          if event is original['parts'][op]['measures'][om-1]['events'][oi]),None)
                            cross_start=bool(carried and carried['tie_start'])
                        tuplet=spelling['tuplet'] is not None
                        generated=notate_note(source,measure,div,length,spelling,voice_idx,
                            first=(k==0 and not cross_stop),last=(k==len(pieces)-1 and not cross_start),
                            tuplet_start=tuplet and (k==0 or slices[k-1][1]['tuplet']!=spelling['tuplet']),
                            tuplet_stop=tuplet and (k==len(slices)-1 or slices[k+1][1]['tuplet']!=spelling['tuplet']),
                            preserve_original_ties=native and not changes.get(note_id) and (event['tie_start'] or event['tie_stop']))
                        if member_index>0:
                            generated.insert(0,make(generated,'chord'))
                        stream.append(generated)
                current+=duration
            append_motion(stream,measure,'forward',bar-current,div)
        position=next((i for i,c in enumerate(measure) if tag(c) in ('note','backup','forward')),len(measure))
        for c in list(measure):
            if tag(c) in ('note','backup','forward'):measure.remove(c)
        for offset,c in enumerate(stream):measure.insert(position+offset,c)
        validation.append({'part':pi,'measure':mi,'voices':num_voices,'notes':len(notes),'divisions':div})
    output=Path(destination)
    output.parent.mkdir(parents=True,exist_ok=True)
    tmp=output.with_suffix('.tmp')
    try:
        ET.ElementTree(root).write(tmp,encoding='utf-8',xml_declaration=True)
        result=analyze_musicxml(tmp)
        for (pi,mi),expected_notes in expected_by_measure.items():
            actual=[e for e in result['parts'][pi]['measures'][mi-1]['events'] if not e['rest']]
            expected=[]
            for start,duration,pitch in expected_notes:
                cursor=start
                for length,_spelling in split(duration):
                    expected.append((cursor,length,pitch))
                    cursor+=length
            pitch_key=lambda p:(p['step'],p['alter'],p['octave'])
            present=sorted(((rational(e['start']),rational(e['duration']),pitch_key(e['pitch'])) for e in actual))
            wanted=sorted(((start,duration,pitch_key(pitch)) for start,duration,pitch in expected))
            if len(present)!=len(wanted) or any(a[2]!=b[2] or abs(float(a[0]-b[0]))>1e-5 or abs(float(a[1]-b[1]))>1e-5 for a,b in zip(present,wanted)):
                raise ValueError(f'第 {mi} 小節的匯出回讀時間不一致')
        regression=compare_structure(original_path,tmp,expected_by_measure)
        if not regression['valid']:
            raise ValueError('匯出結構驗證失敗：'+'；'.join(regression['errors']))
        tmp.replace(output)
    finally:
        tmp.unlink(missing_ok=True)
    return {'file':str(output),'measures':validation}
