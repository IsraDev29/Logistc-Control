#!/usr/bin/env python3
"""Prepare historical attendance and Hino/Flete rows from the supplied XLSX files."""

from collections import Counter, defaultdict
from datetime import date, timedelta
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import json
import re
import sys

ROOT = Path("/home/isradev/Descargas/admin/alimentacion/Acceso para la BD")
ATTENDANCE_FILES = [
    (ROOT / "reparto asistencia" / name, "MANAGUA")
    for name in [
        "4- 14 Abril - 14 Mayo 2026.xlsx",
        "5- 15 Mayo - 14 Junio 2026.xlsx",
        "6- 15 Junio - 14 Julio 2026 Dismana.xlsx",
        "7- 15 Julio - 14 Agosto 2026 Dismana.xlsx",
        "8- 15 Agosto - 14 Septiembre 2026 Dismana.xlsx",
        "9- 15 Septiembre - 14 Octubre 2026 Dismana.xlsx",
        "10- 15 Octubre - 14 Noviembre 2026.xlsx",
        "11- 15 Noviembre - 14 Diciembre 2026.xlsx",
        "12- 15 Diciembre - 14 Enero 2027.xlsx",
    ]
] + [
    (ROOT / "almacén asistencia" / "12- 15 Diciembre - 14 Enero 2027 almacén.xlsx", "ALMACEN")
]
HINO_FILE = Path("/home/isradev/Descargas/admin/Distribución Hino - flete.xlsx")
OUTPUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/logistics-historical-import.json")
NS = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}
EXCEL_EPOCH = date(1899, 12, 30)
MONTHS_ES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"]


def col_number(reference: str) -> int:
    letters = re.match(r"[A-Z]+", reference).group(0)
    value = 0
    for letter in letters:
        value = value * 26 + ord(letter) - 64
    return value


def workbook_rows(path: Path, sheet_name: str | None = None):
    with ZipFile(path) as archive:
        shared = []
        if "xl/sharedStrings.xml" in archive.namelist():
            root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
            shared = [
                "".join(node.text or "" for node in item.findall(".//m:t", NS))
                for item in root.findall("m:si", NS)
            ]

        workbook = ET.fromstring(archive.read("xl/workbook.xml"))
        relationships = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
        targets = {node.get("Id"): node.get("Target") for node in relationships}
        sheets = workbook.findall("m:sheets/m:sheet", NS)
        sheet = next((node for node in sheets if sheet_name is None or node.get("name") == sheet_name), None)
        if sheet is None:
            raise ValueError(f"No existe la hoja {sheet_name!r} en {path.name}")
        target = targets[sheet.get("{" + NS["r"] + "}id")].lstrip("/")
        worksheet_path = target if target.startswith("xl/") else "xl/" + target
        worksheet = ET.fromstring(archive.read(worksheet_path))
        rows = []
        for row in worksheet.findall(".//m:sheetData/m:row", NS):
            values = {}
            for cell in row.findall("m:c", NS):
                kind = cell.get("t")
                raw = cell.find("m:v", NS)
                if kind == "s" and raw is not None:
                    value = shared[int(raw.text)]
                elif kind == "inlineStr":
                    value = "".join(node.text or "" for node in cell.findall(".//m:t", NS))
                else:
                    # Formula cells use their cached result in <v>; this matches Excel's displayed value.
                    value = raw.text if raw is not None else ""
                values[col_number(cell.get("r"))] = value
            rows.append((int(row.get("r")), values))
        return sheet.get("name"), rows


def header_map(row: dict[int, str]) -> dict[str, int]:
    return {str(value).strip().upper(): column for column, value in row.items() if value}


def excel_date(value: str) -> str:
    return (EXCEL_EPOCH + timedelta(days=int(float(value)))).isoformat()


def numeric(value: str | None):
    if value is None or not str(value).strip():
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if number == number and abs(number) != float("inf") else None


def minutes_from_day(value: str | None):
    number = numeric(value)
    return int(round(number * 1440)) if number is not None else None


def excel_time(value: str | None):
    if value is None or not str(value).strip():
        return None, False
    text = str(value).strip()
    if ":" in text:
        match = re.fullmatch(r"(\d{1,2}):(\d{2})(?::\d{2})?", text)
        if match:
            hour, minute = int(match.group(1)), int(match.group(2))
            return (f"{hour:02d}:{minute:02d}", False) if hour < 24 and minute < 60 else (None, True)
    number = numeric(text)
    if number is None or number < 0:
        return None, True
    if number <= 1:
        total = int(round(number * 1440)) % 1440
        return f"{total // 60:02d}:{total % 60:02d}", False
    # A value such as 16.28 in a time cell is a common typed-as-decimal HH.MM value.
    hour = int(number)
    minute = int(round((number - hour) * 100))
    if hour < 24 and 0 <= minute < 60:
        return f"{hour:02d}:{minute:02d}", True
    return None, True


def to_clock_minutes(value: str | None):
    if not value:
        return None
    hour, minute = map(int, value.split(":"))
    return hour * 60 + minute


def yes(value: str | None) -> bool:
    return str(value or "").strip().upper() in {"SI", "SÍ", "YES", "TRUE", "1"}


def signature(values: dict) -> str:
    payload = json.dumps(values, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return sha256(payload.encode("utf-8")).hexdigest()


attendance_by_signature = {}
employee_names = defaultdict(Counter)
employee_titles = defaultdict(Counter)
employee_shifts = defaultdict(Counter)
attendance_sources = Counter()
attendance_issues = Counter()
source_attendance_count = 0

for path, center in ATTENDANCE_FILES:
    if not path.exists():
        raise FileNotFoundError(path)
    sheet_name, rows = workbook_rows(path)
    headers = header_map(rows[0][1])
    required = ["COD", "NOMBRE", "CARGO", "FECHA"]
    missing = [header for header in required if header not in headers]
    if missing:
        raise ValueError(f"{path.name}: faltan encabezados {missing}")
    for row_number, raw in rows[1:]:
        code = str(raw.get(headers["COD"], "")).strip()
        name = str(raw.get(headers["NOMBRE"], "")).strip()
        date_value = str(raw.get(headers["FECHA"], "")).strip()
        if not code or not name or not date_value:
            continue
        try:
            record_date = excel_date(date_value)
        except (ValueError, OverflowError):
            attendance_issues["invalid_date_rows"] += 1
            continue

        shift = str(raw.get(headers.get("TURNO", -1), "DIURNO")).strip().upper() or "DIURNO"
        shift = "NOCTURNO" if "NOCT" in shift else "DIURNO"
        job_title = str(raw.get(headers["CARGO"], "Auxiliar de Reparto")).strip() or "Auxiliar de Reparto"
        identity = (center, code)
        employee_names[identity][name] += 1
        employee_titles[identity][job_title] += 1
        employee_shifts[identity][shift] += 1

        entry_time, entry_fixed = excel_time(raw.get(headers.get("ENTRADA", -1)))
        exit_time, exit_fixed = excel_time(raw.get(headers.get("SALIDA", -1)))
        reported_worked = minutes_from_day(raw.get(headers.get("H. LAB", -1)))
        base_minutes = minutes_from_day(raw.get(headers.get("H. DIA", -1)))
        reported_overtime = minutes_from_day(raw.get(headers.get("H. EXT", -1)))
        if base_minutes is None or base_minutes < 0:
            base_minutes = 540
            attendance_issues["invalid_base_minutes"] += 1

        # Treat two zero time stamps with zero hours as absence, rather than midnight-to-midnight work.
        raw_entry = numeric(raw.get(headers.get("ENTRADA", -1)))
        raw_exit = numeric(raw.get(headers.get("SALIDA", -1)))
        if raw_entry == 0 and raw_exit == 0 and (reported_worked is None or reported_worked == 0):
            entry_time = None
            exit_time = None

        calculated_from_times = None
        entry_minutes = to_clock_minutes(entry_time)
        exit_minutes = to_clock_minutes(exit_time)
        if entry_minutes is not None and exit_minutes is not None:
            calculated_from_times = exit_minutes - entry_minutes
            if calculated_from_times < 0 and shift == "NOCTURNO":
                calculated_from_times += 1440

        corrected_duration = False
        if calculated_from_times is not None and 0 <= calculated_from_times <= 1440:
            if reported_worked is None or reported_worked < 0 or reported_worked > 1440 or abs(reported_worked - calculated_from_times) > 3:
                worked_minutes = calculated_from_times
                corrected_duration = reported_worked != calculated_from_times
            else:
                worked_minutes = reported_worked
        elif reported_worked is not None and 0 <= reported_worked <= 1440:
            worked_minutes = reported_worked
        elif entry_time is None or exit_time is None:
            # An open shift can produce a negative H. LAB formula; keep it in progress, not as zero hours.
            worked_minutes = None
        else:
            worked_minutes = 0
            corrected_duration = True
            attendance_issues["unresolved_duration"] += 1

        derived_overtime = max(0, worked_minutes - base_minutes) if worked_minutes is not None else 0
        if reported_overtime is not None and 0 <= reported_overtime <= 1440:
            overtime_minutes = reported_overtime
        else:
            overtime_minutes = derived_overtime
            corrected_duration = True

        observation = str(raw.get(headers.get("OBERVACIONES", headers.get("OBSERVACIONES", -1)), "")).strip() or None
        notes = []
        if entry_fixed or exit_fixed:
            attendance_issues["decimal_time_cells_normalized"] += int(entry_fixed) + int(exit_fixed)
            notes.append("Hora digitada como decimal y normalizada a HH:mm")
        if corrected_duration:
            attendance_issues["derived_hours_corrected"] += 1
            notes.append("Horas recalculadas a partir de entrada y salida por inconsistencia en el Excel")
        if (entry_time is None) != (exit_time is None):
            attendance_issues["open_shifts"] += 1
            notes.append("Asistencia incompleta; duración pendiente de la hora faltante")
        if notes:
            observation = (observation + " | " if observation else "") + "[Importación: " + "; ".join(notes) + "]"

        if entry_time is None and exit_time is None:
            status = "AUSENTE"
        elif entry_time is None or exit_time is None:
            status = "EN_CURSO"
        elif worked_minutes is not None and worked_minutes > 1080:
            status = "REVISION"
        else:
            status = "COMPLETO"

        attendance = {
            "center": center,
            "employeeCode": code,
            "employeeName": name,
            "jobTitle": job_title,
            "shift": shift,
            "date": record_date,
            "entryTime": entry_time,
            "exitTime": exit_time,
            "workedMinutes": worked_minutes,
            "baseMinutes": base_minutes,
            "overtimeMinutes": overtime_minutes,
            "breakfastAllowance": yes(raw.get(headers.get("V. DES", -1))),
            "dinnerAllowance": yes(raw.get(headers.get("V. CENA", -1))),
            "status": status,
            "observations": observation,
            "sourceFile": path.name,
            "sourceRow": row_number,
        }
        # Monthly workbooks overlap on Sep 16–17; identical employee/day entries are one attendance.
        dedupe_key = signature({key: value for key, value in attendance.items() if key not in {"sourceFile", "sourceRow"}})
        attendance_by_signature.setdefault(dedupe_key, attendance)
        attendance_sources[path.name] += 1
        source_attendance_count += 1

# Build the employee master from attendance files, excluding a code that names two different people.
ambiguous_codes = {
    identity: dict(names)
    for identity, names in employee_names.items()
    if len(names) > 1
}
employees = []
for identity, names in employee_names.items():
    if identity in ambiguous_codes:
        continue
    center, code = identity
    employees.append({
        "center": center,
        "code": code,
        "name": names.most_common(1)[0][0],
        "jobTitle": employee_titles[identity].most_common(1)[0][0],
        "shift": employee_shifts[identity].most_common(1)[0][0],
        "isActive": True,
    })

# Add only active master employees with an explicit Managua/Estelí center from the DATOS sheet.
datos_name, datos_rows = workbook_rows(HINO_FILE, "DATOS")
datos_headers = header_map(datos_rows[0][1])
for row_number, raw in datos_rows[1:]:
    code = str(raw.get(datos_headers.get("COD EMP", -1), "")).strip()
    name = str(raw.get(datos_headers.get("NOMBRE", -1), "")).strip()
    status = str(raw.get(datos_headers.get("ESTADO", -1), "")).strip().upper()
    job_title = str(raw.get(datos_headers.get("CARGO", -1), "")).strip()
    center_label = str(raw.get(23, "")).strip().upper()
    center = "MANAGUA" if center_label == "MANAGUA" else "ESTELI" if center_label in {"ESTELI", "ESTELÍ"} else None
    if not code or not name or status != "ACTIVO" or not job_title or job_title == "-" or center is None:
        continue
    if any(item["center"] == center and item["code"] == code for item in employees):
        continue
    if (center, code) in ambiguous_codes:
        continue
    employees.append({"center": center, "code": code, "name": name, "jobTitle": job_title.title(), "shift": "DIURNO", "isActive": True})

# Give duplicate-code attendance rows negative IDs so they remain visible without falsely linking a person.
ambiguous_id = {}
for idx, identity in enumerate(sorted(ambiguous_codes), start=1):
    for person_idx, name in enumerate(sorted(ambiguous_codes[identity]), start=1):
        ambiguous_id[(identity[0], identity[1], name)] = -1000 - idx * 100 - person_idx

attendance = []
for key, record in attendance_by_signature.items():
    item = dict(record)
    identity = (item["center"], item["employeeCode"])
    if identity in ambiguous_codes:
        item["employeeId"] = ambiguous_id[(identity[0], identity[1], item["employeeName"])]
        warning = "[Importación: código de empleado compartido por dos nombres en la fuente; identidad pendiente de corrección]"
        item["observations"] = (item["observations"] + " | " if item["observations"] else "") + warning
        attendance_issues["ambiguous_employee_code_rows"] += 1
    else:
        item["employeeId"] = None  # Resolved to the inserted Employee ID in the database import step.
    digest = signature({key: value for key, value in item.items() if key not in {"sourceFile", "sourceRow", "employeeId"}})
    item["clientSyncId"] = "hist-att:" + digest[:56]
    attendance.append(item)

# Read only the operational Fletes sheet. Other tabs are forecasts, schedules, or reference data.
hino_name, hino_rows = workbook_rows(HINO_FILE, "Fletes")
hino_headers = header_map(hino_rows[0][1])
numeric_fields = {
    "KM": "km", "CPK": "cpk", "GALONES": "gallons", "LTS": "liters",
    "LTS PROY": "projectedLiters", "LTS EJEC": "executedLiters",
    "COMB PROY": "projectedFuelCost", "COMB EJEC": "executedFuelCost",
    "FLETE PROY": "projectedFreightCost", "FLETE EJEC": "executedFreightCost",
    "TOTAL PROY": "totalProjected", "TOTAL EJEC": "totalExecuted", "AHORRO": "savings",
}
text_fields = {
    "UNIDAD": "unitType", "DESTINO": "destination", "GESTION": "management",
    "NOMBRE DEL FLETERO": "carrierName", "NO. FACTURA": "invoiceNumber",
    "ESTADO": "status", "OBESERVACIONES": "observations", "CUENTA": "account", "CD": "cd",
}
hino, hino_issues = [], Counter()
for row_number, raw in hino_rows[1:]:
    date_value = str(raw.get(hino_headers["FECHA"], "")).strip()
    if not date_value:
        if any(str(value).strip() for value in raw.values()):
            hino_issues["rows_without_date_skipped"] += 1
        continue
    try:
        record_date = excel_date(date_value)
    except (ValueError, OverflowError):
        hino_issues["invalid_date_rows_skipped"] += 1
        continue
    row = {"date": record_date}
    invalid = False
    for source, target in numeric_fields.items():
        value = numeric(raw.get(hino_headers[source]))
        if value is None:
            invalid = True
            break
        row[target] = value
    if invalid:
        hino_issues["dated_rows_with_invalid_numbers_skipped"] += 1
        continue
    for source, target in text_fields.items():
        value = str(raw.get(hino_headers.get(source, -1), "")).strip()
        row[target] = value or ("N/A" if target == "invoiceNumber" else "")
    row["month"] = str(raw.get(hino_headers["MES"], "")).strip().upper() or MONTHS_ES[int(record_date[5:7]) - 1]
    row["sourceFile"] = HINO_FILE.name
    row["sourceSheet"] = hino_name
    row["sourceRow"] = row_number
    row["clientSyncId"] = "hist-hino:" + sha256(f"{HINO_FILE.name}|{hino_name}|{row_number}".encode()).hexdigest()[:50]
    hino.append(row)

OUTPUT.write_text(json.dumps({
    "attendance": attendance,
    "employees": employees,
    "hinoTrips": hino,
    "summary": {
        "attendanceSourceRows": source_attendance_count,
        "attendancePreparedRows": len(attendance),
        "attendanceDuplicatesRemoved": source_attendance_count - len(attendance),
        "attendanceBySource": attendance_sources,
        "attendanceIssues": attendance_issues,
        "ambiguousEmployeeCodes": [
            {"center": center, "code": code, "names": names}
            for (center, code), names in ambiguous_codes.items()
        ],
        "employeeRowsPrepared": len(employees),
        "hinoSourceRows": len(hino_rows) - 1,
        "hinoPreparedRows": len(hino),
        "hinoIssues": hino_issues,
    },
}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(json.dumps({
    "output": str(OUTPUT),
    "summary": {
        "attendanceSourceRows": source_attendance_count,
        "attendancePreparedRows": len(attendance),
        "attendanceDuplicatesRemoved": source_attendance_count - len(attendance),
        "attendanceBySource": attendance_sources,
        "attendanceIssues": attendance_issues,
        "ambiguousEmployeeCodes": [
            {"center": center, "code": code, "distinctNames": len(names)}
            for (center, code), names in ambiguous_codes.items()
        ],
        "employeeRowsPrepared": len(employees),
        "hinoSourceRows": len(hino_rows) - 1,
        "hinoPreparedRows": len(hino),
        "hinoIssues": hino_issues,
    },
}, ensure_ascii=False, indent=2))
