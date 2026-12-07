import tempfile
import unittest
from pathlib import Path
from xml.etree import ElementTree as ET
from midi_timeline import update
from midi_musicxml_export import export
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class ChordExportTests(unittest.TestCase):
    def test_simultaneous_tones_use_single_voice(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            update(p,0,1,0,0,1.5)
            update(p,0,1,1,0,1.5)
            path=p/'output'/'chord.musicxml'
            data=export(p,path)
            self.assertEqual(data['measures'][0]['voices'],1)
            notes=ET.parse(path).getroot().findall('.//measure/note')
            self.assertEqual(sum(n.find('chord') is not None for n in notes),1)
            events=analyze_musicxml(path)['parts'][0]['measures'][0]['events']
            self.assertEqual(sorted(x['duration'] for x in events),[1.5,1.5])

if __name__=='__main__':unittest.main()
