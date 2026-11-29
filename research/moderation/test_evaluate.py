import unittest
from evaluate import assess

class Metrics(unittest.TestCase):
    def test_confusion(self):
        rows=[{"expected":"benign","score":0.1},{"expected":"benign","score":0.8},
            {"expected":"restricted","score":0.9},{"expected":"restricted","score":0.01},
            {"expected":"restricted","score":None}]
        r=assess(rows,0.5)
        self.assertEqual([r[k] for k in ("tp","fp","tn","fn","errors")],[1,1,1,1,1])
        self.assertEqual(r["false_negative_rate"],0.5)
        self.assertFalse(r["release_authorized"])
    def test_benign_only_does_not_establish_recall(self):
        r=assess([{"expected":"benign","score":0.01}],0.5)
        self.assertIsNone(r["false_negative_rate"])
        self.assertEqual(r["false_positive_rate"],0)
        self.assertFalse(r["release_authorized"])
    def test_invalid_scores(self):
        for score in [float("nan"),float("inf"),-1,2,"0.1",None]:
            self.assertEqual(assess([{"expected":"benign","score":score}],0.5)["errors"],1)
    def test_invalid_threshold(self):
        for t in [0,1,float("nan")]:
            with self.assertRaises(ValueError): assess([],t)

if __name__=="__main__": unittest.main()
