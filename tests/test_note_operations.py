import tempfile
import unittest
from pathlib import Path
from musicxml_operations import apply_operation
from musicxml_timeline import analyze_musicxml

SCORE='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><note><rest/><duration>8</duration><voice>1</voice><type>quarter</type><staff>1</staff></note></measure></part></score-partwise>'''

class OperationsTests(unittest.TestCase):
    def test_delete_keeps_time_and_add_into_rest(self):
        with tempfile.TemporaryDirectory() as d:
            src=Path(d)/'raw.xml';out=Path(d)/'edit.xml';src.write_text(SCORE)
            apply_operation(src,out,0,1,0,'delete')
            events=analyze_musicxml(out)['parts'][0]['measures'][0]['events']
            self.assertTrue(events[0]['rest'])
            self.assertEqual(events[0]['duration'],1)
            apply_operation(out,out,0,1,0,'add',mode='rest',pitch={'step':'F','octave':4})
            self.assertEqual(analyze_musicxml(out)['parts'][0]['measures'][0]['events'][0]['pitch']['step'],'F')

    def test_new_chord_does_not_advance_cursor(self):
        with tempfile.TemporaryDirectory() as d:
            src=Path(d)/'raw.xml';out=Path(d)/'edit.xml';src.write_text(SCORE)
            apply_operation(src,out,0,1,0,'add',mode='chord',pitch={'step':'E','octave':4})
            events=analyze_musicxml(out)['parts'][0]['measures'][0]['events']
            self.assertEqual(len(events),3)
            self.assertTrue(events[1]['chord'])
            self.assertEqual(events[0]['start'],events[1]['start'])
            self.assertEqual(events[2]['start'],1)

    def test_right_resize_valid_and_left_resize_requires_rest(self):
        with tempfile.TemporaryDirectory() as d:
            src=Path(d)/'raw.xml';out=Path(d)/'edit.xml';src.write_text(SCORE)
            apply_operation(src,out,0,1,0,'resize',edge='right',duration=.5)
            self.assertEqual(analyze_musicxml(out)['parts'][0]['measures'][0]['events'][0]['duration'],.5)
            with self.assertRaises(ValueError):
                apply_operation(src,out,0,1,0,'resize',edge='left',duration=.5)

if __name__=='__main__':
    unittest.main()
