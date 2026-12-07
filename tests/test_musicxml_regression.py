import tempfile
import unittest
from pathlib import Path
from musicxml_regression import compare

HEAD='<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1">'
NOTE='<note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration></note>'
def make(body):
    return HEAD+body+'</part></score-partwise>'

class RegressionTests(unittest.TestCase):
    def test_added_orphan_tie_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            old=Path(d)/'source.musicxml';new=Path(d)/'output.musicxml'
            source=make('<measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'+NOTE+'</measure>')
            old.write_text(source)
            new.write_text(source.replace('<duration>8</duration></note>','<duration>8</duration><tie type="stop"/><notations><tied type="stop"/></notations></note>'))
            result=compare(old,new)
            self.assertFalse(result['valid'])
            self.assertTrue(result['introduced_notation_issues'])
    def test_identical_source_output_passes(self):
        with tempfile.TemporaryDirectory() as d:
            a=Path(d)/'a.musicxml';b=Path(d)/'b.musicxml'
            a.write_text(make('<measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'+NOTE+'</measure>'))
            b.write_bytes(a.read_bytes())
            self.assertTrue(compare(a,b)['valid'])
