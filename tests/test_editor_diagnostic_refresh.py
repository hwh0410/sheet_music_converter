import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
class DiagnosticRefreshWiringTests(unittest.TestCase):
    def test_refreshes_rest_diagnostics_after_mutations(self):
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        start=js.index('async function refreshAfterEdit(')
        end=js.index('async function submitOperation(',start)
        helper=js[start:end]
        self.assertIn('/rest-diagnostics',helper)
        self.assertIn('/midi-timeline',helper)
        self.assertIn('refreshExportDiagnostics()',helper)
        self.assertIn('renderReport()',helper)
        self.assertGreaterEqual(js.count('await refreshAfterEdit('),3)
    def test_warning_rendering_uses_new_rest_diagnostics(self):
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        self.assertIn('restDiagnostics=rests.measures||[]',js)
        self.assertIn('const restInfo=restDiagnostics.find(',js)
