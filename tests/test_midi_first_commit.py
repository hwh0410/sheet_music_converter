import tempfile
import unittest
from pathlib import Path
from midi_first import edit_event,set_meter,get_measure
from midi_first_commit import commit_measure
from musicxml_timeline import analyze_musicxml

XML='''<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration></note></measure><measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration></note></measure></part></score-partwise>'''

class MidiFirstCommitTests(unittest.TestCase):
    def project(self,folder):
        p=Path(folder);(p/'output').mkdir()
        (p/'output'/'piano_only_merged.musicxml').write_text(XML)
        return p
    def test_crud_and_publish_preserves_other_measure(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.project(d)
            edit_event(p,0,1,'update','0',pitch={'step':'E','octave':4,'alter':0},start='0',duration='1')
            edit_event(p,0,1,'add',pitch={'step':'G','octave':4,'alter':0},start='1',duration='1')
            self.assertEqual(len(get_measure(p,0,1)['notes']),2)
            result=commit_measure(p,0,1)
            self.assertTrue(result['ok'])
            self.assertFalse(get_measure(p,0,1)['draft'])
            score=analyze_musicxml(p/'output'/'piano_only_edited.musicxml')
            notes=[e for e in score['parts'][0]['measures'][0]['events'] if not e['rest']]
            self.assertEqual(sorted(x['pitch']['step'] for x in notes),['E','G'])
            self.assertEqual(score['parts'][0]['measures'][1]['events'][0]['pitch']['step'],'D')
            self.assertEqual((p/'output'/'piano_only_merged.musicxml').read_text(),XML)
    def test_overhang_does_not_modify_edited_score(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.project(d)
            set_meter(p,0,1,1,8)
            with self.assertRaisesRegex(ValueError,'超出'):
                commit_measure(p,0,1)
            self.assertFalse((p/'output'/'piano_only_edited.musicxml').exists())
    def test_delete_last_note_creates_rest(self):
        with tempfile.TemporaryDirectory() as d:
            p=self.project(d)
            edit_event(p,0,1,'delete','0')
            commit_measure(p,0,1)
            result=analyze_musicxml(p/'output'/'piano_only_edited.musicxml')
            self.assertFalse(any(not e['rest'] for e in result['parts'][0]['measures'][0]['events']))
