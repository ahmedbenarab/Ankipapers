"""Paper templates (core/templates.py): what a new paper starts with, and
making a template from a paper.

Run with:  python3 -m unittest discover -s tests
"""
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from core import templates as T  # noqa: E402
from core.parser import extract_cards  # noqa: E402

ANCHOR = "<!--ap:0b9c2f7e-1a2b-4c3d-8e4f-5a6b7c8d9e0f-->"


class BuiltIn(unittest.TestCase):
    def test_no_prompt_is_a_card_until_it_is_filled_in(self):
        for t in T.BUILT_IN:
            text = T.start_content("Heart failure", t["content"])
            self.assertEqual([c.raw_text if hasattr(c, "raw_text") else c for c in extract_cards(text)], [], t["name"])
            self.assertNotIn("{name}", text)

    def test_filled_in_prompts_are_cards(self):
        text = T.start_content("Asthma", T.BUILT_IN[0]["content"])
        text = text.replace("What is Asthma? >>", "What is Asthma? >> A disease").replace("    +", "    + smoke", 1)
        self.assertEqual(len(extract_cards(text)), 2)


class Start(unittest.TestCase):
    def test_the_name_goes_in(self):
        self.assertEqual(T.start_content(r"A \1 {x}", "What is {name}? >>\n\n"), "# A \\1 {x}\n\nWhat is A \\1 {x}? >>\n")
        self.assertIn("{{name}} {{c1::Flu}}", T.start_content("Flu", "{{name}} {{c1::{name}}}"))

    def test_blank(self):
        self.assertTrue(T.start_content("Flu").startswith("# Flu\n\nStart"))


class FromPaper(unittest.TestCase):
    PAPER = (f"# Flu{ANCHOR}\n\n## Causes <!--flag:red-->{ANCHOR}\nCause? >> Virus{ANCHOR}\n"
             "```\n# a comment\n```\n### Types<!--uw::12--><!--lastfeynmanscore::80-->\nend\n")

    def test_everything_but_the_title_and_the_marks(self):
        text = T.template_text(self.PAPER, "Flu", False)
        self.assertNotIn("<!--", text)
        self.assertTrue(text.startswith("## Causes\nCause? >> Virus\n```\n# a comment\n"))

    def test_only_headings(self):
        self.assertEqual(T.template_text(self.PAPER, "Flu", True), "## Causes\n\n\n### Types\n")
        self.assertEqual(T.template_text("# Flu\ntext", "Flu", True).strip(), "")

    def test_a_first_heading_that_is_not_the_name_stays(self):
        self.assertTrue(T.template_text("# Intro\ntext", "Flu", False).startswith("# Intro"))


class Own(unittest.TestCase):
    def test_same_name_replaces_and_delete_removes(self):
        own = T.with_template(None, " My  outline ", "## A")
        own = T.with_template(own, "Zebra", "## Z")
        again = T.with_template(own, "my outline", "## B")
        self.assertEqual([(t["name"], t["content"]) for t in again], [("my outline", "## B"), ("Zebra", "## Z")])
        self.assertEqual(again[0]["id"], own[0]["id"])
        self.assertEqual([t["own"] for t in T.list_templates(again)][:3], [True, True, False])
        self.assertEqual([t["name"] for t in T.without_template(again, again[0]["id"])], ["Zebra"])

    def test_refuses_nothing(self):
        for name, text in (("", "## A"), ("A", "\n")):
            with self.assertRaises(ValueError):
                T.with_template([], name, text)

    def test_damaged_entries_are_left_out(self):
        self.assertEqual(len(T.list_templates(["x", {"id": 1}])), len(T.BUILT_IN))


if __name__ == "__main__":
    unittest.main()
