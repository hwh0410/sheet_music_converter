"""Regression tests for the read-only MusicXML timeline analyzer."""
import tempfile
import unittest
from pathlib import Path

from musicxml_timeline import analyze_musicxml


def score(measure):
    return f'''<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>{measure}</measure></part></score-partwise>'''


def note(duration, *, voice=1, staff=1, tie='', slur='', chord=False):
    return (f'<note>{"<chord/>" if chord else ""}<pitch><step>C</step><octave>4</octave></pitch>'
            f'<duration>{duration}</duration><voice>{voice}</voice><type>quarter</type><staff>{staff}</staff>'
            f'{"<tie type=\"start\"/>" if tie else ""}'
            f'{"<notations><slur type=\"start\"/></notations>" if slur else ""}</note>')


class TimelineTests(unittest.TestCase):
    def parse(self, xml):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / 'score.musicxml'
            p.write_text(xml, encoding='utf8')
            return analyze_musicxml(p)

    def test_two_correct_voices(self):
        n = ''.join(note(2) for _ in range(4))
        bass = ''.join(note(2, voice=5, staff=2) for _ in range(4))
        r = self.parse(score(n + '<backup><duration>8</duration></backup>' + bass))
        self.assertEqual(r['summary']['issue_count'], 0)
        self.assertEqual(r['parts'][0]['measures'][0]['furthest_beat'], 4)

    def test_cursor_overflow_even_when_voice_sums_are_four(self):
        # Every staff sums to four beats, but the interleaved backup is wrong.
        n = (note(4) + '<backup><duration>4</duration></backup>'
             + note(4, voice=5, staff=2) + '<backup><duration>2</duration></backup>'
             + note(4) + note(4, voice=5, staff=2))
        r = self.parse(score(n))
        m = r['parts'][0]['measures'][0]
        self.assertEqual([v['duration_sum'] for v in m['voices']], [4, 4])
        self.assertEqual(m['furthest_beat'], 5)
        self.assertIn('cursor_overflow', {i['type'] for i in m['issues']})

    def test_short_voice(self):
        r = self.parse(score(note(4) + note(3)))
        self.assertIn('voice_duration_short', {i['type'] for i in r['issues']})

    def test_tie_is_distinct_from_slur_and_chord_does_not_add_beats(self):
        r = self.parse(score(note(8, tie='start', slur='start') + note(8, chord=True)))
        m = r['parts'][0]['measures'][0]
        self.assertEqual(m['voices'][0]['duration_sum'], 4)
        self.assertTrue(m['events'][0]['tie_start'])
        self.assertEqual(m['events'][0]['slur'], ['start'])
        self.assertFalse(m['events'][1]['tie_start'])
        self.assertEqual(m['events'][0]['start'], m['events'][1]['start'])


if __name__ == '__main__':
    unittest.main()
