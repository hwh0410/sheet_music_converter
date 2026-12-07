import tempfile
import unittest
from pathlib import Path
from midi_first import set_meter,get_measure,tie_forward

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration></note><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure><measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration></note></measure></part></score-partwise>'''

class MidiFirstMeterTests(unittest.TestCase):
    def project(self,d):
        p=Path(d);(p/'output').mkdir()
        (p/'output'/'piano_only_merged.musicxml').write_text(XML)
        return p
    def test_meter_change_is_isolated_to_one_draft(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.project(d)
            result=set_meter(p,0,1,9,8)
            self.assertEqual(result['bar_beats'],'4.5')
            self.assertEqual(result['meter'],'9/8')
            self.assertEqual(get_measure(p,0,1)['meter'],'9/8')
            self.assertFalse(get_measure(p,0,2)['draft'])
            self.assertEqual((p/'output'/'piano_only_merged.musicxml').read_text(),XML)
    def test_tie_preserves_draft_meter(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.project(d)
            set_meter(p,0,1,10,8)
            result=tie_forward(p,0,1,0)
            self.assertEqual(result['meter'],'10/8')
            self.assertEqual(result['notes'][0]['duration'],'1.5')
    def test_bad_denominator_is_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.project(d)
            with self.assertRaisesRegex(ValueError,'2 的次方'):
                set_meter(p,0,1,9,7)
            self.assertFalse((p/'output'/'midi_first_drafts.json').exists())
    def test_midi_meter_can_have_overhang(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.project(d)
            result=set_meter(p,0,1,1,4)
            self.assertEqual(result['overhang_beats'],'0.5')
