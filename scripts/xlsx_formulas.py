#!/usr/bin/env python3
"""Dump sheet names, headers and unique formulas from xlsx without openpyxl."""
from __future__ import annotations

import re
import zipfile
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree as ET

NS = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "pr": "http://schemas.openxmlformats.org/package/2006/relationships",
}

FILES = [
    Path("/home/isradev/Descargas/admin DB/asistencia auxiliares de almacén.xlsx"),
    Path("/home/isradev/Descargas/admin DB/asistencia auxiliares de reparto estelí.xlsx"),
    Path("/home/isradev/Descargas/admin DB/asistencia auxiliares de reparto managua.xlsx"),
    Path("/home/isradev/Descargas/admin DB/Distribución Hino - flete.xlsx"),
    Path("/home/isradev/Descargas/admin DB/efectividad de entrega.xlsx"),
]

REF_RE = re.compile(r"(?<![A-Za-z0-9_])(?:'[^']+'!|[^!(,\s]+!)?\$?[A-Z]{1,3}\$?\d+")


def col_row(ref: str) -> tuple[str, int]:
    m = re.match(r"([A-Z]+)(\d+)", ref)
    if not m:
        return ref, 0
    return m.group(1), int(m.group(2))


def norm(formula: str) -> str:
    return REF_RE.sub("REF", formula)


def shared_strings(z: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in z.namelist():
        return []
    root = ET.fromstring(z.read("xl/sharedStrings.xml"))
    out = []
    for si in root.findall("m:si", NS):
        texts = [t.text or "" for t in si.findall(".//m:t", NS)]
        out.append("".join(texts).replace("\n", " ").strip())
    return out


def sheet_map(z: zipfile.ZipFile) -> list[tuple[str, str]]:
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    rid_to_target = {}
    for rel in rels:
        rid_to_target[rel.attrib["Id"]] = rel.attrib["Target"]
    sheets = []
    for sh in wb.findall("m:sheets/m:sheet", NS):
        name = sh.attrib["name"]
        rid = sh.attrib["{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"]
        target = rid_to_target[rid]
        if not target.startswith("xl/"):
            target = "xl/" + target.lstrip("/")
        sheets.append((name, target))
    return sheets


def cell_value(c, strings: list[str]) -> str | None:
    t = c.attrib.get("t")
    v = c.find("m:v", NS)
    is_el = c.find("m:is", NS)
    if t == "s" and v is not None and v.text:
        idx = int(v.text)
        return strings[idx] if idx < len(strings) else v.text
    if t == "inlineStr" and is_el is not None:
        return "".join(x.text or "" for x in is_el.findall(".//m:t", NS))
    if v is not None:
        return v.text
    return None


def dump_file(path: Path, out) -> None:
    print("\n" + "=" * 100, file=out)
    print("FILE", path.name, file=out)
    with zipfile.ZipFile(path) as z:
        strings = shared_strings(z)
        defined = ET.fromstring(z.read("xl/workbook.xml"))
        names = defined.findall("m:definedNames/m:definedName", NS)
        if names:
            print("DEFINED NAMES", file=out)
            for n in names[:80]:
                print(f"  {n.attrib.get('name')} = {(n.text or '')[:240]}", file=out)
        for name, target in sheet_map(z):
            print("\n--- SHEET", name, target, file=out)
            root = ET.fromstring(z.read(target))
            dim = root.find("m:dimension", NS)
            if dim is not None:
                print("DIM", dim.attrib.get("ref"), file=out)
            merges = [m.attrib.get("ref") for m in root.findall("m:mergeCells/m:mergeCell", NS)]
            if merges:
                print("MERGES", ", ".join(merges[:30]), file=out)
            formulas: Counter[str] = Counter()
            samples: dict[str, str] = {}
            headers = []
            row_count = 0
            for row in root.findall("m:sheetData/m:row", NS):
                row_count += 1
                r_idx = int(row.attrib.get("r", "0"))
                cells = []
                for c in row.findall("m:c", NS):
                    ref = c.attrib.get("r", "")
                    f = c.find("m:f", NS)
                    val = cell_value(c, strings)
                    if f is not None and f.text:
                        key = norm(f.text)
                        formulas[key] += 1
                        samples.setdefault(key, f"{ref}={f.text[:500]}")
                    if r_idx <= 12 and (val or (f is not None and f.text)):
                        shown = val if val is not None else ""
                        if f is not None and f.text:
                            shown = (shown + " | " if shown else "") + "F:" + f.text[:220]
                        col, _ = col_row(ref)
                        cells.append(f"{col}={shown[:160]}")
                if r_idx <= 12 and cells:
                    headers.append(f"R{r_idx}: " + " | ".join(cells[:28]))
            print("ROWS", row_count, "UNIQUE_FORMULAS", len(formulas), file=out)
            for line in headers:
                print(line, file=out)
            print("FORMULAS", file=out)
            for pattern, count in formulas.most_common(40):
                print(f"  x{count} {samples[pattern][:500]}", file=out)


def main() -> None:
    dest = Path("/home/isradev/Documents/Logistics/scripts/excel-analysis.txt")
    with dest.open("w", encoding="utf-8") as out:
        for path in FILES:
            dump_file(path, out)
    print(dest, dest.stat().st_size)


if __name__ == "__main__":
    main()
