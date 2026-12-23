"""
What "Add Cards to Anki" would do to a paper's cards, without doing it.

It runs the real generate_cards on a copy of the paper, against a stand-in for
the collection: reads come from Anki, and every write is only noted down. So
the review can't disagree with what Generate then does. The stand-in has no
way to reach a writing method it doesn't know: anything else raises.
"""
import copy
import html
import re
from typing import Any, Dict, List

from . import card_manager as cm
from .paper import Paper

# The part of a note each field holds, in the words of the review window.
# None is the Source field, which only says where the card's line is.
_FIELD_NAMES = {
    "basic": ("Question", "Answer", "Headings", None, "Extra"),
    "reversible": ("Question", "Answer", "Headings", None, "Extra"),
    "cloze": ("Text", "Headings", None, "Extra"),
    "list": ("Prompt", "Items", "Headings", None, "Extra"),
}
_TYPE_OF_NOTE = {name: kind for kind, name in cm._NOTE_TYPE_FOR_CARD.items()}


class _Note:
    """A note that can be read and changed in memory, and never saves itself."""

    def __init__(self, note_id, fields, tags, note_type, real=None):
        self.id = note_id
        self.fields = list(fields)
        self.tags = list(tags)
        self._type = note_type
        self._real = real

    def note_type(self):
        return self._type

    model = note_type

    def cards(self):
        return self._real.cards() if self._real else []

    def card_ids(self):
        return [c.id for c in self.cards()]


class _Models:
    def __init__(self, models):
        self._models = models
        self._mine: Dict[str, dict] = {}

    def by_name(self, name):
        if name not in self._mine:
            found = self._models.by_name(name)
            if found is None:
                return None
            # Anki hands out its own cached dict; Generate edits it in place.
            self._mine[name] = copy.deepcopy(found)
        return self._mine[name]

    def new(self, name):
        return {"name": name, "flds": [], "tmpls": []}

    def new_field(self, name):
        return {"name": name}

    def new_template(self, name):
        return {"name": name}

    def add_field(self, model, field):
        model["flds"].append(field)

    def add_template(self, model, template):
        model["tmpls"].append(template)

    def add(self, model):
        self._mine[model["name"]] = model

    def save(self, model):
        pass


class _Decks:
    def __init__(self, decks):
        self._decks = decks
        self.missing = ""

    def by_name(self, name):
        return self._decks.by_name(name)

    def id(self, name):
        self.missing = name
        return 1


class _ReadOnlyCollection:
    """The collection methods generate_cards uses, with the writes noted down."""

    def __init__(self, col):
        self._col = col
        self.models = _Models(col.models)
        self.decks = _Decks(col.decks)
        self.new_notes: Dict[int, _Note] = {}
        self.changed: Dict[int, _Note] = {}
        self.removed_notes: List[int] = []
        self.removed_cards: List[int] = []

    def get_note(self, note_id):
        if note_id in self.new_notes:
            return self.new_notes[note_id]
        real = self._col.get_note(note_id)
        return _Note(note_id, real.fields, real.tags, copy.deepcopy(real.note_type()), real)

    def get_card(self, card_id):
        return self._col.get_card(card_id)

    def find_cards(self, query):
        return self._col.find_cards(query)

    def new_note(self, model):
        return _Note(0, [""] * len(model["flds"]), [], model)

    def add_note(self, note, deck_id):
        note.id = -1 - len(self.new_notes)
        self.new_notes[note.id] = note

    def update_note(self, note):
        self.changed[note.id] = note

    def remove_notes(self, note_ids):
        self.removed_notes += note_ids

    def remove_cards_and_orphaned_notes(self, card_ids):
        self.removed_cards += card_ids

    def set_user_flag_for_cards(self, flag, card_ids):
        pass


def plain(field: str) -> str:
    """A note field as plain words, one line per list item or line break."""
    text = re.sub(r"\{\{c\d+::(.*?)(?:::[^{}]*)?\}\}", r"[\1]", field or "", flags=re.DOTALL)
    text = re.sub(r"<img\b[^>]*>", "[picture]", text)
    text = re.sub(r"</(?:li|div|tr|p)>|<br\s*/?>", "\n", text)
    text = re.sub(r"</t[dh]>", "  ", text)
    text = html.unescape(re.sub(r"</?[a-zA-Z][^<>]*>", "", text)).replace("\u200b", "")
    return "\n".join(line.strip() for line in text.split("\n") if line.strip())


def _summary(kind: str, fields: List[str]) -> str:
    """A note in a few words: its question and answer, its cloze, or its list."""
    if kind == "cloze":
        return plain(fields[0])
    joiner = {"reversible": " ⇔ ", "list": ": "}.get(kind, " → ")
    second = plain(fields[1]).replace("\n", ", " if kind == "list" else " ")
    return f"{plain(fields[0])}{joiner}{second}"


def _card_count(kind: str, fields: List[str]) -> int:
    if kind == "reversible":
        return 2
    if kind in ("cloze", "list"):
        return max(1, len(set(re.findall(r"\{\{c(\d+)::", fields[0 if kind == "cloze" else 1]))))
    return 1


def _reviews(cards) -> int:
    return sum(c.reps for c in cards)


def _field_changes(kind: str, old: List[str], new: List[str]) -> List[Dict[str, Any]]:
    out = []
    for name, before, after in zip(_FIELD_NAMES[kind], old, new):
        if not name or before == after:
            continue
        a, b = plain(before), plain(after)
        # Same words: only how they look changed (bold, a heading's markup).
        out.append({"name": name, "before": a, "after": b, "look_only": a == b})
    return out


def review_changes(paper: Paper, col, tag_table=None, tag_heads=None) -> Dict[str, Any]:
    """The notes Generate would create, change and remove for this paper.

    A change marked "conflict" is to a note edited in Anki since: Generate
    makes it only under the "use paper text" policy.
    """
    paper = copy.deepcopy(paper)
    old_title_tag = (paper.title_tag or "").lower()
    title_tag = cm.paper_title_tag(paper).lower()
    stand_in = _ReadOnlyCollection(col)
    report: Dict[str, Any] = {}
    before = copy.deepcopy(paper)
    kept_as_cards = cm.migrate_plus_card_lines(before)
    conflicts = {c["anki_note_id"] for c in cm.list_anki_edit_conflicts(before, stand_in)}
    cm.generate_cards(paper, stand_in, "overwrite", tag_table=tag_table, tag_heads=tag_heads, report=report)

    refs = {r.anki_note_id: r for r in paper.card_refs}
    created = []
    for note_id, note in stand_in.new_notes.items():
        ref = refs[note_id]
        created.append({"line": ref.line_index, "type": ref.card_type,
                        "text": _summary(ref.card_type, note.fields),
                        "cards": _card_count(ref.card_type, note.fields)})

    dropped: Dict[int, list] = {}
    for card_id in stand_in.removed_cards:
        card = col.get_card(card_id)
        dropped.setdefault(card.nid, []).append(card)

    updated = []
    for note_id, note in stand_in.changed.items():
        ref = refs.get(note_id)
        if ref is None:
            continue
        real = col.get_note(note_id)
        fields = _field_changes(ref.card_type, list(real.fields), note.fields)
        # The paper's own tag follows its title; that isn't news about a card.
        own = {title_tag, old_title_tag}
        had, has = {t.lower() for t in real.tags}, {t.lower() for t in note.tags}
        added = [t for t in note.tags if t.lower() not in had | own]
        gone = [t for t in real.tags if t.lower() not in has | own]
        if not fields and not added and not gone:
            continue
        lost = dropped.get(note_id, [])
        updated.append({"line": ref.line_index, "type": ref.card_type, "text": _summary(ref.card_type, note.fields),
                        "conflict": note_id in conflicts, "fields": fields,
                        "tags_added": added, "tags_removed": gone,
                        "cards_removed": len(lost), "reviews_lost": _reviews(lost)})

    removed = []
    for note_id in stand_in.removed_notes:
        try:
            real = col.get_note(note_id)
        except Exception:
            continue  # already deleted in Anki
        kind = _TYPE_OF_NOTE.get((real.note_type() or {}).get("name"), "basic")
        cards = real.cards()
        fields = list(real.fields) + ["", ""]
        removed.append({"type": kind, "text": _summary(kind, fields), "cards": len(cards), "reviews": _reviews(cards)})

    by_line = lambda item: item["line"]  # noqa: E731
    return {
        "created": sorted(created, key=by_line),
        "updated": sorted(updated, key=by_line),
        "removed": removed,
        "deck": (paper.deck_name or "").strip() or "Default",
        "deck_is_new": bool(stand_in.decks.missing),
        "flags_changed": report.get("flags_changed", 0),
        "unknown_tag_lines": report.get("unknown_tag_lines", []),
        "kept_as_cards": kept_as_cards,
    }
