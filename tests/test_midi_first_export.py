import tempfile
import unittest
from pathlib import Path
from midi_first import set_meter
from midi_first_export import build
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration></note><note><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration></note></measure><measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration></note></measure></part></score-partwise>'''

class MidiFirstExportTests(unittest.TestCase):
    def test_meter_isolated_and_sounding_notes_survive(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            set_meter(p,0,1,9,8)
            dest=p/'output'/'draft_output.musicxml'
            build(p,0,1,dest)
            result=analyze_musicxml(dest)
            self.assertEqual(result['parts'][0]['measures'][0]['time_signature'],'9/8')
            self.assertEqual(result['parts'][0]['measures'][1]['time_signature'],'4/4')
            notes=[e for e in result['parts'][0]['measures'][0]['events'] if not e['rest']]
            self.assertEqual(len(notes),2)
            self.assertEqual(sorted(e['pitch']['step'] for e in notes),['C','E'])
            self.assertEqual((p/'output'/'piano_only_merged.musicxml').read_text(),XML)
    def test_overhanging_notes_block_export(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            set_meter(p,0,1,1,4)
            with self.assertRaisesRegex(ValueError,'超出'):
                build(p,0,1,p/'output'/'blocked.musicxml')
            self.assertFalse((p/'output'/'blocked.musicxml').exists())
