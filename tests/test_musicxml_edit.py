import tempfile
import unittest
from pathlib import Path
from musicxml_edit import edit_note
from musicxml_timeline import analyze_musicxml


EXAMPLE='''<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''


class NoteEditingTests(unittest.TestCase):
    def test_edit_pitch_and_duration_without_changing_original(self):
        with tempfile.TemporaryDirectory() as d:
            src=Path(d)/'original.musicxml'
            dst=Path(d)/'edited.musicxml'
            src.write_text(EXAMPLE)
            edit_note(src,dst,0,1,1,pitch={'step':'F','alter':1,'octave':5},duration=.5)
            self.assertEqual(analyze_musicxml(src)['parts'][0]['measures'][0]['events'][1]['pitch']['step'],'D')
            changed=analyze_musicxml(dst)['parts'][0]['measures'][0]['events'][1]
            self.assertEqual(changed['pitch'],{'step':'F','alter':1,'octave':5})
            self.assertEqual(changed['duration'],.5)

    def test_reject_invalid_note_without_output(self):
        with tempfile.TemporaryDirectory() as d:
            src=Path(d)/'original.musicxml';dst=Path(d)/'edited.musicxml'
            src.write_text(EXAMPLE)
            with self.assertRaises(ValueError):
                edit_note(src,dst,0,1,99,pitch={'step':'A','octave':4})
            self.assertFalse(dst.exists())


if __name__=='__main__':
    unittest.main()
