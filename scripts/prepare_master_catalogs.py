#!/usr/bin/env python3
"""Extract only master catalog fields from the delivery and Hino workbooks."""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import json
import re
from xlsx_formulas import NS, cell_value, shared_strings, sheet_map

DELIVERY = Path('/home/isradev/Descargas/admin/efectividad de entrega.xlsx')
HINO = Path('/home/isradev/Descargas/admin/Distribución Hino - flete.xlsx')

def sheet(path, name):
    with ZipFile(path) as z:
        strings = shared_strings(z)
        root = ET.fromstring(z.read(dict(sheet_map(z))[name]))
        return [{''.join(filter(str.isalpha, c.get('r'))): (cell_value(c, strings) or '').strip() for c in row.findall('m:c', NS)} for row in root.findall('m:sheetData/m:row', NS)]

entries = {}
def add(category, code, name, **extra):
    code, name = code.strip(), name.strip()
    if code and name and len(code) <= 64 and len(name) <= 160:
        entries.setdefault((category, code.upper()), dict(category=category, code=code.upper(), name=name, **extra))

data = sheet(DELIVERY, 'DATOS')
for row in data[1:]:
    if row.get('Z') and row.get('AA'):
        try: add('unit', row['Z'], row['Z'].upper(), numericValue=float(row['AA']))
        except ValueError: pass
    if row.get('AB') and row.get('AC'):
        add('return_reason', row['AB'], row['AC'], description=row.get('AD') or None)

group, city = '', 'MANAGUA'
for row in sheet(DELIVERY, 'DESTINOS')[1:]:
    label, destination = row.get('A', ''), row.get('B', '')
    if label == 'RUTAS': city = 'ESTELI'; group = ''; continue
    if not destination:
        group = label.upper() if re.fullmatch(r'(MAN|EST)[A-Z0-9]+', label.upper()) else ''
        continue
    # Independent-operator rows contain people, not destination names.
    if re.fullmatch(r'OI\d+', label, re.I): continue
    route = re.match(r'Ruta\s+(\d+)\s*-', label, re.I)
    code = f'{group}-R{route.group(1)}' if group and route else label.upper()
    if ('destination', code) in entries and entries[('destination', code)]['name'] != destination:
        code = f'{code}-{city}'
    try: km = float(row.get('C') or '')
    except ValueError: km = None
    add('destination', code, destination, city=city, numericValue=km, description=label)

hino_data = sheet(HINO, 'DATOS')
for row in hino_data[1:]:
    name, city, account = row.get('AD', ''), row.get('AE', ''), row.get('AG', '')
    if name and city and account:
        add('management_account', name, name, city=city.upper(), account=account)

known = {e['name'].casefold() for e in entries.values() if e['category'] == 'destination'}
for row in hino_data[1:]:
    destination = row.get('C', '')
    if destination and destination.casefold() not in known:
        code = 'HF-' + sha256(destination.casefold().encode()).hexdigest()[:10].upper()
        add('destination', code, destination, description='Destino Hino-Flete')
        known.add(destination.casefold())

output = list(entries.values())
Path('/tmp/logistics-master-catalogs.json').write_text(json.dumps(output, ensure_ascii=False), encoding='utf-8')
from collections import Counter
print(dict(Counter(e['category'] for e in output)))
