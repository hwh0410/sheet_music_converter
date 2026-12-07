"""Structural validation of MusicXML ties and slurs.

This module does not rewrite notation. It reports malformed connectivity.
"""
from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree as ET

def local(element):
    return element.tag.rsplit('}',1)[-1]

def children(element,name):
    return [child for child in element if local(child)==name]

def child(element,name):
    return next((item for item in element if local(item)==name),None)

def val(element,name,default=''):
    found=child(element,name)
    return (found.text or default) if found is not None else default

def validate(path):
    root=ET.parse(Path(path)).getroot()
    problems=[]
    if local(root)!='score-partwise':
        raise ValueError('只支援 score-partwise MusicXML')
    for part_index,part in enumerate(children(root,'part')):
        active_ties=defaultdict(int)
        active_slurs={}
        for measure_index,measure in enumerate(children(part,'measure'),1):
            for note_index,note in enumerate(children(measure,'note')):
                if child(note,'rest') is not None or child(note,'grace') is not None:
                    continue
                pitch=child(note,'pitch')
                if pitch is None:
                    continue
                key=(val(pitch,'step'),val(pitch,'alter','0'),val(pitch,'octave'),
                     val(note,'staff','1'),val(note,'voice','1'))
                flags=[t.get('type') for t in children(note,'tie')]
                notation=child(note,'notations')
                tied=[t.get('type') for t in children(notation,'tied')] if notation is not None else []
                loc={'part':part_index,'measure':measure_index,'note':note_index}
                if sorted(flags)!=sorted(tied):
                    problems.append({**loc,'type':'tie_mismatch',
                                     'message':'tie 與 notations/tied 標記不一致'})
                # A continuation note can have stop and start together.
                if 'stop' in flags:
                    if active_ties[key]==0:
                        problems.append({**loc,'type':'orphan_tie_stop',
                                         'message':'Tie 結束標記找不到對應的起點'})
                    else:
                        active_ties[key]-=1
                if 'start' in flags:
                    active_ties[key]+=1
                if notation is not None:
                    for slur in children(notation,'slur'):
                        number=slur.get('number','1')
                        slur_key=(val(note,'staff','1'),number)
                        kind=slur.get('type')
                        if kind=='stop':
                            if slur_key not in active_slurs:
                                problems.append({**loc,'type':'orphan_slur_stop',
                                                 'message':'Slur 結束標記找不到對應起點'})
                            else:
                                del active_slurs[slur_key]
                        elif kind=='start':
                            if slur_key in active_slurs:
                                problems.append({**loc,'type':'duplicate_slur_start',
                                                 'message':'Slur 尚未結束便重複開始'})
                            active_slurs[slur_key]=loc
        for key,count in active_ties.items():
            if count:
                problems.append({'part':part_index,'type':'unclosed_tie',
                                 'message':'Tie 缺少結束音符','pitch':list(key)})
        for (_staff,number),loc in active_slurs.items():
            problems.append({**loc,'type':'unclosed_slur',
                             'message':f'Slur {number} 缺少結束標記'})
    return {'valid':not problems,'issues':problems,'issue_count':len(problems)}
