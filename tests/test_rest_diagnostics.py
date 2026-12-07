import unittest
from rest_diagnostics import diagnose

class RestDiagnosisTests(unittest.TestCase):
    def test_implicit_gap_is_not_a_real_rest(self):
        report={'parts':[{'measures':[{'index':28,'number':'28','expected_beats':4,
           'events':[{'note_index':0,'staff':'1','voice':'1','rest':False,'chord':False,'start':0,'end':3.5},
                     {'note_index':1,'staff':'2','voice':'5','rest':False,'chord':False,'start':0,'end':4}]}]}]}
        result=diagnose(report)
        self.assertEqual(result[0]['explicit_rests'],[])
        self.assertEqual(result[0]['implied_gaps'][0]['start'],3.5)
        self.assertEqual(result[0]['implied_gaps'][0]['end'],4)
        self.assertFalse(result[0]['safe_auto_remove'])

if __name__=='__main__':unittest.main()
