import json
import tempfile
import unittest
from pathlib import Path
from PIL import Image
from export_layout import compose_selected_rows, verified_export_systems


class OriginalRowsTests(unittest.TestCase):
    def test_recovers_original_rows_only_if_export_matches_exactly(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)
            (p/'images').mkdir()
            (p/'output').mkdir()
            Image.new('RGB',(1000,1000),'white').save(p/'images'/'one.png')
            state={'files':[{'file':'one.png'}],
                   'selections':{'one.png':[[.05,.25],[.30,.50]]}}
            (p/'selections.json').write_text(json.dumps(state))
            images, rows=compose_selected_rows(p)
            self.assertEqual(len(rows),2)
            self.assertEqual(len(images),1)
            images[0].save(p/'output'/'score_001.png')
            self.assertEqual(verified_export_systems(p),rows)
            Image.new('RGB',(1654,2339),'black').save(p/'output'/'score_001.png')
            self.assertEqual(verified_export_systems(p),[])


if __name__ == '__main__':
    unittest.main()
