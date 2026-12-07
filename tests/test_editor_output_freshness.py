import tempfile
import unittest
from pathlib import Path
from midi_timeline import update
from edit_history import read

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class EditorOutputFreshnessTests(unittest.TestCase):
    def test_noop_does_not_add_history(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            update(p,0,1,0,0,1)
            self.assertEqual(len(read(p/'output')['undo']),0)
            self.assertFalse((p/'output'/'midi_note_overrides.json').exists())
    def test_real_edit_invalidates_previous_export(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            stale=p/'output'/'piano_only_midi_export.musicxml'
            stale.write_text('stale')
            update(p,0,1,0,1,1)
            self.assertFalse(stale.exists())
            self.assertEqual(len(read(p/'output')['undo']),1)

if __name__=='__main__':unittest.main()
