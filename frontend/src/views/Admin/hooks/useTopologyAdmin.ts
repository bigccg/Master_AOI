// Administrator console — the data side: loads api/topology.php for one data line and runs the row
// actions (enable / disable / delete) through the same service and the same confirm copy as the
// Zone & Shelf manager window. After a write the bootstrap is refreshed and emitDataChanged() tells
// open pages to reload, exactly as TopologyManager does.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminAuthError } from '@/aoi/api/client';
import { getTopologyManager, postTopology } from '@/aoi/api/endpoints';
import { useBootstrapState } from '@/aoi/BootstrapContext';
import { emitDataChanged } from '@/aoi/dataEvents';
import type { DataLine } from '@/aoi/dataLine';
import { showFlash } from '@/aoi/flash';
import { MSG } from '@/aoi/messages';
import type { WriteResult } from '@/aoi/types';
import { TM_CONFIRM, findSheet, findZone, type TmAsk, type TmData } from '@/views/MasterBoard/hooks/topologyForm';

export type Phase = 'loading' | 'ready' | 'auth' | 'error';

export function useTopologyAdmin(line: DataLine) {
  const { refresh } = useBootstrapState();
  const [data, setData] = useState<TmData | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [authMsg, setAuthMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<{ ask: TmAsk; resolve: (ok: boolean) => void } | null>(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setPhase('loading');
    try {
      const res = await getTopologyManager(line);
      if (mine !== seq.current) return;
      if (!res.success) throw new Error('load');
      setData(res.data as TmData);
      setPhase('ready');
    } catch (err) {
      if (mine !== seq.current) return;
      if (err instanceof AdminAuthError) {
        setAuthMsg(err.message);
        setPhase('auth');
      } else {
        console.error(err);
        setPhase('error');
      }
    }
  }, [line]);

  useEffect(() => {
    void load();
  }, [load]);

  const onAuth = useCallback((msg: string) => {
    setAuthMsg(msg);
    setPhase('auth');
  }, []);

  // after a successful write: new manager data, toast; the pages behind catch up
  const wrote = useCallback(
    (res: WriteResult) => {
      setData(res.data as TmData);
      showFlash('ok', String(res.message ?? ''));
      void (async () => {
        try {
          await refresh();
        } catch (err) {
          console.error('Topology: bootstrap refresh failed:', err);
        }
        emitDataChanged();
      })();
    },
    [refresh],
  );

  const confirmAsk = (a: TmAsk) => new Promise<boolean>((resolve) => setAsk({ ask: a, resolve }));
  const answer = (ok: boolean) => {
    ask?.resolve(ok);
    setAsk(null);
  };

  // action: zone-disable | zone-enable | zone-delete | sheet-disable | sheet-enable | sheet-delete
  // resolves true when the server accepted it
  const act = async (action: string, key: string): Promise<boolean> => {
    if (!data || busy) return false;
    const [sheet, sheetZone] = action.startsWith('sheet') ? findSheet(data, key) : [null, null];
    const zone = action.startsWith('zone') ? findZone(data, key) : sheetZone;
    if (!zone) return false;
    let payload: Record<string, unknown>;
    let name: string;
    let want: TmAsk | null = null;
    switch (action) {
      case 'zone-disable': name = 'zone_update'; payload = { zone_key: key, is_active: 0 }; want = TM_CONFIRM.zoneDisable(key, zone.records); break;
      case 'zone-enable': name = 'zone_update'; payload = { zone_key: key, is_active: 1 }; break;
      case 'zone-delete': name = 'zone_delete'; payload = { zone_key: key }; want = TM_CONFIRM.zoneDelete(key); break;
      case 'sheet-disable': name = 'sheet_update'; payload = { sheet_key: key, is_active: 0 }; want = TM_CONFIRM.sheetDisable(key, sheet?.records ?? 0); break;
      case 'sheet-enable': name = 'sheet_update'; payload = { sheet_key: key, is_active: 1 }; break;
      case 'sheet-delete': name = 'sheet_delete'; payload = { sheet_key: key }; want = TM_CONFIRM.sheetDelete(key); break;
      default: return false;
    }
    if (want && !(await confirmAsk(want))) return false;
    setBusy(true);
    try {
      const res = await postTopology(name, payload, line);
      if (res.success) {
        wrote(res);
        return true;
      }
      showFlash('err', (res.errors?.length ? res.errors : [MSG.networkError])[0]);
    } catch (err) {
      if (err instanceof AdminAuthError) onAuth(err.message);
      else {
        console.error(err);
        showFlash('err', MSG.networkError);
      }
    } finally {
      setBusy(false);
    }
    return false;
  };

  return { data, phase, authMsg, busy, ask, answer, act, load, wrote, onAuth };
}
