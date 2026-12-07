import tempfile
import unittest
from pathlib import Path
from midi_first import tie_forward
from midi_first_commit import commit_measure
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration></note><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration></note></measure><measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration></note></measure></part></score-partwise>'''

class TieCommitIntegration(unittest.TestCase):
    def test_tie_draft_can_be_committed(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            result=tie_forward(p,0,1,'0')
            self.assertEqual(len(result['notes']),1)
            out=commit_measure(p,0,1)
            self.assertTrue(out['ok'])
            score=analyze_musicxml(p/'output'/'piano_only_edited.musicxml')
            notes=[e for e in score['parts'][0]['measures'][0]['events'] if not e['rest']]
            self.assertEqual(len(notes),1)
            self.assertEqual(float(notes[0]['duration']),2)
