import tempfile
import unittest
from pathlib import Path
from cross_measure_span import plan_span
from midi_timeline import update, edits, report

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure><measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class CrossMeasureTests(unittest.TestCase):
    def test_segments_cross_bar_and_tie_flags(self):
        bars=[{'expected_beats':4},{'expected_beats':4}]
        segments=plan_span(bars,1,3.5,1.5)
        self.assertEqual([(x['measure_index'],x['start'],x['duration']) for x in segments],[(1,3.5,.5),(2,0.,1.)])
        self.assertTrue(segments[0]['tie_start'])
        self.assertTrue(segments[1]['tie_stop'])
    def test_rejects_end_of_score(self):
        with self.assertRaises(ValueError):plan_span([{'expected_beats':4}],1,3.5,1.5)
    def test_overlay_preserves_cross_measure_note(self):
        with tempfile.TemporaryDirectory() as name:
            project=Path(name);(project/'output').mkdir()
            (project/'output'/'piano_only_merged.musicxml').write_text(XML)
            update(project,0,1,0,3.5,1.5)
            self.assertEqual(edits(project)['0:1:0']['duration'],1.5)
            events=report(project)['parts'][0]['measures'][0]['events']
            self.assertEqual(len(events[0]['midi_segments']),2)

if __name__=='__main__':unittest.main()
