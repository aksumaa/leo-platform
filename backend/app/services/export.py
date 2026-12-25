from __future__ import annotations

from io import BytesIO
from pathlib import Path

from docx import Document as DocxDocument
from fpdf import FPDF

from app.core.config import get_settings
from app.models import Book

FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    "/Library/Fonts/Arial Unicode.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
]


def export_docx(book: Book) -> bytes:
    document = DocxDocument()
    document.add_heading(book.title, level=0)
    if book.description:
        document.add_paragraph(book.description)
    for chapter in book.chapters:
        document.add_heading(chapter.title, level=2 if chapter.parent_id else 1)
        for paragraph in (chapter.content or "").split("\n"):
            document.add_paragraph(paragraph)
    buffer = BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def _font_path() -> str | None:
    configured = get_settings().pdf_font_path
    if configured and Path(configured).exists():
        return configured
    for candidate in FONT_CANDIDATES:
        if Path(candidate).exists():
            return candidate
    return None


def export_pdf(book: Book) -> bytes:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_page()
    font = _font_path()
    if font:
        pdf.add_font("LeoSans", fname=font)
        family = "LeoSans"
    else:
        family = "Helvetica"
    pdf.set_font(family, size=20)
    pdf.multi_cell(0, 10, book.title, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)
    if book.description:
        pdf.set_font(family, size=12)
        pdf.multi_cell(0, 7, book.description, new_x="LMARGIN", new_y="NEXT")
        pdf.ln(2)
    for chapter in book.chapters:
        pdf.set_font(family, size=16)
        pdf.multi_cell(0, 8, chapter.title or "Chapter", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font(family, size=12)
        pdf.multi_cell(0, 7, chapter.content or " ", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)
    return bytes(pdf.output())
