"""Read-only MusicXML event timeline and rhythm diagnostics.

The timeline follows MusicXML's global cursor, including backup/forward.
It never silently repairs, drops, or re-times recognized notes.
"""
from __future__ import annotations

from collections import defaultdict
from fractions import Fraction
from pathlib import Path
import xml.etree.ElementTree as ET


def _tag(elem):
    return elem.tag.rsplit('}', 1)[-1]


def _child(elem, name):
    return next((item for item in elem if _tag(item) == name), None)


def _children(elem, name):
    return [item for item in elem if _tag(item) == name]


def _value(elem, name, default=None):
    found = _child(elem, name)
    return found.text if found is not None and found.text is not None else default


def _number(value):
    return int(value or 0)


def _f(value):
    """JSON-friendly exact quarter-note count."""
    return int(value) if value.denominator == 1 else round(float(value), 6)


def _measure_length(time_signature):
    if not time_signature:
        return None
    return sum((Fraction(int(beats), 1) for beats in time_signature[0].split('+')), Fraction()) * Fraction(4, int(time_signature[1]))


def _parse_time(time):
    # Alternating/interchangeable meters are not guessed into one bar duration.
    beats = _children(time, 'beats')
    beat_types = _children(time, 'beat-type')
    if len(beats) != 1 or len(beat_types) != 1 or time.get('symbol') == 'senza-misura':
        return None
    try:
        result = (beats[0].text, beat_types[0].text)
        if not result[0] or not result[1] or not 1 <= int(result[1]) <= 128:
            return None
        _measure_length(result)
        return result
    except (ValueError, ZeroDivisionError):
        return None


def _pitch(note):
    pitch = _child(note, 'pitch')
    if pitch is None:
        return None
    step = _value(pitch, 'step')
    octave = _value(pitch, 'octave')
    if not step or octave is None:
        return None
    alter = _number(_value(pitch, 'alter'))
    return {'step': step, 'alter': alter, 'octave': int(octave)}


def analyze_musicxml(path):
    """Return a serializable report with events and conservative warnings.

    Timing is expressed as quarter-note beats, zero-based within each measure.
    The method is diagnostic; it cannot infer what HOMR intended to notate.
    """
    root = ET.parse(Path(path)).getroot()
    if _tag(root) != 'score-partwise':
        raise ValueError('只支援 score-partwise MusicXML')
    parts = _children(root, 'part')
    if not parts:
        raise ValueError('MusicXML 中找不到 part')

    result = {'source': Path(path).name, 'parts': [], 'issues': [], 'summary': {}}
    for part in parts:
        part_id = part.get('id', '?')
        divisions = 1
        meter = None
        measures = []
        for index, measure in enumerate(_children(part, 'measure'), 1):
            cursor = Fraction()
            furthest = Fraction()
            events = []
            note_ordinal = 0
            issues = []
            previous_start = None
            previous_chord_key = None
            for child in measure:
                tag = _tag(child)
                if tag == 'attributes':
                    new_divisions = _value(child, 'divisions')
                    if new_divisions is not None:
                        divisions = int(new_divisions)
                        if divisions <= 0:
                            raise ValueError('MusicXML divisions 必須大於零')
                    new_time = _child(child, 'time')
                    if new_time is not None:
                        meter = _parse_time(new_time)
                elif tag in ('backup', 'forward'):
                    duration = Fraction(_number(_value(child, 'duration')), divisions)
                    cursor += duration if tag == 'forward' else -duration
                    if cursor < 0:
                        issues.append({'type': 'negative_cursor', 'severity': 'error', 'beat': _f(cursor),
                                       'message': 'MusicXML 時間游標移到小節起點之前'})
                    furthest = max(furthest, cursor)
                    previous_start = None
                    previous_chord_key = None
                elif tag == 'note':
                    if _child(child, 'grace') is not None:
                        # Grace notes are zero-duration notation events.
                        continue
                    event_note_index = note_ordinal
                    note_ordinal += 1
                    duration = Fraction(_number(_value(child, 'duration')), divisions)
                    voice = _value(child, 'voice', '1')
                    staff = _value(child, 'staff', '1')
                    chord = _child(child, 'chord') is not None
                    key = (staff, voice)
                    if chord:
                        if previous_start is None or previous_chord_key != key:
                            issues.append({'type': 'orphan_chord', 'severity': 'warning', 'beat': _f(cursor),
                                           'staff': staff, 'voice': voice,
                                           'message': '和弦音缺少對應的前一個主音符'})
                            start = cursor
                        else:
                            start = previous_start
                    else:
                        start = cursor
                        previous_start = start
                        previous_chord_key = key
                        cursor += duration
                    end = start + duration
                    furthest = max(furthest, cursor, end)
                    tie_types = {e.get('type') for e in _children(child, 'tie')}
                    notations = _child(child, 'notations')
                    if notations is not None:
                        tie_types.update(e.get('type') for e in _children(notations, 'tied'))
                    slur_types = [e.get('type') for e in _children(notations, 'slur')] if notations is not None else []
                    events.append({'note_index': event_note_index, 'staff': staff, 'voice': voice, 'start': _f(start), 'end': _f(end),
                                   'duration': _f(duration), 'pitch': _pitch(child),
                                   'rest': _child(child, 'rest') is not None,
                                   'hidden_rest': _child(child, 'rest') is not None and child.get('print-object') == 'no',
                                   'chord': chord, 'tie_start': 'start' in tie_types,
                                   'tie_stop': 'stop' in tie_types, 'slur': slur_types})

            expected = _measure_length(meter)
            if expected is not None and furthest > expected:
                issues.append({'type': 'cursor_overflow', 'severity': 'error',
                               'extra_beats': _f(furthest - expected),
                               'message': 'MusicXML 時間位置超出小節拍數'})
            groups = defaultdict(list)
            for event in events:
                if not event['chord']:
                    groups[(event['staff'], event['voice'])].append(event)

            voices = []
            for (staff, voice), notes in sorted(groups.items()):
                total = sum((Fraction(str(note['duration'])) for note in notes), Fraction())
                intervals = sorted((Fraction(str(n['start'])), Fraction(str(n['end']))) for n in notes)
                occupied = Fraction()
                gaps = []
                overlaps = []
                for start, end in intervals:
                    if start > occupied:
                        gaps.append([_f(occupied), _f(start)])
                    elif start < occupied:
                        overlaps.append([_f(start), _f(min(occupied, end))])
                    occupied = max(occupied, end)
                if expected is not None:
                    if total > expected:
                        issues.append({'type': 'voice_duration_overflow', 'severity': 'warning',
                                       'staff': staff, 'voice': voice, 'extra_beats': _f(total - expected),
                                       'message': '聲部音符時值總和超過小節拍數'})
                    elif total < expected and not (index == 1 and measure.get('implicit') == 'yes'):
                        issues.append({'type': 'voice_duration_short', 'severity': 'warning',
                                       'staff': staff, 'voice': voice, 'missing_beats': _f(expected - total),
                                       'message': '聲部音符時值總和少於小節拍數（也可能是省略的聲部休止）'})
                if gaps or overlaps:
                    issues.append({'type': 'voice_timing_discontinuity', 'severity': 'warning',
                                   'staff': staff, 'voice': voice, 'gaps': gaps, 'overlaps': overlaps,
                                   'message': '聲部事件之間有空隙或重疊，請檢查時間位置'})
                voices.append({'staff': staff, 'voice': voice, 'duration_sum': _f(total),
                               'last_end': _f(occupied), 'gaps': gaps, 'overlaps': overlaps})
            record = {'number': measure.get('number', str(index)), 'index': index,
                      'time_signature': (f'{meter[0]}/{meter[1]}' if meter else None),
                      'expected_beats': _f(expected) if expected is not None else None,
                      'furthest_beat': _f(furthest), 'voices': voices, 'events': events, 'issues': issues}
            measures.append(record)
            for issue in issues:
                result['issues'].append({'part': part_id, 'measure': record['number'], **issue})
        result['parts'].append({'id': part_id, 'measures': measures})
    result['summary'] = {'parts': len(result['parts']),
                         'measures': sum(len(p['measures']) for p in result['parts']),
                         'issue_count': len(result['issues']),
                         'affected_measures': len({(i['part'], i['measure']) for i in result['issues']})}
    return result
