import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

class PianoRollGesturesTests(unittest.TestCase):
    def test_blank_drag_and_note_drag_coexist(self):
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        self.assertIn('if(onNote)return; // Drag a note to edit',js)
        self.assertIn("chart.addEventListener('pointerdown'",js)
        self.assertIn("bar.addEventListener('pointerdown'",js)
        self.assertIn("viewport.scrollTop+=dy",js)
    def test_double_click_adds_quarter_note(self):
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        self.assertIn("chart.addEventListener('dblclick'",js)
        self.assertIn("closest?.('[data-midi-id]')",js)
        self.assertIn("operation:'add',pitch,start:String(start),duration:'1',staff",js)
        self.assertIn('/midi-first/note',js)
    def test_d_deletes_selected_note_but_not_when_typing(self):
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        self.assertIn("event.key.toLowerCase()!=='d'",js)
        self.assertIn("['INPUT','TEXTAREA','SELECT']",js)
        self.assertIn("editMidiNote('delete')",js)
    def test_click_does_not_destroy_double_click_target(self):
        js=(ROOT/'static/rhythm.js').read_text('utf8')
        fragment=js[js.index('const end=e=>{',js.index('// Drag over empty grid space')):js.index('const cancel=()=>',js.index('// Drag over empty grid space'))]
        self.assertIn('if(!didDrag)return;',fragment)
        self.assertLess(fragment.index('if(!didDrag)return;'),fragment.index('drawMeasure();'))
        self.assertIn("chart.addEventListener('dblclick'",js)

    def test_toggle_is_hidden_only_in_edit_mode(self):
        css=(ROOT/'static/rhythm-editorial.css').read_text('utf8')
        self.assertIn('.midi-check:has(#midimarqueemode){display:none!important}',css)
