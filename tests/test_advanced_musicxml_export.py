import tempfile
import unittest
from pathlib import Path
from midi_timeline import update
from midi_musicxml_export import export
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class AdvancedExportTests(unittest.TestCase):
    def run_export(self,start,duration):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(XML)
            update(p,0,1,1,start,duration)
            out=p/'output'/'export.musicxml'
            info=export(p,out)
            events=analyze_musicxml(out)['parts'][0]['measures'][0]['events']
            return info,events,out.read_text()
    def test_compound_duration_creates_tie(self):
        info,events,xml=self.run_export(1,1.25)
        self.assertEqual(len(events),3)
        self.assertTrue(any(e['tie_start'] for e in events))
        self.assertTrue(any(e['tie_stop'] for e in events))
        self.assertEqual(info['measures'][0]['voices'],1)
    def test_triplet_duration_increases_divisions(self):
        info,events,xml=self.run_export(1,1/3)
        self.assertGreaterEqual(info['measures'][0]['divisions'],24)
        self.assertIn('time-modification',xml)
        self.assertTrue(any(abs(e['duration']-1/3)<0.00001 for e in events))
    def test_overlap_needs_two_voices(self):
        info,events,xml=self.run_export(.5,1)
        self.assertEqual(info['measures'][0]['voices'],2)

if __name__=='__main__':unittest.main()
