"""Keep the guided editor workflow and help accessible in the rendered page."""
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

class EditorWorkflowUITests(unittest.TestCase):
    def test_three_stages_and_help_dialog_are_wired(self):
        html=(ROOT/'templates/index.html').read_text('utf8')
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        css=(ROOT/'static/rhythm.css').read_text('utf8')
        for stage in ('review','edit','export'):
            self.assertIn('data-editor-stage="'+stage+'"',html)
            self.assertIn('data-editor-stage',js)
        for element in ('editorhelpdialog','editorhelpopen','editorhelpclose','editorstagehint'):
            self.assertIn('id="'+element+'"',html)
            self.assertIn("get('"+element+"')",js)
        self.assertIn('[data-editor-stage="review"]',css)
        self.assertIn('[data-editor-stage="edit"]',css)
        self.assertIn('[data-editor-stage="export"]',css)
    def test_export_actions_retained(self):
        html=(ROOT/'templates/index.html').read_text('utf8')
        for control in ('exportmidixml','midixmldownload','editdownload','exportdiagnosticsrefresh','editundo','editredo'):
            self.assertIn('id="'+control+'"',html)
