import tempfile
import unittest
from pathlib import Path
import xml.etree.ElementTree as ET
from midi_timeline import update
from midi_musicxml_export import export
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class TupletNotationTests(unittest.TestCase):
    def test_tuplet_has_both_open_and_close(self):
        with tempfile.TemporaryDirectory() as directory:
            project=Path(directory);(project/'output').mkdir()
            (project/'output'/'piano_only_merged.musicxml').write_text(XML)
            update(project,0,1,1,1,1/3)
            exported=project/'output'/'export.musicxml'
            export(project,exported)
            tree=ET.parse(exported)
            kinds=[element.get('type') for element in tree.findall('.//tuplet')]
            self.assertEqual(kinds,['start','stop'])
            events=analyze_musicxml(exported)['parts'][0]['measures'][0]['events']
            self.assertTrue(any(abs(x['duration']-1/3)<0.00001 for x in events))

if __name__=='__main__':unittest.main()
