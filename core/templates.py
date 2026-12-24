"""
Paper templates: what a new paper starts with.

A few come with the add-on; the user's own are made from their papers and kept
in the collection's config, so they sync with AnkiWeb like the papers do. A
template is the text under the paper's title. "{name}" in it becomes the new
paper's name, so "What is {name}? >>" is ready to answer.

No prompt here is a card until it is filled in: a ">>" without an answer and a
"+" without an item make nothing in Anki.
"""

import re
import uuid
from typing import Any, Dict, List

NAME = re.compile(r"(?<!\{)\{name\}")  # not the cloze {{name}}
BLANK = "Start writing your notes here...\n"

BUILT_IN = [
    {"id": "disease", "name": "Disease", "content": """## Definition
What is {name}? >>

## Causes and risk factors
Causes of {name}
    +

## Pathophysiology


## Signs and symptoms
Signs and symptoms of {name}
    +

## Diagnosis
How is {name} diagnosed? >>

## Treatment
First-line treatment of {name} >>

## Complications and prognosis

"""},
    {"id": "drug", "name": "Drug", "content": """## Class and mechanism
What class of drug is {name}? >>
How does {name} work? >>

## Indications
Indications for {name}
    +

## Dose


## Side effects
Side effects of {name}
    +

## Contraindications and interactions
When is {name} contraindicated? >>

## Monitoring

"""},
    {"id": "case", "name": "Clinical case", "content": """## Presentation


## Examination


## Investigations


## Differential diagnosis


## Management


## What I learned

"""},
    {"id": "lecture", "name": "Lecture", "content": """## Key ideas


## Notes


## Terms to know


## Questions to follow up


## Summary

"""},
    {"id": "article", "name": "Research article", "content": """## Reference


## Question
What did {name} ask? >>

## Methods


## Results
What did {name} find? >>

## Limitations


## What it changes

"""},
]

# Marks that belong to one paper's own lines: anchors (two papers sharing one
# would fight over the same card), flags, question ids and Feynman scores.
_OWN_MARKS = re.compile(r"[ \t]*<!--(?:ap:|flag:|[A-Za-z][A-Za-z0-9_]*::).*?-->", re.IGNORECASE)
_FENCE = re.compile(r"^\s*```")
_HEADING = re.compile(r"^\s*#{1,6}\s+\S")


def list_templates(own: Any) -> List[Dict[str, Any]]:
    """The user's templates by name, then the ones that come with the add-on."""
    mine = [{"id": t["id"], "name": t["name"], "content": t["content"], "own": True} for t in _clean(own)]
    return sorted(mine, key=lambda t: t["name"].lower()) + [{**t, "own": False} for t in BUILT_IN]


def _clean(own: Any) -> List[Dict[str, Any]]:
    return [t for t in (own if isinstance(own, list) else [])
            if isinstance(t, dict) and all(isinstance(t.get(k), str) for k in ("id", "name", "content"))]


def start_content(title: str, body: str = None) -> str:
    """A new paper's text."""
    return f"# {title}\n\n" + (BLANK if body is None else NAME.sub(lambda _: title, body).rstrip("\n") + "\n")


def template_text(content: str, title: str, headings_only: bool) -> str:
    """A paper as a template: without its title and its lines' own marks."""
    lines = [_OWN_MARKS.sub("", line) for line in (content or "").split("\n")]
    if lines and re.sub(r"^#\s+", "", lines[0]).strip() == (title or "").strip() and lines[0].startswith("# "):
        lines = lines[1:]
    if headings_only:
        kept, in_code = [], False
        for line in lines:
            if _FENCE.match(line):
                in_code = not in_code
            elif not in_code and _HEADING.match(line):
                kept += [line, "", ""]
        lines = kept
    return "\n".join(lines).strip("\n") + "\n"


def with_template(own: Any, name: str, text: str) -> List[Dict[str, Any]]:
    """The user's templates with this one added, or replaced if it exists."""
    name = " ".join((name or "").split())
    if not name:
        raise ValueError("Give the template a name.")
    if not text.strip():
        raise ValueError("There is nothing to save as a template yet.")
    out = _clean(own)
    for t in out:
        if t["name"].lower() == name.lower():
            t.update(name=name, content=text)
            return out
    return out + [{"id": str(uuid.uuid4()), "name": name, "content": text}]


def without_template(own: Any, template_id: str) -> List[Dict[str, Any]]:
    return [t for t in _clean(own) if t["id"] != template_id]
