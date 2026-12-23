"""The review shown before "Add Cards to Anki": what would change, and nothing changed.

Run with:  python3 -m unittest discover -s tests
The Reviewing tests need Anki's own Python (they open a real collection).
"""
import json
import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import core.card_manager as cm  # noqa: E402
from core.change_review import _ReadOnlyCollection, plain, review_changes  # noqa: E402
from core.paper import Paper  # noqa: E402

try:
    from anki.collection import Collection  # noqa: E402
except Exception:  # plain python3, not Anki's
    Collection = None

DOC = """# Heart
Best drug >> ACE inhibitor
    && lowers mortality
LVEF <> ejection fraction
{{c1::BNP}} rises in {{c2::failure}}
Signs
    + Orthopnea
    + Edema
    + Fatigue"""


class Plain(unittest.TestCase):
    def test_fields_as_words(self):
        self.assertEqual(plain('<b>a</b> &lt; b<br><img src="x.png">'), "a < b\n[picture]")
        self.assertEqual(plain("{{c1::BNP}} in {{c2::x::hint}}"), "[BNP] in [x]")
        self.assertEqual(plain("if a < b and c > d"), "if a < b and c > d")


class StandIn(unittest.TestCase):
    def test_an_unknown_method_is_refused(self):
        class Col:
            models = decks = None
        with self.assertRaises(AttributeError):
            _ReadOnlyCollection(Col()).save


@unittest.skipIf(Collection is None, "needs Anki's own Python")
class Reviewing(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.col = Collection(str(pathlib.Path(self.tmp.name) / "c.anki2"))
        self.paper = Paper(title="Heart", content=DOC, deck_name="Cardio")

    def tearDown(self):
        self.col.close()
        self.tmp.cleanup()

    def everything(self):
        """All that Generate could change, and the paper."""
        db = self.col.db
        return json.dumps([db.all("select * from notes order by id"), db.all("select * from cards order by id"),
                           [d.name for d in self.col.decks.all_names_and_ids()],
                           self.col.models.all(), db.scalar("select mod from col"),
                           self.paper.content, [r.to_dict() for r in self.paper.card_refs]], default=str)

    def review(self):
        """The review, checked to have changed nothing."""
        before = self.everything()
        r = review_changes(self.paper, self.col)
        self.assertEqual(self.everything(), before)
        return r

    def generate(self, policy="overwrite"):
        """The review and what Generate then did, which must agree."""
        r = self.review()
        done = cm.generate_cards(self.paper, self.col, policy)
        self.assertEqual((len(r["created"]), len(r["removed"])), (done[0], done[2]))
        return r, done

    def edit(self, old, new):
        self.assertIn(old, self.paper.content)
        self.paper.content = self.paper.content.replace(old, new)

    def note(self, line):
        ref = next(r for r in self.paper.card_refs if r.line_index == line)
        return self.col.get_note(ref.anki_note_id)

    def test_first_time_then_quiet(self):
        r, _ = self.generate()
        self.assertEqual([(c["line"], c["type"], c["cards"]) for c in r["created"]],
                         [(1, "basic", 1), (3, "reversible", 2), (4, "cloze", 2), (5, "list", 3)])
        self.assertEqual(r["created"][0]["text"], "Best drug → ACE inhibitor")
        self.assertEqual(r["created"][3]["text"], "Signs: [Orthopnea], [Edema], [Fatigue]")
        self.assertEqual((r["deck"], r["deck_is_new"]), ("Cardio", True))
        r, done = self.generate()
        self.assertEqual((r["created"], r["updated"], r["removed"], done, r["deck_is_new"]), ([], [], [], (0, 0, 0), False))

    def test_an_edited_answer(self):
        self.generate()
        self.edit("ACE inhibitor", "an ARNI")
        r, done = self.generate()
        self.assertEqual(done, (0, 1, 0))
        (u,) = r["updated"]
        self.assertEqual(u["fields"], [{"name": "Answer", "before": "ACE inhibitor", "after": "an ARNI", "look_only": False}])
        self.assertFalse(u["conflict"])

    def test_heading_and_extra_changes(self):
        self.generate()
        self.edit("# Heart", "# Heart failure")
        self.edit("lowers mortality", "saves lives")
        r, done = self.generate()
        self.assertEqual(done[1], len(r["updated"]))
        self.assertEqual([f["name"] for f in r["updated"][0]["fields"]], ["Headings", "Extra"])

    def test_moving_a_line_is_not_a_change(self):
        self.generate()
        self.edit("# Heart\n", "# Heart\n\nA note\n")
        self.assertEqual(self.review()["updated"], [])

    def test_a_removed_line_says_what_is_lost(self):
        self.generate()
        for c in self.note(3).cards():
            c.reps = 4
            self.col.update_card(c)
        self.paper.content = "\n".join(l for l in self.paper.content.split("\n") if "LVEF" not in l)
        r, _ = self.generate()
        self.assertEqual(r["removed"], [{"type": "reversible", "text": "LVEF ⇔ ejection fraction", "cards": 2, "reviews": 8}])

    def test_a_removed_list_item(self):
        self.generate()
        self.paper.content = "\n".join(l for l in self.paper.content.split("\n") if "Edema" not in l)
        r, _ = self.generate()
        (u,) = r["updated"]
        self.assertEqual((u["fields"][0]["name"], u["cards_removed"]), ("Items", 1))

    def test_a_new_kind_of_card_replaces_the_old(self):
        self.generate()
        self.edit("Best drug >> ACE", "Best drug <> ACE")
        r, done = self.generate()
        self.assertEqual(done, (1, 0, 1))
        self.assertEqual((r["created"][0]["type"], r["removed"][0]["type"]), ("reversible", "basic"))

    def test_edited_in_anki_is_marked(self):
        self.generate()
        note = self.note(1)
        note.fields[1] = "typed in Anki"
        self.col.update_note(note)
        (u,) = self.review()["updated"]
        self.assertTrue(u["conflict"])
        self.assertEqual((u["fields"][0]["before"], u["fields"][0]["after"]), ("typed in Anki", "ACE inhibitor"))
        self.assertEqual(cm.generate_cards(self.paper, self.col, "preserve"), (0, 0, 0))

    def test_tags_and_flags(self):
        self.generate()
        self.edit("Signs", "Signs <!--uw::3252--><!--zz::9--><!--flag:red-->")
        r, _ = self.generate()
        self.assertEqual(r["updated"][0]["tags_added"], ["UWorldABIM::3252"])
        self.assertEqual(r["flags_changed"], 1)
        self.assertEqual(len(r["unknown_tag_lines"]), 1)

    def test_deleted_in_anki_is_made_again(self):
        self.generate()
        self.col.remove_notes([self.note(1).id])
        r = self.review()
        self.assertEqual((len(r["created"]), r["removed"]), (1, []))


if __name__ == "__main__":
    unittest.main()
