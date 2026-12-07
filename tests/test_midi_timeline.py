import tempfile
import unittest
from pathlib import Path
from midi_timeline import report, update

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note print-object="no"><rest/><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class MidiOverlayTests(unittest.TestCase):
    def test_independent_chord_timings_and_hidden_rest(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            original=report(p)['parts'][0]['measures'][0]['events']
            self.assertTrue(original[2]['hidden_rest'])
            edited=update(p,0,1,1,1.5,.5)
            events=edited['parts'][0]['measures'][0]['events']
            self.assertEqual(events[0]['midi_start'],0)
            self.assertEqual(events[1]['midi_start'],1.5)
            self.assertEqual(events[1]['midi_duration'],.5)
            self.assertEqual(events[1]['start'],0)
            self.assertEqual(events[2]['rest'],True)
            self.assertFalse((p/'output'/'piano_only_edited.musicxml').exists())

    def test_out_of_bar_refused(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            with self.assertRaises(ValueError):update(p,0,1,0,3.5,1)

if __name__=='__main__':unittest.main()
