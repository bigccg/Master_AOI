// Defect Matrix (defect_matrix.html): the Defect Matrix
// section of the Master Board on a page of its own. A zone's All Size Magazine
// matrix has one row per D / G+D board, so it is heavy; the board page links
// here instead of drawing it under the table. The whole matrix is still shown
// at once (the point of the page): zone selector, status filter, Refresh.
// Zone / status are kept in the URL (?zone=&status=). AOI only: SPI / Dummy boards carry no defects.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { getBoardsMatrix } from '@/aoi/api/endpoints';
import { useBoardBootstrap } from '@/aoi/BootstrapContext';
import { useDataLine } from '@/aoi/dataLine';
import type { BoardsMatrixResponse } from '@/aoi/types';
import { HOME_PATH, pagePath } from '@/routes/config';
import DefectMatrix from '@/views/MasterBoard/components/DefectMatrix';
import type { MatrixView } from '@/views/MasterBoard/hooks/boardQuery';
import { LatestRequest } from '@/views/MasterBoard/hooks/latestRequest';
import { ALL_ZONES_KEY, normalizeZone, zoneHasSheets, zoneOptionLabel } from '@/views/MasterBoard/hooks/topology';

const STATUS_OPTIONS: [string, string][] = [
  ['ALL', 'ทั้งหมด / All (D + G+D)'],
  ['D', 'Defect (D)'],
  ['GD', 'Mixed (G+D)'],
];

const DefectMatrixPage = () => {
  const { data: boot } = useBoardBootstrap();
  const t = boot.topology;
  const line = useDataLine();
  const location = useLocation();
  const navigate = useNavigate();

  const q = new URLSearchParams(location.search);
  const zone = normalizeZone(t, q.get('zone') || boot.zone || t.defaultZone);
  const status = STATUS_OPTIONS.some(([v]) => v === q.get('status')) ? (q.get('status') as string) : 'ALL';

  const [view, setView] = useState<MatrixView>({ status: 'loading', rows: [], total: 0 });
  const [busy, setBusy] = useState(false);
  const [labels, setLabels] = useState<Record<string, string>>(boot.defectLabels);
  const [reload, setReload] = useState(0);
  const req = useRef(new LatestRequest()).current;
  useEffect(() => () => req.cancel(), [req]);

  const setParam = useCallback(
    (k: string, v: string) => {
      const next = new URLSearchParams(location.search);
      if (v && v !== 'ALL') next.set(k, v);
      else next.delete(k);
      const s = next.toString();
      navigate({ pathname: location.pathname, search: s ? `?${s}` : '' }, { replace: true });
    },
    [location.pathname, location.search, navigate],
  );

  const hasSheets = zoneHasSheets(t, zone);
  useEffect(() => {
    if (!hasSheets) {
      req.cancel();
      setView({ status: 'ready', rows: [], total: 0 });
      setBusy(false);
      return;
    }
    const ticket = req.start();
    setBusy(true);
    setView((v) => (v.rows.length === 0 ? { ...v, status: 'loading' } : v));
    const params: Record<string, string> = { zone, sheet: 'ALL' };
    if (status !== 'ALL') params.status = status;
    getBoardsMatrix(params, { signal: ticket.signal }, line)
      .then((json: BoardsMatrixResponse) => {
        if (!ticket.current()) return;
        ticket.end();
        if (!json || !Array.isArray(json.data)) throw new Error('Unexpected matrix response shape');
        if (json.defect_labels) setLabels(json.defect_labels);
        setView({ status: 'ready', rows: json.data, total: Number(json.total ?? json.data.length) });
        setBusy(false);
      })
      .catch((err: unknown) => {
        if (!ticket.current()) return;
        ticket.end();
        console.error('Failed to load Defect Matrix:', err);
        setView({ status: 'error', rows: [], total: 0 });
        setBusy(false);
      });
  }, [zone, status, hasSheets, line, reload, req]);

  const zones = t.zoneOrder.filter((k) => t.zones[k].active || k === zone);
  const backPath = line === 'aoi' ? HOME_PATH : pagePath(line);

  return (
    <div className="flex flex-col gap-4 text-base-content">
      <div className="card card-border border-base-300 bg-base-100 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 p-3">
          <TextField
            id="zone-select"
            select
            size="small"
            label="โซน / Zone:"
            value={zone}
            onChange={(e) => setParam('zone', e.target.value)}
            sx={{ minWidth: 220 }}
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
          >
            <option value={ALL_ZONES_KEY}>{zoneOptionLabel(t, ALL_ZONES_KEY)}</option>
            {zones.map((k) => (
              <option key={k} value={k}>
                {zoneOptionLabel(t, k)}
              </option>
            ))}
          </TextField>
          <TextField
            id="status-select"
            select
            size="small"
            label="สถานะ / Status:"
            value={status}
            onChange={(e) => setParam('status', e.target.value)}
            sx={{ minWidth: 200 }}
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
          >
            {STATUS_OPTIONS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </TextField>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={() => setReload((n) => n + 1)}
            startIcon={<RefreshCw size={14} aria-hidden="true" />}
            sx={{ textTransform: 'none', borderColor: 'divider' }}
          >
            Refresh
          </Button>
          <Link to={backPath} className="btn btn-sm btn-ghost ml-auto gap-1">
            <ArrowLeft size={14} aria-hidden="true" />
            {line === 'spi' ? 'Master SPI' : line === 'dummy' ? 'Master Dummy' : 'Master Board'}
          </Link>
        </div>
      </div>

      <DefectMatrix
        topology={t}
        zone={zone}
        view={view}
        busy={busy}
        defectLabels={labels}
        statusFilter={status}
        filtered={status !== 'ALL'}
        initialCount={null}
        onRetry={() => setReload((n) => n + 1)}
      />
    </div>
  );
};

export default DefectMatrixPage;
