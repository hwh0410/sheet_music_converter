"""Safe, non-destructive note operations on a MusicXML score."""
from pathlib import Path
import xml.etree.ElementTree as ET
import os, tempfile
from musicxml_edit import edit_note, local, children, child, sub, TYPES, ALLOWED

def _location(tree, part_index, measure_index, note_index):
    root=tree.getroot()
    if local(root)!='score-partwise': raise ValueError('僅支援 score-partwise MusicXML')
    parts=children(root,'part')
    if type(part_index)!=int or not 0<=part_index<len(parts): raise ValueError('Part 超出範圍')
    measures=children(parts[part_index],'measure')
    if type(measure_index)!=int or not 1<=measure_index<=len(measures): raise ValueError('小節超出範圍')
    measure=measures[measure_index-1]
    notes=[n for n in children(measure,'note') if child(n,'grace') is None]
    if type(note_index)!=int or not 0<=note_index<len(notes): raise ValueError('音符超出範圍')
    return measures,measure,notes,notes[note_index]

def _save(tree,dest):
    dest=Path(dest);dest.parent.mkdir(parents=True,exist_ok=True)
    fd,name=tempfile.mkstemp(dir=dest.parent,prefix='.note_',suffix='.tmp')
    try:
        with os.fdopen(fd,'wb') as stream: tree.write(stream,encoding='utf-8',xml_declaration=True)
        ET.parse(name)
        os.replace(name,dest)
    finally:
        if os.path.exists(name): os.unlink(name)

def _set_pitch(note,pitch):
    if not isinstance(pitch,dict) or pitch.get('step') not in ('C','D','E','F','G','A','B') or type(pitch.get('octave'))!=int or not 0<=pitch['octave']<=9 or type(pitch.get('alter',0))!=int or not -2<=pitch.get('alter',0)<=2:
        raise ValueError('音高資料無效')
    pitch_element=child(note,'pitch')
    if pitch_element is None: pitch_element=ET.Element(note.tag.replace('note','pitch'))
    else: note.remove(pitch_element)
    for key,value in [('step',pitch['step']),('alter',pitch.get('alter',0)),('octave',pitch['octave'])]:
        x=sub(pitch_element,key,key);x.text=str(value)
    # MusicXML notes typically put pitch after chord, before duration.
    index=1 if child(note,'chord') is not None else 0
    note.insert(index,pitch_element)

def _divisions(measures,index):
    d=1
    for measure in measures[:index]:
        for att in children(measure,'attributes'):
            v=child(att,'divisions')
            if v is not None: d=int(v.text)
    if d<=0: raise ValueError('divisions 不正確')
    return d

def _set_duration(note,beats,divisions):
    if type(beats) not in (int,float) or float(beats) not in ALLOWED:
        raise ValueError('目前支援 1/32、1/16、1/8、1/4、1/2、全音符')
    units=beats*divisions
    if abs(units-round(units))>1e-9 or round(units)<1: raise ValueError('MusicXML divisions 無法表示這個時值')
    duration=child(note,'duration')
    if duration is None: raise ValueError('無時值音符不支援此操作')
    duration.text=str(round(units))
    typ=child(note,'type')
    if typ is None: typ=sub(note,'type','type')
    typ.text=TYPES[float(beats)]
    for n in children(note,'dot')+children(note,'time-modification'): note.remove(n)

def apply_operation(src,dest,part_index,measure_index,note_index,operation,**options):
    tree=ET.parse(src)
    measures,measure,notes,note=_location(tree,part_index,measure_index,note_index)
    divisions=_divisions(measures,measure_index)
    if operation=='delete':
        if child(note,'rest') is not None: raise ValueError('已經是休止符')
        idx=notes.index(note)
        continuation=child(note,'chord') is not None
        next_is_chord=idx+1<len(notes) and child(notes[idx+1],'chord') is not None
        if any(child(n,'tie') is not None for n in ([note]+([notes[idx+1]] if next_is_chord else []))):
            raise ValueError('這個和弦含有 Tie；請先檢查延音鏈，避免破壞連接')
        if continuation:
            # Deleting a secondary chord tone does not change score timing.
            measure.remove(note)
        elif next_is_chord:
            # Promote the following tone to become the time-advancing anchor.
            following=notes[idx+1]
            marker=child(following,'chord')
            following.remove(marker)
            measure.remove(note)
        else:
            for name in ('pitch','accidental','notations','tie','stem','beam'):
                for node in children(note,name):note.remove(node)
            note.insert(0, ET.Element(note.tag.replace('note','rest')))
    elif operation=='remove_slur_start':
        notations=child(note,'notations')
        if notations is None:raise ValueError('選取音符沒有 Slur 標記')
        starts=[x for x in children(notations,'slur') if x.get('type')=='start']
        if not starts:raise ValueError('選取音符沒有 Slur 起點')
        if len(starts)>1:raise ValueError('存在多個 Slur 起點，請人工核對')
        number=starts[0].get('number','1')
        notations.remove(starts[0])
        if not list(notations):note.remove(notations)
        # Refuse to remove a start which still has a corresponding stop.
        for m in measures[measure_index-1:]:
            remaining=children(m,'note')
            if m is measure:
                remaining=remaining[remaining.index(note)+1:]
            for candidate in remaining:
                nt=child(candidate,'notations')
                if nt is not None and any(x.get('type')=='stop' and x.get('number','1')==number
                                          for x in children(nt,'slur')):
                    raise ValueError('此 Slur 起點後方存在終點，不應直接刪除；請檢查完整圓滑線')
    elif operation=='add':
        pitch=options.get('pitch')
        mode=options.get('mode','rest')
        if mode=='rest':
            if child(note,'rest') is None: raise ValueError('請先選取休止符以填入音符')
            for n in children(note,'rest'): note.remove(n)
            _set_pitch(note,pitch)
        elif mode=='chord':
            if child(note,'rest') is not None or child(note,'chord') is not None:
                raise ValueError('請選取和弦首音作為新增位置')
            # A chord tone shares start and duration with its anchor.
            clone=ET.Element(note.tag)
            sub(clone,'chord','chord')
            _set_pitch(clone,pitch)
            d=child(note,'duration')
            if d is None: raise ValueError('沒有可用時值')
            n=sub(clone,'duration','duration');n.text=d.text
            for tag in ('voice','type','staff'):
                old=child(note,tag)
                if old is not None: sub(clone,tag,tag).text=old.text
            position=list(measure).index(note)
            measure.insert(position+1,clone)
        else: raise ValueError('不支援的新增模式')
    elif operation=='move':
        # Move one note in time by swapping with an adjacent equal-duration
        # rest in its own voice and staff. Never reorder backup/forward.
        if any(local(n) in ('backup','forward') for n in measure):
            raise ValueError('多聲部時間游標的小節暫不支援水平移動')
        if child(note,'rest') is not None or child(note,'chord') is not None:
            raise ValueError('請選擇非和弦音符')
        idx=notes.index(note)
        if idx+1<len(notes) and child(notes[idx+1],'chord') is not None:
            raise ValueError('和弦請使用整組編輯功能')
        direction=options.get('direction')
        index=idx+(-1 if direction=='left' else 1 if direction=='right' else 9999)
        if not 0<=index<len(notes): raise ValueError('沒有可交換的相鄰休止符')
        neighbor=notes[index]
        if child(neighbor,'rest') is None:raise ValueError('只能與相鄰休止符交換位置')
        def group(e):
            return ((child(e,'voice').text if child(e,'voice') is not None else '1'),
                    (child(e,'staff').text if child(e,'staff') is not None else '1'))
        if group(neighbor)!=group(note):raise ValueError('休止符與音符必須在同一譜表聲部')
        if child(neighbor,'duration') is None or child(note,'duration') is None or child(neighbor,'duration').text!=child(note,'duration').text:
            raise ValueError('目前只支援與相同時值休止符交換位置')
        a,b=list(measure).index(note),list(measure).index(neighbor)
        measure.remove(note);measure.remove(neighbor)
        if a<b:
            measure.insert(a,neighbor);measure.insert(b,note)
        else:
            measure.insert(b,note);measure.insert(a,neighbor)
    elif operation=='resize_chord':
        # Resize the entire chord atomically, maintaining shared durations.
        if child(note,'rest') is not None: raise ValueError('休止符不是和弦')
        idx=notes.index(note)
        anchor=idx
        while anchor>0 and child(notes[anchor],'chord') is not None:
            anchor-=1
        group=[notes[anchor]]
        j=anchor+1
        while j<len(notes) and child(notes[j],'chord') is not None:
            group.append(notes[j]);j+=1
        if len(group)<2:raise ValueError('這個音符沒有和弦組')
        if options.get('edge','right')!='right':
            raise ValueError('和弦目前只支援調整右邊界')
        if any(child(n,'time-modification') is not None or children(n,'dot') for n in group):
            raise ValueError('附點或連音和弦目前不支援拖曳')
        if any(child(n,'duration') is None for n in group):
            raise ValueError('和弦存在缺少時值的音符')
        if len({child(n,'duration').text for n in group})!=1:
            raise ValueError('和弦音符的原始時值不一致')
        for n in group:
            _set_duration(n,options.get('duration'),divisions)
    elif operation=='resize':
        if child(note,'chord') is not None or (note_index+1<len(notes) and child(notes[note_index+1],'chord') is not None):
            raise ValueError('和弦需要一起調整時值，目前請改用音高編輯')
        if child(note,'time-modification') is not None or children(note,'dot'):
            raise ValueError('附點或連音的拖曳調整暫不支援')
        edge=options.get('edge','right')
        duration=options.get('duration')
        if edge=='right':
            _set_duration(note,duration,divisions)
        elif edge=='left':
            # Preserve note end by transferring duration from immediately
            # preceding rest in same voice/staff. Do not alter other voices.
            idx=notes.index(note)
            if idx==0: raise ValueError('左邊界前沒有可調整的休止符')
            previous=notes[idx-1]
            if child(previous,'rest') is None or child(previous,'chord') is not None:
                raise ValueError('左邊界只支援前方緊接同聲部休止符')
            if (child(previous,'voice').text if child(previous,'voice') is not None else '1')!=(child(note,'voice').text if child(note,'voice') is not None else '1') or (child(previous,'staff').text if child(previous,'staff') is not None else '1')!=(child(note,'staff').text if child(note,'staff') is not None else '1'):
                raise ValueError('左邊界前方不是同聲部休止符')
            if child(previous,'time-modification') is not None or children(previous,'dot'):
                raise ValueError('前方休止符有特殊時值')
            old=int(child(note,'duration').text)/divisions
            before=int(child(previous,'duration').text)/divisions
            delta=old-float(duration)
            next_rest=before+delta
            if next_rest not in ALLOWED: raise ValueError('前方休止符時值無法以標準音符表示')
            _set_duration(previous,next_rest,divisions)
            _set_duration(note,duration,divisions)
        else: raise ValueError('未知邊界')
    else: raise ValueError('未知操作')
    _save(tree,dest)
    return str(dest)
