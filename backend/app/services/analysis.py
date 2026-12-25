from __future__ import annotations

import re
from collections import Counter

STOP = {
    "the", "and", "for", "that", "with", "this", "from", "your", "have", "was", "are", "but", "not",
    "you", "all", "can", "had", "her", "his", "she", "him", "they", "them", "what", "when", "were",
    "into", "about", "then", "than", "also", "just", "over", "after", "before", "because",
    "это", "как", "что", "для", "или", "при", "его", "она", "они", "мы", "вы", "не", "на", "по",
    "va", "bu", "uchun", "bilan", "ham", "edi", "bir",
}
TOKEN_RE = re.compile(r"[A-Za-zА-Яа-яЁё0-9']{4,}")


def themes_from_texts(texts: list[str], limit: int = 8) -> list[dict]:
    counts: Counter[str] = Counter()
    for text in texts:
        counts.update(token.lower() for token in TOKEN_RE.findall(text or "") if token.lower() not in STOP)
    return [{"theme": word, "count": count} for word, count in counts.most_common(limit)]


def outline_from_materials(title: str, materials: list[dict], themes: list[dict]) -> list[dict]:
    chapters = []
    for index, material in enumerate(materials[:8], start=1):
        chapters.append(
            {
                "title": material.get("title") or f"Chapter {index}",
                "summary": (material.get("text") or "")[:220],
                "origin": "materials",
            }
        )
    if not chapters:
        for index, theme in enumerate(themes[:5], start=1):
            chapters.append(
                {
                    "title": theme["theme"].capitalize(),
                    "summary": f"A chapter gathered from notes that mention {theme['theme']}.",
                    "origin": "materials",
                }
            )
    if not chapters:
        chapters.append({"title": title or "Opening", "summary": "Start with the notes you want this book to keep.", "origin": "materials"})
    return chapters
