import tempfile
import unittest
from pathlib import Path
from xml.etree import ElementTree as ET
from musicxml_operations import apply_operation

PREFIX='<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'
SUFFIX='</measure></part></score-partwise>'
def note(step,chord=False,slur=None):
    return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type>'+('<notations><slur number="1" type="'+slur+'"/></notations>' if slur else '')+'</note>'

class EditorUsabilityTests(unittest.TestCase):
    def edit(self,xml,index,operation):
        with tempfile.TemporaryDirectory() as d:
            source=Path(d)/'source.xml';dest=Path(d)/'edited.xml'
            source.write_text(PREFIX+xml+SUFFIX)
            apply_operation(source,dest,0,1,index,operation=operation)
            return ET.parse(dest).getroot()
    def test_delete_secondary_chord_tone_preserves_anchor(self):
        root=self.edit(note('C')+note('E',True)+note('G',True),1,'delete')
        notes=root.findall('.//part/measure/note')
        self.assertEqual([n.findtext('pitch/step') for n in notes],['C','G'])
        self.assertIsNotNone(notes[1].find('chord'))
    def test_delete_chord_anchor_promotes_next_tone(self):
        root=self.edit(note('C')+note('E',True),0,'delete')
        notes=root.findall('.//part/measure/note')
        self.assertEqual(len(notes),1)
        self.assertEqual(notes[0].findtext('pitch/step'),'E')
        self.assertIsNone(notes[0].find('chord'))
    def test_unpaired_slur_start_removal(self):
        root=self.edit(note('C',slur='start'),0,'remove_slur_start')
        self.assertIsNone(root.find('.//slur'))
    def test_protect_valid_slur_pair(self):
        with tempfile.TemporaryDirectory() as d:
            source=Path(d)/'in.xml';dest=Path(d)/'out.xml'
            source.write_text(PREFIX+note('C',slur='start')+note('D',slur='stop')+SUFFIX)
            with self.assertRaisesRegex(ValueError,'終點'):
                apply_operation(source,dest,0,1,0,operation='remove_slur_start')
            self.assertFalse(dest.exists())
