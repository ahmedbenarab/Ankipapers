"""
The cards a line of a paper makes, drawn as Anki will show them.

Read-only: it needs no collection and writes nothing. The fields, templates and
stylesheet all come from card_manager, so the preview cannot drift from what
Generate writes; only Anki's own part, filling a template in, is done here.
"""
import re
from types import SimpleNamespace
from typing import Any, Dict, List, Optional

from . import card_manager as cm
from .parser import (
    BULLET_PATTERN,
    ParsedCard,
    extract_cards,
    parse_document,
    split_stable_block_id,
    supplement_text_from_child,
)

_FIELDS = {
    "basic": ("Front", "Back", "Context", "Supplement"),
    "reversible": ("Front", "Back", "Context", "Supplement"),
    "cloze": ("Text", "Context", "Supplement"),
    "list": ("Prompt", "Items", "Context", "Supplement"),
}
_ENSURE = {
    "basic": cm._ensure_basic_type,
    "reversible": cm._ensure_reversible_type,
    "cloze": cm._ensure_cloze_type,
    "list": cm._ensure_list_type,
}
_CLOZE_TOKEN = re.compile(r"\{\{c(\d+)::|\}\}")
_SECTION = re.compile(r"\{\{#(\w+)\}\}(.*?)\{\{/\1\}\}", re.DOTALL)
_FIELD = re.compile(r"\{\{(cloze:)?(\w+)\}\}")
_BLANK = re.compile(r"(?i)</?(?:br|div)\s*/?>|\s")


def _note_type(card_type: str, style: str, scheme: str) -> dict:
    """The note type Generate keeps in Anki for this card type, as a dict."""
    model = {"css": "", "flds": [{"name": "Supplement"}], "tmpls": [{}, {}]}
    models = SimpleNamespace(by_name=lambda _name: model, save=lambda _model: None)
    _ENSURE[card_type](SimpleNamespace(models=models), cm.card_css(style, scheme))
    return model


def render_cloze(html: str, number: int, answer: bool) -> str:
    """A cloze field on card `number`, with the markup Anki gives it."""
    out: List[str] = []
    stack: List[tuple] = []  # (cloze number, where its text starts in out)
    pos = 0
    for m in _CLOZE_TOKEN.finditer(html):
        if m.group(1) is None and not stack:
            continue
        out.append(html[pos:m.start()])
        pos = m.end()
        if m.group(1) is not None:
            stack.append((int(m.group(1)), len(out)))
            continue
        num, start = stack.pop()
        text, _sep, hint = "".join(out[start:]).partition("::")
        del out[start:]
        if num != number:
            out.append(f'<span class="cloze-inactive" data-ordinal="{num}">{text}</span>')
        else:
            shown = text if answer else f"[{hint or '...'}]"
            out.append(f'<span class="cloze" data-ordinal="{num}">{shown}</span>')
    out.append(html[pos:])
    return "".join(out)


def _fill(template: str, fields: Dict[str, str], number: int, answer: bool) -> str:
    """A card template with a note's fields in it."""
    html = _SECTION.sub(lambda m: m.group(2) if _BLANK.sub("", fields.get(m.group(1)) or "") else "", template)

    def field(m):
        value = fields.get(m.group(2)) or ""
        return render_cloze(value, number, answer) if m.group(1) else value

    return _FIELD.sub(field, html)


def _cards_of(card: ParsedCard, content: str, style: str, scheme: str) -> List[Dict[str, Any]]:
    """Every card of one note: its question side and its answer side."""
    values = cm._paper_derived_field_values(card, SimpleNamespace(content=content))
    fields = dict(zip(_FIELDS[card.card_type], values))
    model = _note_type(card.card_type, style, scheme)
    if card.card_type == "basic":
        sides = [("Basic", 0, 1)]
    elif card.card_type == "reversible":
        sides = [("Forward", 0, 1), ("Reverse", 1, 1)]
    elif card.card_type == "list":
        sides = [(f"List item {i + 1}", 0, i + 1) for i in range(len(card.list_items))]
    else:
        numbers = sorted({int(n) for n in re.findall(r"\{\{c(\d+)::", fields["Text"])})
        sides = [(f"Cloze {n}", 0, n) for n in numbers if n > 0]
    return [{
        "label": label,
        "css": model["css"],
        "question": _fill(model["tmpls"][t]["qfmt"], fields, number, False),
        "answer": _fill(model["tmpls"][t]["afmt"], fields, number, True),
    } for label, t, number in sides]


def _parent_index(parsed, i: int) -> Optional[int]:
    """The line whose Supplement line i goes to, if that is what line i is."""
    raw = parsed[i].raw_text.rstrip()
    bullet = BULLET_PATTERN.match(raw)
    if not supplement_text_from_child(bullet.group(3) if bullet else raw):
        return None
    for j in range(i - 1, -1, -1):
        if parsed[j].raw_text.strip() and parsed[j].indent_level < parsed[i].indent_level:
            return j if parsed[j].indent_level == parsed[i].indent_level - 1 else None
    return None


def _why_none(line) -> str:
    """Why a line makes no card: "blank", "code", "colon", "half" or "plain"."""
    text = split_stable_block_id(line.raw_text.strip())[0].strip()
    if not text:
        return "blank"
    if line.line_type == "code":
        return "code"
    if re.search(r"\{\{(?!c\d+::)[^{}]*:[^{}]*\}\}", text):
        return "colon"
    if re.search(r"(^|\s)(>>|<>)|(>>|<>)$", text):
        return "half"
    return "plain"


def preview_line(content: str, line_index: int, style: str = "basic", scheme: str = "carolina") -> Dict[str, Any]:
    """The cards of a line. A "+ " item or a "&&" line shows its parent's.

    {"line": the line that makes them, "cards": [{label, css, question,
    answer}], "start": which to show first, "reason": why there are none}
    """
    parsed = parse_document(content or "")
    if not isinstance(line_index, int) or not 0 <= line_index < len(parsed):
        return {"line": None, "cards": [], "start": 0, "reason": "blank"}
    notes = extract_cards(content)
    owner = line_index
    mine = [c for c in notes if c.line_index == owner]
    if not mine:
        for c in notes:
            if any(it.line_index == line_index for it in c.list_items or []):
                owner = c.line_index
                break
        else:
            parent = _parent_index(parsed, line_index)
            owner = parent if parent is not None else line_index
        mine = [c for c in notes if c.line_index == owner]
    cards: List[Dict[str, Any]] = []
    start = 0
    for c in mine:
        for i, item in enumerate(c.list_items or []):
            if item.line_index == line_index:
                start = len(cards) + i
        cards += _cards_of(c, content, style, scheme)
    return {"line": owner, "cards": cards, "start": start,
            "reason": "" if cards else _why_none(parsed[line_index])}
