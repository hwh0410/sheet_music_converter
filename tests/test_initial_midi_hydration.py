import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

class InitialMidiHydrationTests(unittest.TestCase):
    def test_editor_stage_hydrates_piano_roll(self):
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        self.assertIn("if(button.dataset.editorStage==='edit' && report)",js)
        self.assertIn("drawMeasure();\n        loadMidiDraftForMeasure();",js)

    def test_initial_loading_hydrates_after_last_draw(self):
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        load=js[js.index('async function loadReport()'):js.index('async function refreshAfterEdit')]
        self.assertIn("drawMeasure();\n      // The reference/diagnostic loads redraw the roll",load)
        self.assertIn("await loadMidiDraftForMeasure();",load)

    def test_staff_filter_restores_draft_ids(self):
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        self.assertIn("staffFilter=e.target.value;drawMeasure();loadMidiDraftForMeasure();",js)
