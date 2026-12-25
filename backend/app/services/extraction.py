from io import BytesIO

from docx import Document as DocxDocument
from pypdf import PdfReader


def extract_text(content_type: str, data: bytes) -> str | None:
    if content_type == "text/plain":
        return data.decode("utf-8", errors="replace")
    if content_type == "application/pdf":
        reader = PdfReader(BytesIO(data))
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n".join(pages).strip() or None
    if content_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        document = DocxDocument(BytesIO(data))
        text = "\n".join(paragraph.text for paragraph in document.paragraphs).strip()
        return text or None
    return None
