import tempfile
import unittest
from pathlib import Path
from xml.etree import ElementTree as ET
from midi_timeline import update
from midi_musicxml_export import export
from musicxml_timeline import analyze_musicxml
from notation_rhythm import assign_voices

XML='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class ComplexChordTests(unittest.TestCase):
    def project(self,folder):
        p=Path(folder);(p/'output').mkdir()
        (p/'output'/'piano_only_merged.musicxml').write_text(XML)
        return p

    def test_split_chord_ties_each_pitch_once(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.project(d)
            update(p,0,1,0,0,1.25)
            update(p,0,1,1,0,1.25)
            dest=p/'output'/'split.musicxml'
            info=export(p,dest)
            self.assertEqual(info['measures'][0]['voices'],1)
            notes=ET.parse(dest).getroot().findall('.//measure/note')
            self.assertEqual(len(notes),4)
            self.assertEqual([n.findtext('pitch/step') for n in notes],['C','E','C','E'])
            self.assertEqual([n.find('chord') is not None for n in notes],[False,True,False,True])
            self.assertEqual([[t.get('type') for t in n.findall('tie')] for n in notes],
                             [['start'],['start'],['stop'],['stop']])
            events=analyze_musicxml(dest)['parts'][0]['measures'][0]['events']
            self.assertEqual(sorted(x['start'] for x in events),[0,0,1,1])

    def test_same_onset_different_duration_separate_voices(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.project(d)
            update(p,0,1,0,0,1.5)
            update(p,0,1,1,0,1)
            dest=p/'output'/'different.musicxml'
            info=export(p,dest)
            self.assertEqual(info['measures'][0]['voices'],2)
            events=analyze_musicxml(dest)['parts'][0]['measures'][0]['events']
            self.assertEqual({x['pitch']['step']:x['duration'] for x in events},{'C':1.5,'E':1})
            self.assertEqual(len({x['voice'] for x in events}),2)

    def test_voice_allocation_groups_identical_intervals(self):
        voices,n=assign_voices([(1,0,1,{}),(2,0,1,{}),(3,0,.5,{}),(4,1,.5,{})])
        self.assertEqual(voices[1],voices[2])
        self.assertNotEqual(voices[1],voices[3])
        self.assertEqual(voices[1],voices[4])
        self.assertEqual(n,2)

if __name__=='__main__':unittest.main()
