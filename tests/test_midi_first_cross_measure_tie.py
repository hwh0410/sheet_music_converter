import tempfile
import unittest
from pathlib import Path
from midi_first import tie_forward,get_measure
from midi_first_commit import commit_measure
from musicxml_timeline import analyze_musicxml

SCORE='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><rest/><duration>24</duration></note><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration></note></measure><measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration></note><note><pitch><step>A</step><octave>4</octave></pitch><duration>8</duration></note></measure><measure number="3"><note><pitch><step>B</step><octave>4</octave></pitch><duration>8</duration></note></measure></part></score-partwise>'''

class CrossMeasureTieTests(unittest.TestCase):
    def test_cross_measure_tie_and_untouched_third_measure(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(SCORE)
            first=get_measure(p,0,1)
            self.assertEqual(first['notes'][0]['start'],'3')
            linked=tie_forward(p,0,1,1)
            self.assertTrue(linked['notes'][0]['tie_next'])
            self.assertTrue(get_measure(p,0,2)['notes'][0]['tie_prev'])
            commit_measure(p,0,1)
            r=analyze_musicxml(p/'output'/'piano_only_edited.musicxml')
            e1=[x for x in r['parts'][0]['measures'][0]['events'] if not x['rest']]
            e2=[x for x in r['parts'][0]['measures'][1]['events'] if not x['rest']]
            self.assertTrue(e1[0]['tie_start'])
            self.assertTrue(e2[0]['tie_stop'])
            self.assertEqual(r['parts'][0]['measures'][2]['events'][0]['pitch']['step'],'B')
            self.assertEqual((p/'output'/'piano_only_merged.musicxml').read_text(),SCORE)
    def test_following_measure_cannot_be_saved_alone(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(SCORE)
            tie_forward(p,0,1,1)
            with self.assertRaisesRegex(ValueError,'前一小節'):
                commit_measure(p,0,2)
