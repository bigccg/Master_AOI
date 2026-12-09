#!/usr/bin/env python3
"""Reads the "Shelf Master AOI" Excel files (001 General, 005 AIXZ-SERIES, 006 KITZ-Automotive,
007 ICIZ-Automotive) and writes one JSON file for scripts/import-shelf-files.php.

  python3 scripts/shelf-files-to-json.py <folder> <out.json>

Also read: 004.All together master AOI.xlsx (every AOI board with its Defect marks, Side, Board Type and real date; its
Defects win over the marks of the other files) and 002.Run number Master AOI 2026.xlsx (the real date of every board, and the defect marks of
the boards ticked month by month: they fill the Defects of D / G+D boards the shelf files leave empty) and the SPI / Dummy
shelf masters 01 (KITZ) and 02 (ICIZ), written under "lines".

Only the standard library is used. Sheets with no Number Code (the Z1-Z3 Bare lists), the TOTAL
roll-ups, Sheet1 and the duplicate "CA 150" of the Automotive files are not boards and are listed under "skipped".
"""
import collections, glob, json, os, re, sys, zipfile
import xml.etree.ElementTree as ET

M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'

# file prefix -> zone, and sheet name in the file -> (sheet key, shelf prefix)
PLAN = {
    '001': ('General', {'CA 150': ('CA150', 'CA'), 'CB 200': ('CB200', 'CB'), 'CC 250': ('CC250', 'CC'), 'CD300': ('CD300', 'CD'),
                        'A150_Gen': ('A150_Gen', 'A'), 'B200_Gen': ('B200_Gen', 'B'), 'C250_Gen': ('C250_Gen', 'C')}),
    '005': ('AIXZ', {'A1_150': ('A1_150', 'AI'), 'A2_200': ('A2_200', 'AI'), 'A3_250': ('A3_250', 'AI')}),
    '006': ('Automotive', {'T1': ('T1', 'T')}),
    '007': ('Automotive', {'P1_350': ('P1_350', 'P'), 'P2_150': ('P2_150', 'P'), 'P3_250': ('P3_250', 'P'), 'P4_200': ('P4_200', 'P')}),
}
# defect columns (sub-header number in the file) that have a code in the app; the others become the remark of Other
CODES = {1, 2, 3, 4, 5, 6, 7, 11, 13, 14, 17, 18, 20}
BOARD_TYPE = {'AL': 'Aluminum', 'ALUMINUM': 'Aluminum', 'ES3261A': 'ES3261A', 'L67068': 'L67068'}


def col(ref):
    n = 0
    for ch in re.match(r'[A-Z]+', ref).group():
        n = n * 26 + ord(ch) - 64
    return n


def load(path):
    z = zipfile.ZipFile(path)
    ss = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall(M + 'si'):
            ss.append(''.join(t.text or '' for t in si.iter(M + 't')))
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    out = {}
    for s in wb.find(M + 'sheets'):
        tgt = rels[s.get(R + 'id')].lstrip('/')
        tgt = tgt if tgt.startswith('xl/') else 'xl/' + tgt
        rows = {}
        for r in ET.fromstring(z.read(tgt)).iter(M + 'row'):
            cells = {}
            for c in r.findall(M + 'c'):
                v = c.find(M + 'v')
                t = c.get('t')
                if t == 'inlineStr':
                    val = ''.join(x.text or '' for x in c.iter(M + 't'))
                elif v is None:
                    continue
                else:
                    val = ss[int(v.text)] if t == 's' else v.text
                if val is not None and val.strip() != '':
                    cells[col(c.get('r'))] = val.strip()
            if cells:
                rows[int(r.get('r'))] = cells
        out[s.get('name').strip()] = rows
    return out


def norm(s):
    return re.sub(r'\s+', ' ', s).strip()


def parse_sheet(rows, skipped_rows):
    hr = next((r for r in sorted(rows)[:4] if 'Shelf' in rows[r].values() and 'Number Code' in [norm(v) for v in rows[r].values()]), None)
    if hr is None:
        return None
    head = {norm(v).upper(): k for k, v in rows[hr].items()}
    c_code, c_shelf, c_prod = head['NUMBER CODE'], head['SHELF'], head['PRODUCT']
    c_side, c_type = head.get('SIDE'), head.get('BOARD TYPE')
    c_g, c_d, c_gd = head['MASTER GOOD/SHEET'], head['MASTER DEFECT/SHEET'], head['GOOD+ DEFECT/SHEET']
    c_other = c_gd + 1
    # sub-header row: a number above each defect column (KITZ / ICIZ files only)
    sub = rows.get(hr + 1, {})
    dcols = {k: int(v) for k, v in sub.items() if v.isdigit() and k > c_other}
    names = {k: norm(rows[hr].get(k, '')) for k in dcols}
    boards = []
    for r in sorted(rows):
        if r <= hr + (1 if dcols else 0):
            continue
        c = rows[r]
        code = c.get(c_code, '')
        if not code.startswith('AOI-'):
            if c.get(c_prod):
                skipped_rows.append((r, 'product without Number Code', c.get(c_shelf, ''), c.get(c_prod, '')))
            continue
        m = re.search(r'(\d+)$', c.get(c_shelf, ''))
        if not m:
            skipped_rows.append((r, 'no shelf number', code, c.get(c_shelf, '')))
            continue
        flags = {k for k in (c_g, c_d, c_gd) if c.get(k)}
        status = ''
        if c_gd in flags:
            status = 'GD'
        elif c_d in flags:
            status = 'D'
        elif c_g in flags:
            status = 'G'
        other = c.get(c_other, '').upper()
        pcs = {'BARE': 'Bare', 'BAD MARK': 'Bad Mark'}.get(other, '')
        codes, remarks = set(), []
        if other == 'NON COMP':
            codes.add(3)
        for k, num in dcols.items():
            if c.get(k, '').upper() == 'P':
                if num in CODES:
                    codes.add(num)
                elif num != 22:
                    remarks.append(names[k])
        defects = ','.join(str(x) for x in sorted(codes))
        text = '; '.join(remarks)
        if text:
            defects += (',' if defects else '') + 'OTHER:' + text
        elif 22 in [dcols[k] for k in dcols if c.get(k, '').upper() == 'P']:
            defects += (',' if defects else '') + 'OTHER'
        ym = re.match(r'AOI-P1-(\d\d)-(\d\d)-', code)
        side = c.get(c_side, '') if c_side else ''
        boards.append({
            'code': code, 'shelf_no': int(m.group(1)), 'product': c.get(c_prod, ''),
            'board_type': BOARD_TYPE.get(c.get(c_type, '').upper(), 'Standard PCB') if c_type else 'Standard PCB',
            'status': '' if pcs else status, 'pcs_status': pcs, 'side': side if side in ('F-Side', 'B-Side') else 'F-Side',
            'defects': '' if (pcs or status in ('', 'G')) else defects,
            'created_at': f'20{ym.group(1)}-{ym.group(2)}-20 00:00:00' if ym else None, 'row': r,
        })
    return boards


DEFECT_NAME_FALLBACK = {22: None}


def serial_to_date(n):
    import datetime
    return (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(float(n)))).isoformat() + ' 00:00:00'


def overlay_run_number(folder, boards, problems):
    """002 Run number: real dates for every board; defects of D / G+D boards that still have none."""
    path = os.path.join(folder, '002.Run number Master AOI 2026.xlsx')
    if not os.path.isfile(path):
        return {'dates': 0, 'defects': 0}
    wb = load(path)
    by = {b['code']: b for b in boards}
    dates = filled = 0
    for r, c in wb.get('รวมShelf No', {}).items():
        code = c.get(1, '')
        if code in by and c.get(3, '').replace('.', '', 1).isdigit():
            by[code]['created_at'] = serial_to_date(c[3])
            dates += 1
    for name, rows in wb.items():
        if name not in ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'):
            continue
        sub = rows.get(4, {})
        dcols = {k: int(v) for k, v in sub.items() if v.isdigit() and k >= 11}
        names = {k: norm(rows.get(3, {}).get(k, '')) for k in dcols}
        for r, c in rows.items():
            code = c.get(1, '')
            b = by.get(code)
            if r <= 4 or b is None or b['status'] not in ('D', 'GD') or b['defects']:
                continue
            marked = [k for k in dcols if c.get(k, '').strip() in ('ü', 'P', 'p')]
            codes = sorted({dcols[k] for k in marked if dcols[k] in CODES})
            remarks = [names[k] for k in marked if dcols[k] not in CODES and dcols[k] != 22]
            text = '; '.join(remarks)
            d = ','.join(str(x) for x in codes)
            if text:
                d += (',' if d else '') + 'OTHER:' + text
            elif any(dcols[k] == 22 for k in marked):
                d += (',' if d else '') + 'OTHER'
            if d:
                b['defects'] = d
                filled += 1
    return {'dates': dates, 'defects': filled}


def overlay_all_together(folder, boards, problems):
    """004 All together master AOI: Defect marks (a mark is "ü" or "P" under the defect number of the sub-header row),
    Side, Board Type, the real date and, where it differs, the Board Classification of each board. A Number Code listed twice is matched by its shelf."""
    path = os.path.join(folder, '004.All together master AOI.xlsx')
    if not os.path.isfile(path):
        return {'matched': 0, 'defects': 0, 'status_differs': []}
    tm = load(path).get('TOTAL MASTER', {})
    hdr, sub = tm.get(1, {}), tm.get(2, {})
    dcols = {k: int(v) for k, v in sub.items() if v.isdigit() and k >= 11}
    names = {k: norm(hdr.get(k, '')) for k in dcols}
    by_code = collections.defaultdict(list)
    for r, c in tm.items():
        if r > 2 and c.get(1, '').startswith('AOI-'):
            by_code[c[1]].append(c)
    matched = filled = 0
    differs = []
    for b in boards:
        rows = by_code.get(b['code'], [])
        if len(rows) > 1:
            rows = [c for c in rows if c.get(2, '').replace('_', '') == b['shelf']] or rows[:1]
        if not rows:
            continue
        c = rows[0]
        matched += 1
        if c.get(3, '').replace('.', '', 1).isdigit():
            b['created_at'] = serial_to_date(c[3])
        if c.get(5) in ('F-Side', 'B-Side'):
            b['side'] = c[5]
        if BOARD_TYPE.get(c.get(6, '').upper()):
            b['board_type'] = BOARD_TYPE[c[6].upper()]
        st = 'GD' if c.get(9) else 'D' if c.get(8) else 'G' if c.get(7) else ''
        if st and b['status'] and st != b['status'] and not b['pcs_status']:
            differs.append([b['code'], 'shelf files: ' + b['status'], '004: ' + st])
            b['status'] = st  # 004 is the newer master; Defects only fit a D / G+D board
            if st == 'G':
                b['defects'] = ''
        marked = [k for k in dcols if c.get(k, '').strip() in ('\u00fc', 'P', 'p')]
        if not marked or b['status'] not in ('D', 'GD'):
            continue
        codes = sorted({dcols[k] for k in marked if dcols[k] in CODES})
        remarks = [names[k] for k in marked if dcols[k] not in CODES and dcols[k] != 22]
        d = ','.join(str(x) for x in codes)
        if remarks:
            d += (',' if d else '') + 'OTHER:' + '; '.join(remarks)
        elif any(dcols[k] == 22 for k in marked):
            d += (',' if d else '') + 'OTHER'
        if d and d != b['defects']:
            b['defects'] = d
            filled += 1
    return {'matched': matched, 'defects': filled, 'status_differs': differs}


# SPI / Dummy shelf masters: file -> [(sheet in file, line, sheet key, shelf prefix)]; the codes decide the line
LINE_PLAN = {
    '01': [('SPI', 'spi', 'ST', 'ST'), ('DUMMY', 'dummy', 'DT', 'DT')],
    '02': [('200', None, '{}1_200', None), ('150', None, '{}2_150', None), ('350', None, '{}3_350', None), ('250', None, '{}4_250', None)],
}
LINE_OF = {'SPI': 'spi', 'DUM': 'dummy'}


def parse_lines(folder, problems):
    lines = {'spi': {'sheets': [], 'boards': []}, 'dummy': {'sheets': [], 'boards': []}}
    for path in sorted(glob.glob(os.path.join(folder, '0[12].Shelf Master SPI*.xlsx'))):
        wb = load(path)
        for name, rows in wb.items():
            hr = next((r for r in sorted(rows)[:3] if 'Number Code' in [norm(v) for v in rows[r].values()]), None)
            if hr is None or name in ('CA 150', 'Sheet1', 'TOTAL'):
                continue
            head = {norm(v).upper(): k for k, v in rows[hr].items()}
            per = collections.defaultdict(list)
            for r in sorted(rows):
                c = rows[r]
                code = c.get(head['NUMBER CODE'], '')
                m = re.match(r'(SPI|DUM)-P1-(\d\d)-(\d\d)-\d+$', code)
                n = re.search(r'(\d+)$', c.get(head['SHELF'], ''))
                if r <= hr or not m or not n:
                    if r > hr and c.get(head['PRODUCT']) and not m:
                        problems.append(['lines:' + name, r, 'product without Number Code', c.get(head['SHELF'], ''), c.get(head['PRODUCT'], '')])
                    continue
                line = LINE_OF[m.group(1)]
                shelf = c.get(head['SHELF'], '')
                if os.path.basename(path)[:2] == '01':
                    key, prefix = ('ST', 'ST') if line == 'spi' else ('DT', 'DT')
                else:
                    num = re.match(r'([A-Z])(\d)_', shelf)
                    key = f'{num.group(1)}{num.group(2)}_{name}'
                    prefix = num.group(1)
                side = c.get(head['SIDE'], '')
                per[(line, key, prefix)].append({
                    'code': code, 'shelf_no': int(n.group(1)), 'product': c.get(head['PRODUCT'], ''), 'sheet': key, 'zone': 'Automotive',
                    'shelf': f'{prefix}{n.group(1)}', 'board_type': BOARD_TYPE.get(c.get(head['BOARD TYPE'], '').upper(), 'Standard PCB'),
                    'status': '', 'pcs_status': '', 'defects': '', 'side': side if side in ('F-Side', 'B-Side') else 'F-Side',
                    'created_at': f'20{m.group(2)}-{m.group(3)}-20 00:00:00', 'row': r, 'file': os.path.basename(path)[:2],
                })
            for (line, key, prefix), bs in per.items():
                lines[line]['sheets'].append({'key': key, 'zone': 'Automotive', 'prefix': prefix, 'boards': len(bs)})
                lines[line]['boards'].extend(bs)
    for line, d in lines.items():
        seen_c, seen_s = {}, {}
        for b in d['boards']:
            for dd, k, what in ((seen_c, b['code'], 'duplicate Number Code'), (seen_s, (b['sheet'], b['shelf_no']), 'duplicate shelf')):
                if k in dd:
                    problems.append([line + ':' + b['sheet'], b['row'], what, str(k), dd[k]])
                dd[k] = b['sheet'] + ':' + str(b['row'])
    return lines


def main():
    folder, out = sys.argv[1], sys.argv[2]
    result = {'zones': {}, 'sheets': [], 'boards': [], 'skipped': [], 'problems': []}
    for path in sorted(glob.glob(os.path.join(folder, '00[1567].Shelf Master AOI *.[xX][lL][sS][xX]'))):
        if re.search(r' \(\d+\)\.[xX][lL][sS][xX]$', path):
            continue  # a copy of the same file saved by the browser
        zone, plan = PLAN.get(os.path.basename(path)[:3], (None, {}))
        if zone is None:
            result['skipped'].append((os.path.basename(path), 'not in the plan'))
            continue
        wb = load(path)
        for name, rows in wb.items():
            if name not in plan:
                result['skipped'].append((os.path.basename(path)[:3], name))
                continue
            key, prefix = plan[name]
            sk = []
            boards = parse_sheet(rows, sk) or []
            for s in sk:
                result['problems'].append([key, *s])
            result['sheets'].append({'key': key, 'zone': zone, 'prefix': prefix, 'file': os.path.basename(path)[:3], 'boards': len(boards)})
            for b in boards:
                b.update(zone=zone, sheet=key, shelf=f'{prefix}{b["shelf_no"]}')
                result['boards'].append(b)
    result['run_number'] = overlay_run_number(folder, result['boards'], result['problems'])
    result['all_together'] = overlay_all_together(folder, result['boards'], result['problems'])
    result['lines'] = parse_lines(folder, result['problems'])
    seen_code, seen_shelf = {}, {}
    for b in result['boards']:
        for d, k, what in ((seen_code, b['code'], 'duplicate Number Code'), (seen_shelf, (b['sheet'], b['shelf_no']), 'duplicate shelf')):
            if k in d:
                result['problems'].append([b['sheet'], b['row'], what, str(k), d[k]])
            d[k] = b['sheet'] + ':' + str(b['row'])
    json.dump(result, open(out, 'w'), ensure_ascii=False, indent=1)
    c = collections.Counter((b['sheet'], b['status'] or b['pcs_status']) for b in result['boards'])
    print('boards', len(result['boards']), 'sheets', len(result['sheets']))
    for s in result['sheets']:
        print(' ', s['zone'], s['key'], s['boards'])
    print('problems', len(result['problems']))
    for p in result['problems'][:30]:
        print('  ', p)
    print('run number', result['run_number'])
    at = result['all_together']
    print('all together', at['matched'], 'matched,', at['defects'], 'defect lists set; status differs:', at['status_differs'])
    dg = [b for b in result['boards'] if b['status'] in ('D', 'GD')]
    print('D / G+D boards:', len(dg), 'without Defects:', sum(1 for b in dg if not b['defects']))
    for line, d in result['lines'].items():
        print(line, len(d['boards']), 'boards', [(s['key'], s['boards']) for s in d['sheets']])
    print('skipped', result['skipped'])


main()
