import tempfile
import unittest
from pathlib import Path
from app import editor_api
_measure_location_fingerprint = editor_api.measure_location_fingerprint
_load_measure_location_cache = editor_api.load_measure_location_cache
_save_measure_location_cache = editor_api.save_measure_location_cache


class LocationCacheTests(unittest.TestCase):
    def test_cached_result_and_invalidated_on_file_change(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            image, xml = root/'score.png', root/'score.musicxml'
            image.write_bytes(b'original-image')
            xml.write_text('original-xml')
            key = _measure_location_fingerprint([image, xml])
            cache = root/'cache.json'
            result = {'ok': True, 'locations': [{'index': 1, 'page': 1, 'box': [1,2,3,4]}]}
            _save_measure_location_cache(cache, key, result)
            cached = _load_measure_location_cache(cache, key)
            self.assertTrue(cached['cached'])
            self.assertEqual(cached['locations'], result['locations'])
            image.write_bytes(b'changed-image-with-different-length')
            changed_key = _measure_location_fingerprint([image, xml])
            self.assertNotEqual(changed_key, key)
            self.assertIsNone(_load_measure_location_cache(cache, changed_key))


if __name__ == '__main__':
    unittest.main()
