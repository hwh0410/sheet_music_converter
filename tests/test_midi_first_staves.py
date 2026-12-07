import tempfile
import unittest
from pathlib import Path
from midi_first import get_measure,edit_event,tie_forward
from midi_first_commit import commit_measure
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><staves>2</staves><time><beats>4</beats><beat-type>4</beat-type></time><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><staff>1</staff></note><backup><duration>8</duration></backup><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><voice>2</voice><staff>2</staff></note></measure><measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><staff>1</staff></note></measure></part></score-partwise>'''

class PianoStaffPreservationTests(unittest.TestCase):
    def test_same_pitch_two_staves_remain_distinct(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            draft=get_measure(p,0,1)
            self.assertEqual({n['staff'] for n in draft['notes']},{'1','2'})
            with self.assertRaisesRegex(ValueError,'相接'):
                tie_forward(p,0,1,0)
            edit_event(p,0,1,'update','0',duration='1.5')
            commit_measure(p,0,1)
            score=analyze_musicxml(p/'output'/'piano_only_edited.musicxml')
            notes=[e for e in score['parts'][0]['measures'][0]['events'] if not e['rest']]
            self.assertEqual({str(e['staff']) for e in notes},{'1','2'})
            self.assertEqual(sorted(e['duration'] for e in notes),[1.0,1.5])
            self.assertEqual((p/'output'/'piano_only_merged.musicxml').read_text(),XML)
    def test_added_lower_staff_note_is_preserved(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            edit_event(p,0,1,'add',pitch={'step':'A','octave':3,'alter':0},start='1',duration='1',staff='2')
            commit_measure(p,0,1)
            events=analyze_musicxml(p/'output'/'piano_only_edited.musicxml')['parts'][0]['measures'][0]['events']
            self.assertTrue(any(e['pitch'] and e['pitch']['step']=='A' and str(e['staff'])=='2' for e in events))
