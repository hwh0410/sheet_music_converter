import tempfile
import unittest
from pathlib import Path
from musicxml_regression import compare

HEAD='<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'
NOTE='<note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><notations><articulations><staccato/></articulations><slur number="1" type="start"/></notations><lyric><text>La</text></lyric></note>'
END='<note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration><notations><slur number="1" type="stop"/></notations></note></measure></part></score-partwise>'

class MarkingRegressionTests(unittest.TestCase):
    def test_missing_lyric_is_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            a=Path(d)/'a.xml';b=Path(d)/'b.xml'
            a.write_text(HEAD+NOTE+END)
            b.write_text((HEAD+NOTE+END).replace('<lyric><text>La</text></lyric>',''))
            result=compare(a,b,affected_measures={(0,1)})
            self.assertFalse(result['valid'])
            self.assertTrue(any('歌詞' in x for x in result['errors']))
    def test_unchanged_markings_pass(self):
        with tempfile.TemporaryDirectory() as d:
            a=Path(d)/'a.xml';b=Path(d)/'b.xml'
            a.write_text(HEAD+NOTE+END);b.write_bytes(a.read_bytes())
            self.assertTrue(compare(a,b)['valid'])
