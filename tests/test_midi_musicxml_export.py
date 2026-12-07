import tempfile
import unittest
from pathlib import Path
from midi_musicxml_export import export
from midi_timeline import update
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note><note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><type>quarter</type></note></measure></part></score-partwise>'''

class MidiExportTests(unittest.TestCase):
    def test_independent_chord_note_is_reimportable(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            original=p/'output'/'piano_only_merged.musicxml'
            original.write_text(XML)
            update(p,0,1,1,1.5,.5)
            dest=p/'output'/'piano_only_midi_export.musicxml'
            export(p,dest)
            events=[e for e in analyze_musicxml(dest)['parts'][0]['measures'][0]['events'] if not e['rest']]
            self.assertEqual([e['start'] for e in events],[0,1.5])
            self.assertEqual([e['duration'] for e in events],[1,.5])
            self.assertEqual(analyze_musicxml(original)['parts'][0]['measures'][0]['events'][1]['start'],0)

if __name__=='__main__':unittest.main()
