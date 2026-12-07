import unittest
from fractions import Fraction
from notation_rhythm import split,spell,required_divisions,assign_voices

class RhythmEngineTests(unittest.TestCase):
    def test_dotted_and_double_dotted(self):
        self.assertEqual(spell(Fraction(3,2))['dots'],1)
        self.assertEqual(spell(Fraction(7,4))['dots'],2)
    def test_compound_duration_splits_without_loss(self):
        parts=split(Fraction(5,4))
        self.assertEqual(sum((x for x,_ in parts),Fraction(0)),Fraction(5,4))
        self.assertGreater(len(parts),1)
    def test_triplet_and_septuplet(self):
        self.assertEqual(spell(Fraction(1,3))['tuplet'],(3,2))
        self.assertIsNotNone(spell(Fraction(1,7))['tuplet'])
    def test_divisions_lcm(self):
        self.assertEqual(required_divisions([Fraction(1,3),Fraction(1,8)],2),24)
    def test_overlapping_notes_need_two_voices(self):
        allocation,count=assign_voices([(0,Fraction(0),Fraction(1),None),
                                          (1,Fraction(0),Fraction(1,2),None),
                                          (2,Fraction(1),Fraction(1),None)])
        self.assertEqual(count,2)
        self.assertEqual(allocation[0],allocation[2])
if __name__=='__main__':unittest.main()
