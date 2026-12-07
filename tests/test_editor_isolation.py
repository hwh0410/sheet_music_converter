"""Editor isolation and optional-plugin smoke tests."""
import os
import subprocess
import sys
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

class EditorIsolationTests(unittest.TestCase):
    def test_editor_route_is_explicitly_registered(self):
        import app
        paths={rule.rule for rule in app.app.url_map.iter_rules()}
        self.assertIn('/api/<pid>/midi-edit',paths)
        self.assertIn('/api/<pid>/export-midi-musicxml',paths)
        self.assertIn('/api/<pid>/homr',paths)

    def test_core_starts_without_loading_editor_plugin(self):
        code=("import sys, app; "
              "routes={r.rule for r in app.app.url_map.iter_rules()}; "
              "assert '/api/<pid>/homr' in routes; "
              "assert '/api/<pid>/midi-edit' not in routes; "
              "assert 'editor_plugin' not in sys.modules; "
              "print('core-only: OK')")
        env=dict(os.environ,PIANO_SCORE_EDITOR_ENABLED='0')
        run=subprocess.run([sys.executable,'-c',code],cwd=ROOT,env=env,
                           capture_output=True,text=True,timeout=20)
        self.assertEqual(run.returncode,0,run.stderr)
        self.assertIn('core-only: OK',run.stdout)

    def test_core_only_ui_hides_editor(self):
        import app
        with app.app.test_request_context('/'):
            from flask import render_template
            html=render_template('index.html',editor_enabled=False)
        self.assertNotIn('static/rhythm.js',html)
        self.assertNotIn('class="rhythm-panel"',html)
        self.assertIn('static/app.js',html)

if __name__=='__main__':unittest.main()
