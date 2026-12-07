"""Distinguish actual MusicXML rests from implied voice gaps."""
from collections import defaultdict

def diagnose(report):
    result=[]
    for part_index,part in enumerate(report['parts']):
        for measure in part['measures']:
            expected=measure.get('expected_beats')
            if expected is None: continue
            by_voice=defaultdict(list)
            explicit=[]
            for event in measure['events']:
                key=(event['staff'],event['voice'])
                if event['rest']:
                    explicit.append({'note_index':event['note_index'],'staff':key[0],
                                     'voice':key[1],'start':event['start'],
                                     'duration':event['duration'],
                                     'hidden':event.get('hidden_rest',False)})
                if not event['chord']:
                    by_voice[key].append(event)
            gaps=[]
            for (staff,voice),events in by_voice.items():
                end=0.0
                for event in sorted(events,key=lambda e:e['start']):
                    start=float(event['start'])
                    if start>end+1e-6:
                        gaps.append({'staff':staff,'voice':voice,
                                     'start':round(end,6),'end':round(start,6),
                                     'kind':'implicit'})
                    end=max(end,float(event['end']))
                if end<float(expected)-1e-6:
                    gaps.append({'staff':staff,'voice':voice,'start':round(end,6),
                                 'end':expected,'kind':'implicit'})
            beyond=[{'staff':e['staff'],'voice':e['voice'],'end':e['end']}
                    for e in measure['events'] if float(e['end'])>float(expected)+1e-6 and not e['chord']]
            if gaps or beyond or explicit:
                result.append({'part_index':part_index,'measure':measure['index'],
                               'number':measure['number'],'expected':expected,
                               'implied_gaps':gaps,'overflows':beyond,
                               'explicit_rests':explicit,
                               'safe_auto_remove':False})
    return result
