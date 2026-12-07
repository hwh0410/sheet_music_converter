import tempfile
import unittest
from pathlib import Path
from midi_timeline import update
from editor_export_diagnostics import diagnose

XML='''<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure><measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class ExportDiagnosticsTests(unittest.TestCase):
    def test_safe_cross_measure_note_is_ready(self):
        with tempfile.TemporaryDirectory() as name:
            p=Path(name);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            update(p,0,1,0,3.5,1.5)
            result=diagnose(p)
            self.assertTrue(result['ready'],result)
            self.assertEqual(result['affected_measures'],2)

    def test_existing_tie_flags_affected_measure(self):
        with tempfile.TemporaryDirectory() as name:
            p=Path(name);(p/'output').mkdir()
            source=XML.replace('<step>G</step><octave>4</octave></pitch><duration>8</duration>',
                               '<step>G</step><octave>4</octave></pitch><duration>8</duration><tie type="start"/>')
            (p/'output'/'piano_only_merged.musicxml').write_text(source)
            update(p,0,1,0,3.5,1.5)
            result=diagnose(p)
            self.assertTrue(result['ready'])
            self.assertTrue(any('Tie' in x['message'] and x['severity']=='warning' for x in result['checks']))

if __name__=='__main__':unittest.main()
