import tempfile
import unittest
from pathlib import Path
from midi_first import get_measure,tie_forward,load

SOURCE='''<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>eighth</type></note><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class MidiFirstDraftTests(unittest.TestCase):
    def setup_project(self,d):
        p=Path(d)
        (p/'output').mkdir()
        (p/'output'/'piano_only_merged.musicxml').write_text(SOURCE)
        return p

    def test_tie_merges_only_following_adjacent_same_pitch(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.setup_project(d)
            draft=tie_forward(p,0,1,0)
            self.assertEqual(len(draft['notes']),2)
            self.assertEqual(draft['notes'][0]['duration'],'1.5')
            self.assertEqual(draft['notes'][1]['pitch']['step'],'D')
            self.assertEqual(len(get_measure(p,0,1)['notes']),2)
            self.assertEqual(len(load(p)),1)
            self.assertEqual((p/'output'/'piano_only_merged.musicxml').read_text(),SOURCE)
            self.assertFalse((p/'output'/'piano_only_edited.musicxml').exists())

    def test_mismatched_pitch_does_not_mutate_draft(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.setup_project(d)
            with self.assertRaisesRegex(ValueError,'相接'):
                tie_forward(p,0,1,2)
            self.assertFalse((p/'output'/'midi_first_drafts.json').exists())

    def test_second_tie_cannot_repeat_removed_note(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.setup_project(d)
            tie_forward(p,0,1,0)
            with self.assertRaisesRegex(ValueError,'選取'):
                tie_forward(p,0,1,1)
