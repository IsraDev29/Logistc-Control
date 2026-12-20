#!/usr/bin/env python3
"""Read the INFO sheet of the delivery workbook without modifying it."""
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import json
from xlsx_formulas import NS, cell_value, shared_strings, sheet_map

SOURCE = Path('/home/isradev/Descargas/admin/efectividad de entrega.xlsx')
OUTPUT = Path('/tmp/logistics-delivery-import.json')
CAPACITY = {'HINO': 350000, 'ISUZU': 90000, 'JAC': 100000, 'FLETE': 500000, 'FURGON': 1500000}

def number(value):
    try:
        return float(value) if value and not value.startswith('#') else None
    except (ValueError, TypeError):
        return None

def clock(value):
    n = number(value)
    if n is None or n == 0: return None
    minutes = round(n * 1440) % 1440
    return f'{minutes // 60:02d}:{minutes % 60:02d}'

with ZipFile(SOURCE) as archive:
    strings = shared_strings(archive)
    sheets = dict(sheet_map(archive))
    def rows(sheet):
        root = ET.fromstring(archive.read(sheets[sheet]))
        for row in root.findall('m:sheetData/m:row', NS):
            yield int(row.get('r')), {''.join(filter(str.isalpha, c.get('r'))): cell_value(c, strings) for c in row.findall('m:c', NS)}
    reasons = {d.get('AB'): (d.get('AC'), d.get('AD')) for _, d in rows('DATOS') if d.get('AB') and d.get('AC')}
    records = []
    for index, d in rows('INFO'):
        serial = number(d.get('A'))
        if serial is None or not d.get('D') or not d.get('G'): continue
        day = (date(1899, 12, 30) + timedelta(days=int(serial))).isoformat()
        reason = d.get('W') or 'OK'
        concept, area = reasons.get(reason, (None, None))
        truck = d['G'].strip().upper()
        records.append({'sourceRow': index, 'date': day, 'cd': d.get('C') or 'SIN CD', 'deliveryGroup': d['D'].strip(),
            'driverCount': int(number(d.get('E')) or 0), 'assistantCount': int(number(d.get('F')) or 0),
            'truckType': truck, 'capacity': number(d.get('H')) or 0, 'unitCapacity': CAPACITY.get(truck, number(d.get('H')) or 0),
            'capacityGroupId': None, 'hhRoute': d.get('I') or 'N/C', 'channel': d.get('J') or 'SIN CANAL',
            'invoicedPresale': number(d.get('K')) or 0, 'presaleCode': d.get('L') or 'N/C', 'destination': d.get('M') or 'Sin destino',
            'clientsCount': int(number(d.get('N')) or 0), 'routeStart': clock(d.get('O')), 'routeEnd': clock(d.get('P')),
            'km': number(d.get('R')) or 0, 'externalFreightCost': number(d.get('S')) or 0,
            'returnAmount': number(d.get('V')) or 0, 'returnReasonCode': reason,
            'returnConcept': (d.get('X') if d.get('X') and not d['X'].startswith('#') else concept) or 'Sin concepto',
            'returnArea': (d.get('Y') if d.get('Y') and not d['Y'].startswith('#') else area) or 'Sin área',
            'completeDeliveries': int(number(d.get('Z')) or 0),
            'cached': {k: number(d.get(c)) for k, c in {'totalMinutes':'Q','cpkFreightCost':'S','litersPerKm':'T','fuelCostPerKm':'U','deliveryEffectiveness':'AA','capacityPct':'AB','otif':'AC','baseSalary':'AD','breakfastAllowance':'AE','dinnerAllowance':'AF','overtimeCost':'AG','totalRouteCost':'AH','costPerDelivery':'AI','costPerKm':'AJ','revenuePerKm':'AK','profitabilityPerKm':'AL','timePerDeliveryMinutes':'AN','boxesDispatched':'AO','costPerBoxSent':'AP'}.items()},
            'profitabilityStatus': d.get('AM') if d.get('AM') and not d['AM'].startswith('#') else None})
    groups = defaultdict(list)
    for row in records:
        groups[tuple(row[k] for k in ['date','cd','deliveryGroup','truckType','hhRoute'])].append(row)
    for group in groups.values():
        if len(group) == 2 and sum(r['capacity'] for r in group) == group[0]['unitCapacity'] and sum(r['driverCount'] + r['assistantCount'] == 0 for r in group) == 1:
            for row in group: row['capacityGroupId'] = f"excel-cap-{min(r['sourceRow'] for r in group)}"
    OUTPUT.write_text(json.dumps(records, ensure_ascii=False), encoding='utf-8')
    print(json.dumps({'rows':len(records), 'sharedPairs':len({r['capacityGroupId'] for r in records if r['capacityGroupId']}), 'output':str(OUTPUT)}))
