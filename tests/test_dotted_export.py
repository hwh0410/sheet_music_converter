import tempfile
import unittest
from pathlib import Path
import xml.etree.ElementTree as ET
from midi_timeline import update
from midi_musicxml_export import export
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>12</duration><type>quarter</type><dot/></note><note><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class DottedExportTests(unittest.TestCase):
    def test_preserve_dotted_original_when_other_note_moves(self):
        with tempfile.TemporaryDirectory() as folder:
            p=Path(folder);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            update(p,0,1,1,2,.5)
            path=p/'output'/'export.musicxml'
            export(p,path)
            notes=ET.parse(path).getroot().findall('.//measure/note')
            self.assertEqual(notes[0].findtext('duration'),'12')
            self.assertIsNotNone(notes[0].find('dot'))
            parsed=analyze_musicxml(path)['parts'][0]['measures'][0]['events']
            self.assertEqual(parsed[0]['duration'],1.5)
            self.assertEqual(parsed[1]['start'],2)
    def test_changed_dotted_duration_is_written_with_dot(self):
        with tempfile.TemporaryDirectory() as folder:
            p=Path(folder);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            update(p,0,1,1,2,1.5)
            path=p/'output'/'export.musicxml'
            export(p,path)
            notes=ET.parse(path).getroot().findall('.//measure/note')
            self.assertEqual(notes[1].findtext('type'),'quarter')
            self.assertIsNotNone(notes[1].find('dot'))
            self.assertEqual(notes[1].findtext('duration'),'12')

if __name__=='__main__':unittest.main()
