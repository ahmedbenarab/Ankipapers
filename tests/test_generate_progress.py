"""generate_cards reports every card it handles, for the loading wheel.

Needs Anki's own Python (it opens a real collection):
    "$HOME/Library/Application Support/AnkiProgramFiles/.venv/bin/python" -m unittest tests.test_generate_progress
"""
import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import core.card_manager as cm  # noqa: E402
from core.paper import Paper  # noqa: E402

try:
    from anki.collection import Collection  # noqa: E402
except Exception:  # plain python3, not Anki's
    Collection = None


@unittest.skipIf(Collection is None, "needs Anki's Python")
class GenerateProgress(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.col = Collection(str(pathlib.Path(self.tmp.name) / "c.anki2"))

    def tearDown(self):
        self.col.close()
        self.tmp.cleanup()

    def run_paper(self, content):
        paper = Paper(title="P", content=content, deck_name="P")
        seen = []
        counts = cm.generate_cards(paper, self.col, progress=lambda d, t: seen.append((d, t)))
        return paper, counts, seen

    def test_counts_up_to_the_total(self):
        paper, counts, seen = self.run_paper("A >> 1\nB >> 2\nplain text\nC >> 3")
        self.assertEqual(counts, (3, 0, 0))
        self.assertEqual(seen, [(0, 3), (1, 3), (2, 3), (3, 3)])
        # Cards already in Anki are counted too.
        seen.clear()
        cm.generate_cards(paper, self.col, progress=lambda d, t: seen.append((d, t)))
        self.assertEqual(seen[-1], (3, 3))

    def test_a_paper_without_cards(self):
        self.assertEqual(self.run_paper("just text")[2], [(0, 0)])

    def test_same_number_clozes_share_a_card(self):
        # What the toolbar's = and + cloze buttons write.
        paper, _counts, _seen = self.run_paper("{{c1::a}} and {{c1::b}}\n{{c1::a}} and {{c2::b}}")
        self.assertEqual([len(self.col.get_note(r.anki_note_id).cards()) for r in paper.card_refs], [1, 2])


if __name__ == "__main__":
    unittest.main()
