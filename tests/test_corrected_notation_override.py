import tempfile
import unittest
from pathlib import Path
from midi_first import edit_event
from midi_first_commit import commit_measure
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><notations><slur number="1" type="start"/></notations></note><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration><notations><slur number="1" type="stop"/></notations></note></measure><measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration></note></measure></part></score-partwise>'''

class CorrectedMeasureNotationTests(unittest.TestCase):
    def test_explicit_replacement_allows_old_slur_without_changing_next_measure(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML,encoding='utf8')
            edit_event(p,0,1,'update','0',start='0',duration='1')
            with self.assertRaisesRegex(ValueError,'勾選'):
                commit_measure(p,0,1)
            result=commit_measure(p,0,1,replace_legacy_notations=True)
            self.assertTrue(result['ok'])
            score=analyze_musicxml(p/'output'/'piano_only_edited.musicxml')
            self.assertEqual(len([x for x in score['parts'][0]['measures'][0]['events'] if not x['rest']]),2)
            self.assertEqual(score['parts'][0]['measures'][1]['events'][0]['pitch']['step'],'G')
            self.assertIn('<slur', (p/'output'/'piano_only_merged.musicxml').read_text())

    def test_overhang_is_still_rejected_even_with_approval(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML,encoding='utf8')
            edit_event(p,0,1,'update','0',start='3.5',duration='1')
            with self.assertRaisesRegex(ValueError,'超出'):
                commit_measure(p,0,1,replace_legacy_notations=True)
