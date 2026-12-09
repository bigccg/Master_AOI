// User-driven loads of the Master Board, after AOI:
//  - sheet-data.js refreshSheetData   api/sheet_data.php?zone=&sheet= on every zone / shelf switch
//  - data-table/loader.js loadTable    api/boards.php; page clamped to the last page; "truncated" warning
//    (the Defect Matrix has its own page: views/DefectMatrix)
// Each kind has one LatestRequest: a newer load aborts the one it supersedes,
// an answer is applied only while the state still asks for it (same query),
// and a load that never answers ends in the error view after LOAD_TIMEOUT_MS.
// The live-sync tick (useLiveRefetch) shares these requests and appliers.
// Every load goes to the page's data line (useDataLine: line=spi on Master SPI).
import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { getBoards, getSheetData } from '@/aoi/api/endpoints';
import { useDataLine } from '@/aoi/dataLine';
import { showFlash } from '@/aoi/flash';
import type { BoardsResponse, PeriodOption, SheetData, Topology } from '@/aoi/types';
import {
  boardsKey,
  boardsParams,
  clampedPage,
  sheetKey,
  validBoards,
  type BoardState,
  type TableView,
} from './boardQuery';
import { LatestRequest } from './latestRequest';
import { zoneHasSheets } from './topology';

type Args = {
  topology: Topology;
  state: BoardState;
  stateRef: MutableRefObject<BoardState>;
  setState: Dispatch<SetStateAction<BoardState>>;
  reloadToken: number;
  initialDefectLabels: Record<string, string>;
};

export function useBoardLoads({ topology, state, stateRef, setState, reloadToken, initialDefectLabels }: Args) {
  const line = useDataLine();
  const [sheetData, setSheetData] = useState<SheetData | null>(null);
  const [table, setTable] = useState<TableView>({ status: 'loading', rows: [], total: 0 });
  const [tableBusy, setTableBusy] = useState(true);
  const [periodOptions, setPeriodOptions] = useState<PeriodOption[] | null>(null);
  const [defectLabels, setDefectLabels] = useState<Record<string, string>>(initialDefectLabels);

  const reqs = useRef({ sheet: new LatestRequest(), table: new LatestRequest() }).current;
  useEffect(
    () => () => {
      reqs.sheet.cancel();
      reqs.table.cancel();
    },
    [reqs],
  );
  const tableRef = useRef(table);
  tableRef.current = table;

  // ── appliers (shared with the live tick) ──
  const applySheet = useCallback((data: SheetData) => {
    setSheetData(data);
    if (data.defect_labels) setDefectLabels(data.defect_labels);
  }, []);

  // false = the page had to be clamped (a new load follows), nothing applied
  const applyTable = useCallback(
    (json: BoardsResponse, s: BoardState, opts: { silent: boolean }): boolean => {
      const total = Number(json.total);
      const page = clampedPage(s, total);
      if (page !== null) {
        setState((cur) => ({ ...cur, page }));
        return false;
      }
      setTable({ status: 'ready', rows: json.data, total });
      setTableBusy(false);
      if (!opts.silent && Array.isArray(json.period_options)) setPeriodOptions(json.period_options);
      if (!opts.silent && json.truncated) {
        showFlash(
          'warn',
          `แสดง ${json.data.length} รายการแรกจากทั้งหมด ${total} รายการ กรุณาระบุคำค้นหาเพิ่มเติม / Showing first ${json.data.length} of ${total} — refine your search.`,
        );
      }
      return true;
    },
    [setState],
  );

  // ── sheet data ──
  useEffect(() => {
    const s = stateRef.current;
    const key = sheetKey(s);
    const t = reqs.sheet.start();
    getSheetData({ zone: s.zone, sheet: s.sheet }, { signal: t.signal }, line)
      .then((json) => {
        if (!t.current()) return;
        t.end();
        if (!json || !json.success || !json.data) throw new Error('Invalid sheet data');
        if (sheetKey(stateRef.current) === key) applySheet(json.data);
      })
      .catch((err: unknown) => {
        if (!t.current()) return;
        t.end();
        console.error('Failed to refresh sheet data:', err);
      });
  }, [state.zone, state.sheet, reloadToken, reqs, stateRef, applySheet, line]);

  // ── data table ──
  const tableQuery = boardsKey(state);
  useEffect(() => {
    const s = stateRef.current;
    // Fast path: the zone has no sheets configured yet
    if (!zoneHasSheets(topology, s.zone)) {
      reqs.table.cancel();
      setTable({ status: 'ready', rows: [], total: 0 });
      setTableBusy(false);
      return;
    }
    const key = boardsKey(s);
    const t = reqs.table.start();
    setTableBusy(true);
    setTable((v) => (v.rows.length === 0 && v.status !== 'loading' ? { ...v, status: 'loading' } : v));

    getBoards(boardsParams(s), { signal: t.signal }, line)
      .then((json) => {
        if (!t.current() || boardsKey(stateRef.current) !== key) return;
        t.end();
        if (!validBoards(json)) throw new Error('Unexpected response shape');
        applyTable(json, s, { silent: false });
      })
      .catch((err: unknown) => {
        if (!t.current()) return;
        t.end();
        console.error(err);
        setTable({ status: 'error', rows: [], total: 0 });
        setTableBusy(false);
      });
  }, [tableQuery, reloadToken, topology, reqs, stateRef, applyTable, line]);

  return {
    reqs,
    sheetData,
    table,
    tableRef,
    setTable,
    tableBusy,
    setTableBusy,
    periodOptions,
    defectLabels,
    applySheet,
    applyTable,
  };
}

export type BoardLoads = ReturnType<typeof useBoardLoads>;
