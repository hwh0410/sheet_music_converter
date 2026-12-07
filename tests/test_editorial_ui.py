import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

class EditorialUiTests(unittest.TestCase):
    def test_editorial_stylesheet_is_loaded_after_original(self):
        html=(ROOT/'templates/index.html').read_text('utf8')
        self.assertLess(html.index('href="/static/rhythm.css"'),html.index('href="/static/rhythm-editorial.css?v='))
        css=(ROOT/'static/rhythm-editorial.css').read_text('utf8')
        self.assertIn('grid-template-columns:172px minmax(0,1fr)',css)
        self.assertIn('position:static;max-height:none',css)
        self.assertIn('box-shadow:none',css)

    def test_toolbar_is_driven_by_existing_actions(self):
        html=(ROOT/'templates/index.html').read_text('utf8')
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        for ident in ('midiquickselect','midiquicktie','midiquickcount'):
            self.assertIn('id="'+ident+'"',html)
            self.assertIn("get('"+ident+"')",js)
        self.assertIn("get('midifirsttie').click()",js)
        self.assertIn("marqueeControl.dispatchEvent(new Event('change'",js)
        self.assertIn("notesFields.insertBefore(field,notesFields.firstChild)",js)
