import unittest
from unittest.mock import patch
from pathlib import Path
from measure_locator import validated_page_boxes


class MeasureLocatorTests(unittest.TestCase):
    def test_mismatch_is_never_published(self):
        with patch('measure_locator.detect_measure_boxes', return_value={
            'boxes': [(1, 2, 3, 4), (4, 2, 7, 4)]}):
            result = validated_page_boxes(Path('unused.png'), 3)
        self.assertFalse(result['ok'])
        self.assertEqual(result['boxes'], [])
        self.assertEqual(result['expected'], 3)
        self.assertEqual(result['detected'], 2)

    def test_equal_count_is_accepted(self):
        boxes = [(1, 2, 3, 4), (4, 2, 7, 4)]
        # Different detector runs return separate but geometrically identical results.
        with patch('measure_locator.detect_measure_boxes',
                   side_effect=lambda _path, **kwargs: {'boxes': list(boxes)}):
            result = validated_page_boxes(Path('unused.png'), 2)
        self.assertTrue(result['ok'])
        self.assertEqual(result['boxes'], boxes)

    def test_same_count_but_conflicting_coordinates_is_rejected(self):
        # A matching count alone does not prove the correct measures were found.
        count = [0]
        def inconsistent(_path, **kwargs):
            count[0] += 1
            offset = count[0] * 100
            return {'boxes': [(offset, 2, offset + 60, 40)]}
        with patch('measure_locator.detect_measure_boxes', side_effect=inconsistent):
            result = validated_page_boxes(Path('unused.png'), 1)
        self.assertFalse(result['ok'])
        self.assertEqual(result['boxes'], [])
        self.assertEqual(len(result['attempts']), 8)


if __name__ == '__main__':
    unittest.main()
