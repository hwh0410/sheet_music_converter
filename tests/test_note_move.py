import tempfile
import unittest
from pathlib import Path
from musicxml_operations import apply_operation
from musicxml_timeline import analyze_musicxml

SCORE='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note><rest/><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class NoteMoveTests(unittest.TestCase):
    def test_move_right_into_equal_rest(self):
        with tempfile.TemporaryDirectory() as temp:
            src=Path(temp)/'src.xml';out=Path(temp)/'out.xml'
            src.write_text(SCORE)
            apply_operation(src,out,0,1,0,'move',direction='right')
            events=analyze_musicxml(out)['parts'][0]['measures'][0]['events']
            self.assertTrue(events[0]['rest'])
            self.assertEqual(events[1]['pitch']['step'],'C')
            self.assertEqual(events[1]['start'],1)
    def test_reject_unequal_rest(self):
        with tempfile.TemporaryDirectory() as temp:
            src=Path(temp)/'src.xml';out=Path(temp)/'out.xml'
            src.write_text(SCORE.replace('<note><rest/><duration>8','<note><rest/><duration>4'))
            with self.assertRaises(ValueError):
                apply_operation(src,out,0,1,0,'move',direction='right')
            self.assertFalse(out.exists())

if __name__=='__main__':unittest.main()
