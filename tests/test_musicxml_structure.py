import tempfile
import unittest
from pathlib import Path
from musicxml_structure import validate

HEADER='<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1">'
FOOTER='</part></score-partwise>'

def note(tie='',tied='',slur=''):
    return '<note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration>'+tie+('<notations>'+tied+slur+'</notations>' if tied or slur else '')+'</note>'

def tie(kind):
    return f'<tie type="{kind}"/>',f'<tied type="{kind}"/>'

class StructureTests(unittest.TestCase):
    def check(self,body):
        with tempfile.TemporaryDirectory() as d:
            file=Path(d)/'test.musicxml'
            file.write_text(HEADER+body+FOOTER)
            return validate(file)
    def test_valid_multibar_tie(self):
        start,tied_start=tie('start')
        stop,tied_stop=tie('stop')
        result=self.check('<measure number="1">'+note(start,tied_start)+'</measure><measure number="2">'+note(stop,tied_stop)+'</measure>')
        self.assertTrue(result['valid'],result)
    def test_orphan_tie_stop(self):
        stop,tied=tie('stop')
        result=self.check('<measure number="1">'+note(stop,tied)+'</measure>')
        self.assertIn('orphan_tie_stop',[x['type'] for x in result['issues']])
    def test_tie_notation_mismatch(self):
        result=self.check('<measure number="1">'+note('<tie type="start"/>')+'</measure>')
        self.assertIn('tie_mismatch',[x['type'] for x in result['issues']])
    def test_unclosed_slur(self):
        result=self.check('<measure number="1">'+note(slur='<slur number="1" type="start"/>')+'</measure>')
        self.assertIn('unclosed_slur',[x['type'] for x in result['issues']])
    def test_valid_slur_pair(self):
        result=self.check('<measure number="1">'+note(slur='<slur number="1" type="start"/>')+note(slur='<slur number="1" type="stop"/>')+'</measure>')
        self.assertTrue(result['valid'],result)
