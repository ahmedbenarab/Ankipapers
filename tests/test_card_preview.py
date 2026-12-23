"""The card preview: what a line's cards will look like, without a collection.

Run with:  python3 -m unittest discover -s tests
The LikeAnki test needs Anki's own Python (it opens a real collection).
"""
import pathlib
import re
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import core.card_manager as cm  # noqa: E402
from core.card_preview import preview_line, render_cloze  # noqa: E402
from core.paper import Paper  # noqa: E402

try:
    from anki.collection import Collection  # noqa: E402
except Exception:  # plain python3, not Anki's
    Collection = None

A = "11111111-1111-4111-8111-111111111111"
DOC = f"""# Heart failure
**Best** drug >> *ACE* inhibitor [[cardio]] <!--ap:{A}-->
    && lowers mortality
    ![x](ecg.png)
    a private note
LVEF <> ejection fraction
{{{{BNP}}}} rises when {{{{c4::the wall::which part}}}} stretches
Signs of failure
    + Orthopnea
    + Edema: both {{legs}}
```
x >> y
```
{{{{time: now}}}} matters
Unfinished >>
Heading off >> yes [[NH]]

Plain"""
LINES = DOC.split("\n")


def text(html):
    return " ".join(re.sub(r"<[^>]+>", " ", html.split('<div class="ap-footer">')[0]).split())


class Preview(unittest.TestCase):
    def show(self, start_of_line):
        return preview_line(DOC, next(i for i, l in enumerate(LINES) if l.strip().startswith(start_of_line)))

    def test_basic(self):
        r = self.show("**Best**")
        self.assertEqual([c["label"] for c in r["cards"]], ["Basic"])
        c = r["cards"][0]
        self.assertEqual(text(c["question"]), "Heart failure Best drug")
        self.assertIn("<b>Best</b> drug", c["question"])
        self.assertIn("<i>ACE</i> inhibitor", c["answer"])
        self.assertIn("lowers mortality", c["answer"])
        self.assertIn('<img src="ecg.png">', c["answer"])
        for hidden in ("private", "cardio", A, "{{"):
            self.assertNotIn(hidden, c["question"] + c["answer"])
        self.assertNotIn("lowers mortality", c["question"])

    def test_reversible_has_both_directions(self):
        r = self.show("LVEF")
        self.assertEqual([c["label"] for c in r["cards"]], ["Forward", "Reverse"])
        self.assertIn("ejection fraction", text(r["cards"][1]["question"]))
        self.assertNotIn("LVEF", text(r["cards"][1]["question"]))
        self.assertNotIn("ap-supplement", r["cards"][0]["answer"])

    def test_cloze_numbers_and_hint(self):
        r = self.show("{{BNP}}")
        self.assertEqual([c["label"] for c in r["cards"]], ["Cloze 4", "Cloze 5"])
        self.assertIn("BNP rises when [which part] stretches", text(r["cards"][0]["question"]))
        self.assertIn("[...] rises when the wall stretches", text(r["cards"][1]["question"]))
        self.assertIn("BNP rises when the wall stretches", text(r["cards"][1]["answer"]))

    def test_list_shows_the_item_the_cursor_is_on(self):
        self.assertEqual(self.show("Signs")["start"], 0)
        r = self.show("+ Edema")
        self.assertEqual((r["line"], r["start"], len(r["cards"])), (7, 1, 2))
        self.assertIn("Orthopnea [...]", text(r["cards"][1]["question"]))

    def test_supplement_line_shows_its_card(self):
        for line in ("&& lowers", "![x]"):
            self.assertEqual(self.show(line)["line"], 1)
        self.assertEqual(self.show("a private")["cards"], [])

    def test_no_heading(self):
        self.assertNotIn("ap-meta", self.show("Heading off")["cards"][0]["question"])

    def test_why_there_is_no_card(self):
        for line, reason in (("x >> y", "code"), ("{{time", "colon"), ("Unfinished", "half"),
                             ("Plain", "plain"), ("# Heart", "plain")):
            self.assertEqual(self.show(line)["reason"], reason, line)
        self.assertEqual(preview_line(DOC, LINES.index(""))["reason"], "blank")
        for bad in (-1, 999, None):
            self.assertEqual(preview_line(DOC, bad)["cards"], [])

    def test_style_is_the_cards_own(self):
        r = preview_line(DOC, 1, "solarized", "crimson")
        self.assertEqual(r["cards"][0]["css"], cm.card_css("solarized", "crimson"))

    def test_nested_cloze(self):
        s = "{{c1::a {{c2::b}} c}} }}"
        self.assertEqual(text(render_cloze(s, 2, False)), "a [...] c }}")
        self.assertEqual(text(render_cloze(s, 1, False)), "[...] }}")


@unittest.skipIf(Collection is None, "needs Anki's own Python")
class LikeAnki(unittest.TestCase):
    def test_same_as_the_cards_anki_draws(self):
        with tempfile.TemporaryDirectory() as d:
            col = Collection(str(pathlib.Path(d) / "c.anki2"))
            try:
                paper = Paper(title="T", content=DOC)
                cm.generate_cards(paper, col)

                def norm(h):
                    h = h.split('<div class="ap-footer">')[0]
                    h = re.sub(r' data-(?:cloze|ap-item)="[^"]*"', "", h)
                    return " ".join(re.sub(r"<style>.*?</style>", "", h, flags=re.DOTALL).split())

                real = sorted((norm(c.question()), norm(c.answer()))
                              for c in (col.get_card(i) for i in col.find_cards("")))
                ours = sorted((norm(c["question"]), norm(c["answer"]))
                              for i, l in enumerate(LINES) if not l.startswith(" ")
                              for c in preview_line(DOC, i)["cards"])
                self.assertEqual(ours, real)
                self.assertGreater(len(real), 6)
            finally:
                col.close()


if __name__ == "__main__":
    unittest.main()
