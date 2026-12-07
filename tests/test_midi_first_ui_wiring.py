import unittest
from pathlib import Path

BASE=Path(__file__).resolve().parents[1]
class MidiFirstUiWiringTests(unittest.TestCase):
    def test_midi_first_controls_and_routes_are_present(self):
        html=(BASE/'templates/index.html').read_text('utf8')
        js=(BASE/'static/rhythm.js').read_text('utf8')
        plugin=(BASE/'editor_plugin.py').read_text('utf8')
        for token in ('midinoteselect','midinotestart','midinoteduration','midinoteadd',
                      'midinoteupdate','midinotedelete','midifirsttie',
                      'midimeternum','midimeterden','midimetersave','midifirstpreview','midifirstcommit'):
            self.assertIn('id="'+token+'"',html)
            self.assertIn("get('"+token+"')",js)
        for api in ('/midi-first/note','/midi-first/tie','/midi-first/meter',
                    '/midi-first/preview','/midi-first/commit'):
            self.assertIn(api,plugin)
        self.assertIn("dataset.editorStage==='edit'",js)
        self.assertIn("operation:'update'",js)
