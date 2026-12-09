// Live sync of the Master Board, after AOI core/live-sync.js performSync +
// loadTable(…, { silent: true }): every tick (useLiveSync, 20 s) fetches
//   1. api/sheet_data.php?zone=&sheet=&period=   (KPI, tab counts, rack)
//   2. api/boards.php                             (the table, patched in place)
// silently: no loading state, rows keyed by id stay mounted, changed rows
// flash once (livePatchRows' .is-live-flash).
// Like AOI's silent load, each step reads the state when it starts, skips a
// load the user already has on its way (that one brings fresh data), and an
// answer is applied only if it is still the newest request and the state
// still asks for the same query. A failed tick touches nothing on screen
// (AOI: "the table keeps what it has") and reports false / throws for the
// offline log. When the total shrank below the current page (boards deleted
// on another PC), the page is clamped like a user load and reloaded.
// Same data line as the user loads (useDataLine: line=spi on Master SPI).
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { getBoards, getSheetData } from '@/aoi/api/endpoints';
import { useDataLine } from '@/aoi/dataLine';
import { useLiveSync } from '@/aoi/useLiveSync';
import type { Topology } from '@/aoi/types';
import { boardsKey, boardsParams, rowKey, sheetKey, validBoards, type BoardState } from './boardQuery';
import type { LatestRequest } from './latestRequest';
import { zoneHasSheets } from './topology';
import type { BoardLoads } from './useBoardLoads';

const LIVE_FLASH_MS = 900;

// Run one silent request on `req`: undefined when a newer request superseded it.
async function silently<T>(req: LatestRequest, run: (signal: AbortSignal) => Promise<T>): Promise<{ value: T } | undefined> {
  const t = req.start();
  try {
    const value = await run(t.signal);
    if (!t.current()) return undefined;
    t.end();
    return { value };
  } catch (err) {
    if (!t.current()) return undefined; // aborted by a newer (user) load: not a failure
    t.end();
    throw err;
  }
}

export function useLiveRefetch(topology: Topology, stateRef: MutableRefObject<BoardState>, loads: BoardLoads) {
  const line = useDataLine();
  const [flashIds, setFlashIds] = useState<ReadonlySet<string>>(() => new Set());
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  const { reqs, tableRef, applySheet, applyTable } = loads;

  const refetch = useCallback(async (): Promise<boolean> => {
    // 1. sheet data — the "did the server answer" check, as in AOI
    let s = stateRef.current;
    if (!reqs.sheet.inflight) {
      const key = sheetKey(s);
      const res = await silently(reqs.sheet, (signal) =>
        getSheetData({ zone: s.zone, sheet: s.sheet, period: s.period || 'ALL' }, { signal }, line),
      );
      if (res) {
        const sd = res.value;
        if (!sd || sd.success !== true || !sd.data) return false;
        if (sheetKey(stateRef.current) === key) applySheet(sd.data);
      }
    }

    // 2. table (read the state again: the user may have moved on meanwhile)
    s = stateRef.current;
    if (!zoneHasSheets(topology, s.zone)) return true;
    if (!reqs.table.inflight) {
      const key = boardsKey(s);
      const res = await silently(reqs.table, (signal) => getBoards(boardsParams(s), { signal }, line));
      if (res) {
        const json = res.value;
        if (!validBoards(json)) return false;
        if (boardsKey(stateRef.current) === key) {
          const old = tableRef.current;
          const total = Number(json.total);
          const same =
            old.status === 'ready' && total === old.total && JSON.stringify(json.data) === JSON.stringify(old.rows);
          if (!same) {
            const before = old.status === 'ready' ? old.rows : [];
            if (applyTable(json, s, { silent: true }) && before.length > 0) {
              const oldSig = new Map(before.map((r) => [rowKey(r), JSON.stringify(r)]));
              const changed = new Set(json.data.filter((r) => oldSig.get(rowKey(r)) !== JSON.stringify(r)).map(rowKey));
              if (changed.size) {
                setFlashIds(changed);
                clearTimeout(flashTimer.current);
                flashTimer.current = setTimeout(() => setFlashIds(new Set()), LIVE_FLASH_MS);
              }
            }
          }
        }
      }
    }

    return true;
  }, [topology, stateRef, reqs, tableRef, applySheet, applyTable, line]);

  const st = stateRef.current;
  useLiveSync(`board:${st.zone}:${st.sheet}`, refetch);

  return flashIds;
}
