"""The user's own paper templates (core/templates.py). The ones that come with
the app are tested in web_src/src/templates.test.mjs.

Run with:  python3 -m unittest discover -s tests
"""
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from core import templates as T  # noqa: E402

ANCHOR = "<!--ap:0b9c2f7e-1a2b-4c3d-8e4f-5a6b7c8d9e0f-->"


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
        self.assertEqual([t["name"] for t in T.list_templates(list(reversed(again)))], ["my outline", "Zebra"])
        self.assertEqual([t["name"] for t in T.without_template(again, again[0]["id"])], ["Zebra"])

    def test_refuses_nothing(self):
        for name, text in (("", "## A"), ("A", "\n")):
            with self.assertRaises(ValueError):
                T.with_template([], name, text)

    def test_damaged_entries_are_left_out(self):
        self.assertEqual(T.list_templates(["x", {"id": 1}]), [])


if __name__ == "__main__":
    unittest.main()
