"""Read-only diagnostics for editor MIDI-to-MusicXML export."""
from midi_timeline import xml_for,edits
from musicxml_timeline import analyze_musicxml
from notation_rhythm import rational,split,required_divisions
from cross_measure_span import plan_span
from musicxml_structure import validate as validate_structure

def diagnose(project):
    report=analyze_musicxml(xml_for(project))
    modifications=edits(project)
    checks=[]
    impacted=set()
    for key,value in sorted(modifications.items()):
        item={'key':key,'severity':'error','message':''}
        try:
            pi,mi,ni=map(int,key.split(':'))
            measures=report['parts'][pi]['measures']
            if mi<1 or mi>len(measures):raise ValueError('小節不存在')
            events=measures[mi-1]['events']
            event=next((e for e in events if e['note_index']==ni),None)
            if event is None or event['rest'] or not event['pitch']:
                raise ValueError('無效音符索引或休止符')
            spans=plan_span(measures,mi,value.get('start',event['start']),
                            value.get('duration',event['duration']))
            for seg in spans:impacted.add((pi,seg['measure_index']))
            item.update(part=pi,measure=mi,note=ni,severity='ok',
                        message='可檢查的 MIDI 時間修改',segments=len(spans))
            # Explicitly test whether each target duration is notatable.
            for seg in spans:
                split(rational(seg['duration']))
        except (ValueError,TypeError,IndexError,KeyError,ZeroDivisionError) as exc:
            item['message']=str(exc)
        checks.append(item)
    for pi,mi in sorted(impacted):
        events=report['parts'][pi]['measures'][mi-1]['events']
        tied=[e for e in events if not e['rest'] and (e['tie_start'] or e['tie_stop'])]
        if tied:
            modified={int(k.split(':')[2]) for k in modifications
                      if k.startswith(f'{pi}:{mi}:')}
            unsafe=any(e['note_index'] in modified for e in tied)
            checks.append({'part':pi,'measure':mi,
                           'severity':'error' if unsafe else 'warning',
                           'message':('原有 Tie 音符被修改，尚不允許重建' if unsafe
                                      else '存在原有 Tie，將原樣保留延音標記')})
        if any(e['rest'] and e['hidden_rest'] for e in events):
            checks.append({'part':pi,'measure':mi,'severity':'warning',
                           'message':'包含隱藏休止符，匯出時將重建聲部時間'})
        try:
            bar=report['parts'][pi]['measures'][mi-1]['expected_beats']
            starts=[rational(x.get('start',0)) for key,x in modifications.items()
                    if key.startswith(f'{pi}:{mi}:')]
            durations=[rational(x.get('duration',0)) for key,x in modifications.items()
                       if key.startswith(f'{pi}:{mi}:')]
            required_divisions([bar,*starts,*durations],minimum=1)
        except (ValueError,TypeError) as exc:
            checks.append({'part':pi,'measure':mi,'severity':'error','message':str(exc)})
    structure=validate_structure(xml_for(project))
    for issue in structure['issues']:
        checks.append({'part':issue.get('part'),'measure':issue.get('measure'),
                       'severity':'warning','message':'原始 MusicXML 結構提醒：'+issue['message']})
    errors=sum(c['severity']=='error' for c in checks)
    warnings=sum(c['severity']=='warning' for c in checks)
    return {'ready':errors==0,'errors':errors,'warnings':warnings,
            'edits':len(modifications),'affected_measures':len(impacted),'checks':checks,'source_structure':structure}
