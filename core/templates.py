"""
The user's own paper templates: made from their papers and kept in the
collection's config, so they sync with AnkiWeb like the papers do. A template is
the text under the paper's title; "{name}" in it becomes the paper's name.

The ones that come with the app, and putting a template into a paper, are in
web_src/src (templateGallery.js, templates.js).
"""

import re
import uuid
from typing import Any, Dict, List

# Marks that belong to one paper's own lines: anchors (two papers sharing one
# would fight over the same card), flags, question ids and Feynman scores.
_OWN_MARKS = re.compile(r"[ \t]*<!--(?:ap:|flag:|[A-Za-z][A-Za-z0-9_]*::).*?-->", re.IGNORECASE)
_FENCE = re.compile(r"^\s*```")
_HEADING = re.compile(r"^\s*#{1,6}\s+\S")


def list_templates(own: Any) -> List[Dict[str, Any]]:
    return sorted(_clean(own), key=lambda t: t["name"].lower())


def _clean(own: Any) -> List[Dict[str, Any]]:
    return [t for t in (own if isinstance(own, list) else [])
            if isinstance(t, dict) and all(isinstance(t.get(k), str) for k in ("id", "name", "content"))]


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
