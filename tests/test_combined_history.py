import tempfile
import unittest
from pathlib import Path
from edit_history import before_edit,change_history

class CombinedHistoryTests(unittest.TestCase):
    def test_midi_is_restored(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            midi=root/'midi_note_overrides.json'
            before_edit(root)
            midi.write_text('one')
            before_edit(root)
            midi.write_text('two')
            change_history(root,'undo')
            self.assertEqual(midi.read_text(),'one')
            change_history(root,'undo')
            self.assertFalse(midi.exists())
            change_history(root,'redo')
            self.assertEqual(midi.read_text(),'one')
