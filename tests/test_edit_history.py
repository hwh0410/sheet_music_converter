import tempfile
import unittest
from pathlib import Path
from edit_history import before_edit,change_history,read

class EditHistoryTests(unittest.TestCase):
    def test_undo_redo_persisted(self):
        with tempfile.TemporaryDirectory() as d:
            folder=Path(d);edited=folder/'piano_only_edited.musicxml'
            before_edit(folder)
            edited.write_text('<score>first</score>')
            before_edit(folder)
            edited.write_text('<score>second</score>')
            change_history(folder,'undo')
            self.assertEqual(edited.read_text(),'<score>first</score>')
            change_history(folder,'undo')
            self.assertFalse(edited.exists())
            change_history(folder,'redo')
            self.assertEqual(edited.read_text(),'<score>first</score>')
            self.assertTrue(read(folder)['redo'])

if __name__=='__main__':unittest.main()
