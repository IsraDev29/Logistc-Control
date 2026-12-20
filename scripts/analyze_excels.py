#!/usr/bin/env python3
"""Extract structure and unique formulas from operational Excel workbooks."""
from __future__ import annotations

import re
from collections import Counter, defaultdict
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

FILES = [
    Path("/home/isradev/Descargas/admin DB/asistencia auxiliares de almacén.xlsx"),
    Path("/home/isradev/Descargas/admin DB/asistencia auxiliares de reparto estelí.xlsx"),
    Path("/home/isradev/Descargas/admin DB/asistencia auxiliares de reparto managua.xlsx"),
    Path("/home/isradev/Descargas/admin DB/Distribución Hino - flete.xlsx"),
    Path("/home/isradev/Descargas/admin DB/efectividad de entrega.xlsx"),
]

CELL_REF = re.compile(
    r"(?<![A-Z0-9_])(?:'?[^'!]+'?!)?\$?[A-Z]{1,3}\$?\d+",
    re.IGNORECASE,
)


def norm_formula(formula: str) -> str:
    return CELL_REF.sub("REF", formula)


def cell_text(value) -> str:
    if value is None:
        return ""
    text = str(value).replace("\n", " ").strip()
    return text[:180]


def dump_workbook(path: Path) -> None:
    print("\n" + "=" * 100)
    print(f"FILE: {path.name}")
    wb = load_workbook(path, data_only=False)
    print(f"SHEETS: {wb.sheetnames}")
    if wb.defined_names:
        print("DEFINED NAMES:")
        for name in wb.defined_names.definedName:
            print(f"  {name.name} -> {name.attr_text}")

    for sheet in wb.worksheets:
        print("\n" + "-" * 80)
        print(
            f"SHEET: {sheet.title!r} dim={sheet.dimensions} "
            f"max_row={sheet.max_row} max_col={sheet.max_column} "
            f"merged={len(sheet.merged_cells.ranges)}"
        )
        if sheet.merged_cells.ranges:
            merges = [str(m) for m in list(sheet.merged_cells.ranges)[:40]]
            print("MERGES:", ", ".join(merges))

        # Header-ish first 12 rows, first 30 cols
        print("GRID (first 18 rows x 24 cols, non-empty):")
        max_r = min(sheet.max_row or 1, 18)
        max_c = min(sheet.max_column or 1, 24)
        for r in range(1, max_r + 1):
            cells = []
            for c in range(1, max_c + 1):
                cell = sheet.cell(r, c)
                if cell.value is None:
                    continue
                letter = get_column_letter(c)
                cells.append(f"{letter}{r}={cell_text(cell.value)}")
            if cells:
                print(f"  R{r}: " + " | ".join(cells))

        formula_groups: dict[str, list[str]] = defaultdict(list)
        formula_count = 0
        for row in sheet.iter_rows():
            for cell in row:
                if isinstance(cell.value, str) and cell.value.startswith("="):
                    formula_count += 1
                    formula_groups[norm_formula(cell.value)].append(cell.coordinate)
        print(f"FORMULA COUNT: {formula_count} unique patterns: {len(formula_groups)}")
        # show up to 40 patterns, preferring ones that appear often
        ranked = sorted(formula_groups.items(), key=lambda kv: (-len(kv[1]), kv[0]))
        for pattern, coords in ranked[:50]:
            sample = coords[:6]
            print(f"  x{len(coords)} sample={sample} :: {pattern[:400]}")

        # data validations
        dvs = getattr(sheet, "data_validations", None)
        if dvs and dvs.dataValidation:
            print("VALIDATIONS:")
            for dv in list(dvs.dataValidation)[:20]:
                print(f"  type={dv.type} formula1={dv.formula1} sqref={dv.sqref}")

    wb.close()


def main() -> None:
    for path in FILES:
        dump_workbook(path)


if __name__ == "__main__":
    main()
