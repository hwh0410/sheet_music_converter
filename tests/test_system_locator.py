import unittest
from pathlib import Path
from unittest.mock import patch
import tempfile
from system_locator import system_measure_counts, locate_systems


def xml_with_break():
    return """<score-partwise><part id="P1">
    <measure number="1"/><measure number="2"/>
    <measure number="3"><print new-system="yes"/></measure>
    <measure number="4"/></part></score-partwise>"""


class SystemLocationTests(unittest.TestCase):
    def test_musicxml_system_boundaries(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'page.musicxml'
            p.write_text(xml_with_break())
            self.assertEqual(system_measure_counts(p),[2,2])

    def test_second_system_survives_first_failure(self):
        with tempfile.TemporaryDirectory() as d:
            xml=Path(d)/'page.musicxml'
            xml.write_text(xml_with_break())
            image=Path(d)/'page.png'
            image.write_bytes(b'fake')
            regions=[[0,0,500,100],[0,101,500,201]]
            okboxes=[(4,3,20,70),(20,3,45,70)]
            first={'ok':False,'boxes':[],'reason':'barline mismatch'}
            second={'ok':True,'boxes':okboxes,'reason':''}
            import numpy as np
            with patch('system_locator.detect_system_regions',return_value=regions),\
                 patch('system_locator.cv2.imread',return_value=np.zeros((220,500),dtype='uint8')),\
                 patch('system_locator.cv2.imwrite',return_value=True),\
                 patch('system_locator.validated_page_boxes',side_effect=[first,second]):
                result=locate_systems(image,xml,4)
            self.assertTrue(result['ok'])
            self.assertFalse(result['systems'][0]['ok'])
            self.assertTrue(result['systems'][1]['ok'])
            self.assertEqual(result['systems'][1]['boxes'][0],[4,104,20,171])

    def test_no_break_data_cannot_map_multiple_rows(self):
        with tempfile.TemporaryDirectory() as d:
            xml=Path(d)/'page.musicxml'
            xml.write_text('<score-partwise><part id="P1"><measure/><measure/></part></score-partwise>')
            with patch('system_locator.detect_system_regions',return_value=[[0,0,100,80],[0,80,100,160]]):
                result=locate_systems(Path(d)/'page.png',xml,2)
            self.assertFalse(result['ok'])


if __name__=='__main__':
    unittest.main()
