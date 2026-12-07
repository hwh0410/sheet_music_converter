import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

class TieAutoPublishWiringTests(unittest.TestCase):
    def test_tie_calls_validation_and_commit(self):
        code=(ROOT/'static/rhythm.js').read_text('utf8')
        section=code[code.index('async function tieForwardDraft()'):code.index("get('midifirsttie').addEventListener")]
        self.assertIn('/midi-first/tie',section)
        self.assertIn('/midi-first/commit',section)
        self.assertLess(section.index('/midi-first/tie'),section.index('/midi-first/commit'))
        self.assertIn('await refreshAfterEdit(',section)
        self.assertIn('Tie 草稿已保留',section)
        self.assertIn('tieWriting=false',section)
