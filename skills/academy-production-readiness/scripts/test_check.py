from check import check, required, optional
import unittest

class Tests(unittest.TestCase):
    def setUp(self):
        self.d=dict(release="demo v1",gates={k:["PASS","fixture 1"] for k in required|optional},scores=[[69,100,70,False],[70,100,70,True],[71,100,70,True]],findings=[])
    def test_complete(self):
        self.assertEqual(check(self.d),[])
    def test_grade(self):
        self.d["scores"][1][-1]=False
        self.assertIn("score 1",check(self.d))
    def test_unknown(self):
        self.d["gates"]["privacy"]=["UNKNOWN","pending"]
        self.assertIn("privacy",check(self.d))
    def test_skip(self):
        self.d["gates"]["curriculum"]=["NA","missing"]
        self.assertIn("curriculum",check(self.d))
    def test_proof(self):
        self.d["gates"]["access"]=["PASS",""]
        self.assertIn("access",check(self.d))
    def test_blocker(self):
        for p in ["P0","P1"]:
            self.d["findings"]=[dict(id="A1",priority=p)]
            self.assertTrue(check(self.d))
    def test_optional(self):
        self.d["gates"]["ai"]=["NA","no AI features"]
        self.assertFalse(check(self.d))
if __name__=="__main__":
    unittest.main()
