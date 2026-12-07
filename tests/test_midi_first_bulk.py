import tempfile
import unittest
from pathlib import Path
from midi_first import edit_event, bulk_adjust, get_measure

XML='<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>12</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>12</duration></note><note><pitch><step>D</step><octave>4</octave></pitch><duration>12</duration></note></measure></part></score-partwise>'

class BulkTests(unittest.TestCase):
    def make(self,root):
        p=Path(root);(p/'output').mkdir()
        (p/'output'/'piano_only_merged.musicxml').write_text(XML)
        return p

    def test_fraction_and_atomicity(self):
        with tempfile.TemporaryDirectory() as root:
            p=self.make(root)
            result=bulk_adjust(p,0,1,['0','1'],'1/3','1/3')
            self.assertEqual([n['start'] for n in result['notes']],['1/3','4/3'])
            self.assertEqual([n['duration'] for n in result['notes']],['4/3','4/3'])
            with self.assertRaisesRegex(ValueError,'整批'):
                bulk_adjust(p,0,1,['0','1'],'-1','0')
            self.assertEqual(get_measure(p,0,1)['notes'],result['notes'])

    def test_single_note_fraction(self):
        with tempfile.TemporaryDirectory() as root:
            p=self.make(root)
            result=edit_event(p,0,1,'update','0',start='1/3',duration='2/3')
            self.assertEqual((result['notes'][0]['start'],result['notes'][0]['duration']),('1/3','2/3'))

    def test_invalid_selection_is_rejected(self):
        with tempfile.TemporaryDirectory() as root:
            p=self.make(root)
            with self.assertRaisesRegex(ValueError,'重新框選'):
                bulk_adjust(p,0,1,['0','bad'],'0.5','0')
            self.assertFalse((p/'output'/'midi_first_drafts.json').exists())
