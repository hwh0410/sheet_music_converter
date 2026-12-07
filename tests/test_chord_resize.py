import tempfile
import unittest
from pathlib import Path
from musicxml_operations import apply_operation
from musicxml_timeline import analyze_musicxml

SCORE='''<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><note><rest/><duration>8</duration><voice>1</voice><type>quarter</type><staff>1</staff></note></measure></part></score-partwise>'''

class ChordResizeTests(unittest.TestCase):
    def test_resize_from_second_chord_tone(self):
        with tempfile.TemporaryDirectory() as d:
            original=Path(d)/'original.xml'
            edited=Path(d)/'edited.xml'
            original.write_text(SCORE)
            apply_operation(original,edited,0,1,1,'resize_chord',duration=.5,edge='right')
            events=analyze_musicxml(edited)['parts'][0]['measures'][0]['events']
            self.assertEqual([e['duration'] for e in events],[.5,.5,1])
            self.assertEqual(events[0]['start'],events[1]['start'])
            self.assertEqual(events[2]['start'],.5)

    def test_chord_left_edge_is_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            original=Path(d)/'original.xml'; edited=Path(d)/'edited.xml'
            original.write_text(SCORE)
            with self.assertRaises(ValueError):
                apply_operation(original,edited,0,1,0,'resize_chord',duration=.5,edge='left')
            self.assertFalse(edited.exists())

if __name__=='__main__':
    unittest.main()
