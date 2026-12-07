"""Non-destructive MusicXML note edits, addressed by exact XML note ordinal."""
from pathlib import Path
import xml.etree.ElementTree as ET
import os
import tempfile

def local(e): return e.tag.rsplit('}',1)[-1]
def children(e,name): return [x for x in e if local(x)==name]
def child(e,name): return next((x for x in e if local(x)==name),None)
def sub(parent,name,tag): return ET.SubElement(parent,tag if '}' not in parent.tag else parent.tag.split('}')[0]+'}'+tag)

TYPES={4:'whole',2:'half',1:'quarter',0.5:'eighth',0.25:'16th',0.125:'32nd'}
ALLOWED={0.125,0.25,0.5,1,2,4}
def edit_note(src,dest,part_index,measure_index,note_index,pitch=None,duration=None):
    tree=ET.parse(src);root=tree.getroot()
    if local(root)!='score-partwise': raise ValueError('僅支援 score-partwise')
    parts=children(root,'part')
    if not 0<=part_index<len(parts): raise ValueError('Part 超出範圍')
    measures=children(parts[part_index],'measure')
    if not 1<=measure_index<=len(measures): raise ValueError('小節序號超出範圍')
    target=measures[measure_index-1]
    notes=[n for n in children(target,'note') if child(n,'grace') is None]
    if not 0<=note_index<len(notes): raise ValueError('音符序號超出範圍')
    note=notes[note_index]
    if pitch is not None:
        if child(note,'rest') is not None or child(note,'unpitched') is not None:
            raise ValueError('休止符與無定音高音符不可修改音高')
        if not isinstance(pitch,dict) or pitch.get('step') not in 'CDEFGAB' or type(pitch.get('octave')) is not int or not 0<=pitch['octave']<=9 or type(pitch.get('alter',0)) is not int or not -2<=pitch.get('alter',0)<=2:
            raise ValueError('無效音高')
        p=child(note,'pitch')
        if p is None: raise ValueError('無音高資訊')
        for name,value in (('step',pitch['step']),('alter',pitch.get('alter',0)),('octave',pitch['octave'])):
            node=child(p,name)
            if node is None: node=sub(p,name,name)
            node.text=str(value)
    if duration is not None:
        if type(duration) not in (int,float) or float(duration) not in ALLOWED:
            raise ValueError('只接受 1/32 至全音符的標準時值')
        divisions=1
        for measure in measures[:measure_index]:
            for att in children(measure,'attributes'):
                d=child(att,'divisions')
                if d is not None: divisions=int(d.text)
        count=round(float(duration)*divisions)
        if divisions<=0 or count<=0 or abs(count/divisions-float(duration))>1e-9:
            raise ValueError('目前 MusicXML divisions 無法精確表達此時值')
        dur=child(note,'duration')
        if dur is None: raise ValueError('音符沒有 duration')
        dur.text=str(count)
        typ=child(note,'type')
        if typ is None: typ=sub(note,'type','type')
        typ.text=TYPES[float(duration)]
        # A dotted/tuplet rhythm is not safely rewritten as a simple duration.
        for dotted in children(note,'dot'): note.remove(dotted)
        for tm in children(note,'time-modification'): note.remove(tm)
    if pitch is None and duration is None: raise ValueError('沒有修改內容')
    dest=Path(dest);dest.parent.mkdir(parents=True,exist_ok=True)
    fd,name=tempfile.mkstemp(dir=dest.parent,prefix='.edited_',suffix='.xml')
    try:
        with os.fdopen(fd,'wb') as out: tree.write(out,encoding='utf-8',xml_declaration=True)
        ET.parse(name)
        os.replace(name,dest)
    finally:
        if os.path.exists(name): os.unlink(name)
    return str(dest)
