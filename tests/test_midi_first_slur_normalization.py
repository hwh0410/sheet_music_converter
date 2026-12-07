import tempfile
import unittest
from pathlib import Path
from midi_first import get_measure
from midi_first_commit import commit_measure
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><notations><slur number="1" type="start"/></notations></note><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><notations><slur number="1" type="stop"/></notations></note></measure><measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration></note></measure></part></score-partwise>'''

class SlurNormalizationTests(unittest.TestCase):
    def test_adjacent_same_pitch_slur_becomes_one_sounding_event(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            draft=get_measure(p,0,1)
            self.assertTrue(draft['draft'])
            self.assertEqual(len(draft['notes']),1)
            self.assertEqual(float(draft['notes'][0]['duration']),2.0)
            commit_measure(p,0,1)
            events=analyze_musicxml(p/'output'/'piano_only_edited.musicxml')['parts'][0]['measures'][0]['events']
            self.assertEqual(len([e for e in events if not e['rest']]),1)
            self.assertFalse((p/'output'/'piano_only_merged.musicxml').read_text().find('<slur')==-1)
