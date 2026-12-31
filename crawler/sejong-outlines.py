"""Read the two-page spreads of Sejong's official 2026 undergraduate catalog.
Usage: python crawler/sejong-outlines.py [26_catalog.pdf]  (requires PyMuPDF)
"""
import json
import re
import sys
from pathlib import Path
from urllib.request import urlretrieve

import pymupdf

SOURCE = "https://www.sejong.ac.kr/_res/sejong/kor/etc/26_catalog.pdf"
HEADING = re.compile(r"^(.+?)(?:\s*\([a-zA-Z][^/]*\))?\s*/\s*(?:[\d.]+\s*시간\s*[,/]\s*)?([\d.]+)\s*학점\s*$")


def outlines(page):
    # The PDF's internal reading order switches columns partway through a page.
    # Never attach text across the gutter, another heading or the footer.
    blocks = page.get_text("dict", flags=pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES)["blocks"]
    for right in [False, True]:
        lines = [line for block in blocks for line in block.get("lines", [])
                 if (line["bbox"][0] > page.rect.width / 2) == right and 70 < line["bbox"][1] < 573]
        key, parts = None, []
        for line in sorted(lines, key=lambda item: item["bbox"][1]) + [None]:
            spans = line["spans"] if line else []
            text = "".join(s["text"] for s in spans).strip()
            if spans and spans[0]["font"].startswith("YMjO") and text and key:
                parts.append(text)
                continue
            paragraph = " ".join(parts)
            if key and len(paragraph) >= 25 and paragraph.endswith((".", "다", ")", "다!")):
                yield key, paragraph
            key, parts = None, []
            if spans and spans[0]["font"].startswith("YGO") and (match := HEADING.fullmatch(text)):
                title = re.sub(r"\s+", "", match[1])
                key = title + ":" + match[2]


if __name__ == "__main__":
    source = Path(sys.argv[1] if len(sys.argv) > 1 else "node_modules/.cache/sejong/26_catalog.pdf")
    if not source.is_file():
        source.parent.mkdir(parents=True, exist_ok=True)
        urlretrieve(SOURCE, source)
    records, ambiguous = {}, set()
    with pymupdf.open(source) as pdf:
        for page in pdf:
            for key, text in outlines(page):
                if key in records and records[key] != text:
                    ambiguous.add(key)
                records[key] = text
    # Only unambiguous offerings with the same credit value in the two catalogs.
    codes = {}
    for term in (1, 3):
        catalog = json.loads(Path(f"static/sejong/ko/result_2026_{term}.json").read_text(encoding="utf8"))
        for row in catalog["data"]:
            key = re.sub(r"\s+", "", row["title"]) + ":" + str(row["credit"])
            codes.setdefault(key, set()).add(row["code"])
    result = {k: [next(iter(codes[k])), records[k]] for k in sorted(records)
              if k not in ambiguous and len(codes.get(k, [])) == 1}
    if len(result) < 100:
        raise ValueError("Sejong 2026 catalog format changed")
    print(len(result), "course descriptions")
    Path("crawler/sejong-outlines.json").write_text(json.dumps(result, ensure_ascii=False, indent="\t") + "\n", encoding="utf8")
