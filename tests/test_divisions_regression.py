import tempfile
import unittest
from pathlib import Path
from midi_timeline import update
from midi_musicxml_export import export
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure><measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class DivisionsRegressionTests(unittest.TestCase):
    def test_changed_divisions_do_not_change_following_measure(self):
        with tempfile.TemporaryDirectory() as name:
            root=Path(name)
            (root/'output').mkdir()
            (root/'output'/'piano_only_merged.musicxml').write_text(XML)
            update(root,0,1,1,1,1/3)
            output=root/'output'/'checked.musicxml'
            export(root,output)
            report=analyze_musicxml(output)
            second=report['parts'][0]['measures'][1]['events'][0]
            self.assertEqual(second['duration'],1)
            self.assertEqual(second['pitch']['step'],'G')

    def test_parallel_notes_do_not_crash_pitch_sort(self):
        with tempfile.TemporaryDirectory() as name:
            root=Path(name);(root/'output').mkdir()
            (root/'output'/'piano_only_merged.musicxml').write_text(XML)
            update(root,0,1,1,0,1)
            out=root/'output'/'checked.musicxml'
            export(root,out)
            events=analyze_musicxml(out)['parts'][0]['measures'][0]['events']
            self.assertEqual(len([e for e in events if not e['rest']]),2)

if __name__=='__main__':unittest.main()
