"""Multi-bar ties and original notation protection."""
import tempfile
import unittest
from pathlib import Path
from xml.etree import ElementTree as ET
from midi_timeline import update
from midi_musicxml_export import export

BASE='''<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type><notations><slur type="start" number="1"/></notations></note></measure><measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure><measure number="3"><note><pitch><step>A</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class MultibarExportTests(unittest.TestCase):
    def test_three_bar_tie_and_slur_only_on_original_note(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            (p/'output'/'piano_only_merged.musicxml').write_text(BASE)
            update(p,0,1,0,3.5,5.5)
            dest=p/'output'/'three.musicxml'
            export(p,dest)
            measures=ET.parse(dest).getroot().findall('.//part/measure')
            c=[[n for n in m.findall('note') if n.findtext('pitch/step')=='C'] for m in measures]
            self.assertEqual([len(notes) for notes in c],[1,1,1])
            self.assertEqual([[x.get('type') for n in notes for x in n.findall('tie')] for notes in c],
                             [['start'],['stop','start'],['stop']])
            self.assertEqual([len(m.findall('.//slur')) for m in measures],[1,0,0])
            self.assertIn('G',[n.findtext('pitch/step') for n in measures[1].findall('note')])
            self.assertIn('A',[n.findtext('pitch/step') for n in measures[2].findall('note')])
    def test_existing_tie_in_affected_measure_is_preserved(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            xml=BASE.replace('<type>quarter</type></note></measure><measure number="3">',
                             '<type>quarter</type><tie type="start"/></note></measure><measure number="3">')
            (p/'output'/'piano_only_merged.musicxml').write_text(xml)
            update(p,0,1,0,3.5,1.5)
            dest=p/'output'/'preserved.musicxml'
            export(p,dest)
            measures=ET.parse(dest).getroot().findall('.//part/measure')
            original_g=[n for n in measures[1].findall('note') if n.findtext('pitch/step')=='G']
            self.assertEqual(len(original_g),1)
            self.assertEqual([t.get('type') for t in original_g[0].findall('tie')],['start'])

    def test_edit_existing_tied_note_is_still_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            xml=BASE.replace('<type>quarter</type></note></measure><measure number="3">',
                             '<type>quarter</type><tie type="start"/></note></measure><measure number="3">')
            (p/'output'/'piano_only_merged.musicxml').write_text(xml)
            update(p,0,2,0,0,2)
            dest=p/'output'/'blocked.musicxml'
            with self.assertRaisesRegex(ValueError,'延音鏈'):
                export(p,dest)
            self.assertFalse(dest.exists())

if __name__=='__main__':unittest.main()
