"""Cross-measure MIDI-to-MusicXML regression checks."""
import tempfile
import unittest
from pathlib import Path
import xml.etree.ElementTree as ET
from midi_timeline import update
from midi_musicxml_export import export
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure><measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure><measure number="3"><note><pitch><step>A</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class CrossBarExportTests(unittest.TestCase):
    def fixture(self):
        folder=tempfile.TemporaryDirectory()
        p=Path(folder.name);(p/'output').mkdir()
        (p/'output'/'piano_only_merged.musicxml').write_text(XML)
        return folder,p

    def test_cross_bar_tie_and_existing_note_preservation(self):
        folder,p=self.fixture()
        with folder:
            update(p,0,1,0,3.5,1.5)
            output=p/'output'/'export.musicxml'
            export(p,output)
            root=ET.parse(output).getroot()
            measures=root.findall('.//part/measure')
            first=[n for n in measures[0].findall('note') if n.findtext('pitch/step')=='C']
            second=[n for n in measures[1].findall('note') if n.findtext('pitch/step')=='C']
            self.assertEqual(len(first),1)
            self.assertEqual(len(second),1)
            self.assertIn('start',[t.get('type') for t in first[0].findall('tie')])
            self.assertIn('stop',[t.get('type') for t in second[0].findall('tie')])
            self.assertIn('G',[n.findtext('pitch/step') for n in measures[1].findall('note')])
            parsed=analyze_musicxml(output)['parts'][0]['measures']
            self.assertEqual([x['duration'] for x in parsed[2]['events'] if x['pitch']],[1])

    def test_reject_crossing_beyond_score(self):
        folder,p=self.fixture()
        with folder:
            with self.assertRaises(ValueError):update(p,0,3,0,3.5,1.5)

if __name__=='__main__':unittest.main()
