import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

class EditorViewportTests(unittest.TestCase):
    def test_editing_inspector_stays_adjacent_to_roll(self):
        css=(ROOT/'static/rhythm.css').read_text('utf8')
        self.assertIn('grid-template-columns:minmax(0,1fr) minmax(290px,360px)',css)
        self.assertIn('position:sticky;top:8px',css)
        self.assertIn('.rhythm-roll-panel .rhythm-scroll',css)

    def test_marquee_autoscroll_and_cleanup(self):
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        self.assertIn("const viewport=get('rhythmroll')",js)
        self.assertIn('viewport.scrollTop+=dy',js)
        self.assertIn('viewport.scrollLeft+=dx',js)
        self.assertIn('cancelAnimationFrame(scrollFrame)',js)
        self.assertIn("chart.setPointerCapture(ev.pointerId)",js)
