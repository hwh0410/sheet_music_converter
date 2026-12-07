"""Page isolation regression test: failure on page 1 must not block page 2."""
import unittest
from unittest.mock import patch
from pathlib import Path
import tempfile
import json
from app import editor_api


class PageIsolationTests(unittest.TestCase):
    def test_failed_first_page_keeps_second_page(self):
        with tempfile.TemporaryDirectory() as temp:
            p = Path(temp)
            folder = p / 'output' / 'homr_batch_input'
            folder.mkdir(parents=True)
            (folder / 'score_001.musicxml').write_text('<score/>')
            (folder / 'score_002.musicxml').write_text('<score/>')
            (p / 'output' / 'piano_only_merged.musicxml').write_text('<score/>')
            pages = [p / 'output' / 'score_001.png', p / 'output' / 'score_002.png']
            for image in pages: image.write_bytes(b'test png placeholder')
            def analyzer(path):
                length = 4 if Path(path).name == 'piano_only_merged.musicxml' else 2
                return {'parts': [{'measures': [{}] * length}]}
            def detector(path, count):
                if path == pages[0]:
                    return {'ok': False, 'detected': 1, 'reason': 'first page mismatch', 'boxes': []}
                return {'ok': True, 'detected': 2, 'reason': '', 'boxes': [(10, 20, 30, 40), (30, 20, 50, 40)]}
            with patch('editor_plugin.analyze_musicxml', side_effect=analyzer), \
                 patch('editor_plugin.validated_page_boxes', side_effect=detector):
                result = editor_api.strict_measure_locations(p)
            self.assertTrue(result['ok'])
            self.assertFalse(result['all_pages_ok'])
            self.assertEqual([x['index'] for x in result['locations']], [3, 4])
            self.assertFalse(result['pages'][0]['ok'])
            self.assertTrue(result['pages'][1]['ok'])
            self.assertEqual(result['expected_total'], 4)


if __name__ == '__main__':
    unittest.main()
