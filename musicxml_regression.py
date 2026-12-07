"""Check source/output structural regressions without requiring exact voice numbering."""
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree as ET

def _tag(e):return e.tag.rsplit('}',1)[-1]
def _children(e,name):return [x for x in e if _tag(x)==name]
def _child(e,name):return next((x for x in e if _tag(x)==name),None)
def _markings(path):
    root=ET.parse(Path(path)).getroot()
    result={}
    for pi,part in enumerate(_children(root,'part')):
        for mi,measure in enumerate(_children(part,'measure'),1):
            counter=Counter()
            for note in _children(measure,'note'):
                pitch=_child(note,'pitch')
                if pitch is None:continue
                p=tuple((_child(pitch,k).text if _child(pitch,k) is not None else '') for k in ('step','alter','octave'))
                for item in _children(note,'lyric'):
                    counter[('lyric',p,ET.tostring(item,encoding='unicode'))]+=1
                marks=_child(note,'notations')
                if marks is not None:
                    for item in marks:
                        if _tag(item) in ('slur','articulations','ornaments','technical','fermata'):
                            counter[(_tag(item),p,ET.tostring(item,encoding='unicode'))]+=1
            result[(pi,mi)]=counter
    return result

from musicxml_timeline import analyze_musicxml
from musicxml_structure import validate

def compare(source,output,affected_measures=(),normalized_slur_measures=(),replaced_notation_measures=()):
    affected=set(affected_measures)
    normalized_slurs=set(normalized_slur_measures)
    replaced_notations=set(replaced_notation_measures)
    old=analyze_musicxml(source)
    new=analyze_musicxml(output)
    a=validate(source)
    b=validate(output)
    original=Counter((x['type'],x.get('part')) for x in a['issues'])
    generated=Counter((x['type'],x.get('part')) for x in b['issues'])
    introduced=list((generated-original).elements())
    errors=[]
    if len(old['parts'])!=len(new['parts']):
        errors.append('匯出後聲部組數量改變')
    for index,(before,after) in enumerate(zip(old['parts'],new['parts'])):
        if len(before['measures'])!=len(after['measures']):
            errors.append(f'第 {index+1} 聲部組的小節數量改變')
        for mi,(left,right) in enumerate(zip(before['measures'],after['measures']),1):
            if (index,mi) not in affected and left['time_signature']!=right['time_signature']:
                errors.append(f'第 {index+1} 聲部組第 {mi} 小節拍號改變')
            if (index,mi) not in affected:
                def signature(event):
                    pitch=event.get('pitch')
                    key=(pitch['step'],pitch['alter'],pitch['octave']) if pitch else None
                    return (event['rest'],key,event['start'],event['duration'],event['chord'])
                if Counter(signature(e) for e in left['events'])!=Counter(signature(e) for e in right['events']):
                    errors.append(f'第 {index+1} 聲部組第 {mi} 小節未編輯音符的時間或音高改變')
    source_marks=_markings(source)
    output_marks=_markings(output)
    for place,original_marks in source_marks.items():
        missing=original_marks-output_marks.get(place,Counter())
        if place in replaced_notations:
            missing=Counter({k:v for k,v in missing.items() if k[0]=='lyric'})
        elif place in normalized_slurs:
            missing=Counter({k:v for k,v in missing.items() if k[0]!='slur'})
        if missing:
            errors.append(f'第 {place[0]+1} 聲部組第 {place[1]} 小節遺失歌詞或演奏標記')
    if introduced:
        errors.append('匯出產生新的 Tie／Slur 結構異常：'+repr(introduced))
    return {'valid':not errors,'errors':errors,'introduced_notation_issues':introduced,
            'source_issues':a['issue_count'],'output_issues':b['issue_count']}
