import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AdminAuthMeta, BootstrapResponse } from '../types/bootstrap';
import type { TopologyData } from '../types/topology';
import {
  registerCsrfBridge,
  registerSessionSyncBridge,
} from '../utility/Service/API/apiClient';
import { fetchBootstrap } from '../utility/Service/API/bootstrapApi';
import {
  EMPTY_TOPOLOGY,
  insertBlockedReason as computeInsertBlockedReason,
  normalizeZone as computeNormalizeZone,
  resolveSheetInZone as computeResolveSheetInZone,
  zoneOptionLabel as computeZoneOptionLabel,
  zoneSheets as computeZoneSheets,
} from '../utility/topologyHelpers';

export interface BootstrapContextValue {
  data: BootstrapResponse | null;
  loading: boolean;
  error: string | null;
  csrfToken: string;
  isAdmin: boolean;
  adminAuth: AdminAuthMeta;
  topology: TopologyData;
  refreshBootstrap: () => Promise<BootstrapResponse | null>;
  applyTopology: (next: TopologyData) => void;
  updateCsrf: (token: string) => void;
  setAdminState: (isAdmin: boolean, adminAuth?: AdminAuthMeta) => void;
  normalizeZone: (z: string | null | undefined) => string;
  zoneSheets: (z: string, includeDisabled?: boolean) => string[];
  resolveSheetInZone: (z: string, sh: string | null | undefined) => string;
  insertBlockedReason: (z: string, sh: string) => string;
  zoneOptionLabel: (z: string) => string;
}

const DEFAULT_ADMIN_AUTH: AdminAuthMeta = {
  mode: 'password_only',
  ip_allowed: false,
  ip_signed_out: false,
};

const BootstrapContext = createContext<BootstrapContextValue | null>(null);

export const BootstrapProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<BootstrapResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [csrfToken, setCsrfToken] = useState<string>('');
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [adminAuth, setAdminAuth] = useState<AdminAuthMeta>(DEFAULT_ADMIN_AUTH);
  const [topology, setTopology] = useState<TopologyData>(EMPTY_TOPOLOGY);

  const csrfRef = useRef<string>('');
  const refreshInFlightRef = useRef<Promise<BootstrapResponse | null> | null>(null);

  const updateCsrf = useCallback((token: string) => {
    if (!token) return;
    csrfRef.current = token;
    setCsrfToken(token);
  }, []);

  const refreshBootstrap = useCallback(async (): Promise<BootstrapResponse | null> => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }
    const job = (async (): Promise<BootstrapResponse | null> => {
      try {
        setError(null);
        const res = await fetchBootstrap();
        setData(res);
        if (res.csrf) {
          csrfRef.current = res.csrf;
          setCsrfToken(res.csrf);
        }
        setIsAdmin(Boolean(res.is_admin));
        setAdminAuth(res.admin_auth ?? DEFAULT_ADMIN_AUTH);
        setTopology(res.topology ?? EMPTY_TOPOLOGY);
        return res;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลระบบได้ / Failed to bootstrap app';
        setError(msg);
        return null;
      } finally {
        refreshInFlightRef.current = null;
        setLoading(false);
      }
    })();
    refreshInFlightRef.current = job;
    return job;
  }, []);

  useEffect(() => {
    registerCsrfBridge(() => csrfRef.current, updateCsrf);
    registerSessionSyncBridge(() => {
      void refreshBootstrap();
    });
    return () => {
      registerSessionSyncBridge(null);
    };
  }, [updateCsrf, refreshBootstrap]);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  const applyTopology = useCallback((next: TopologyData) => {
    setTopology(next);
    setData((prev) => (prev ? { ...prev, topology: next } : prev));
  }, []);

  const setAdminState = useCallback((nextIsAdmin: boolean, nextMeta?: AdminAuthMeta) => {
    setIsAdmin(nextIsAdmin);
    if (nextMeta) {
      setAdminAuth(nextMeta);
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            is_admin: nextIsAdmin,
            admin_auth: nextMeta ?? prev.admin_auth,
          }
        : prev,
    );
  }, []);

  const normalizeZone = useCallback(
    (z: string | null | undefined) => computeNormalizeZone(topology, z),
    [topology],
  );
  const zoneSheets = useCallback(
    (z: string, includeDisabled = false) => computeZoneSheets(topology, z, includeDisabled),
    [topology],
  );
  const resolveSheetInZone = useCallback(
    (z: string, sh: string | null | undefined) => computeResolveSheetInZone(topology, z, sh),
    [topology],
  );
  const insertBlockedReason = useCallback(
    (z: string, sh: string) => computeInsertBlockedReason(topology, z, sh),
    [topology],
  );
  const zoneOptionLabel = useCallback(
    (z: string) => computeZoneOptionLabel(topology, z),
    [topology],
  );

  const value = useMemo<BootstrapContextValue>(
    () => ({
      data,
      loading,
      error,
      csrfToken,
      isAdmin,
      adminAuth,
      topology,
      refreshBootstrap,
      applyTopology,
      updateCsrf,
      setAdminState,
      normalizeZone,
      zoneSheets,
      resolveSheetInZone,
      insertBlockedReason,
      zoneOptionLabel,
    }),
    [
      data,
      loading,
      error,
      csrfToken,
      isAdmin,
      adminAuth,
      topology,
      refreshBootstrap,
      applyTopology,
      updateCsrf,
      setAdminState,
      normalizeZone,
      zoneSheets,
      resolveSheetInZone,
      insertBlockedReason,
      zoneOptionLabel,
    ],
  );

  return <BootstrapContext.Provider value={value}>{children}</BootstrapContext.Provider>;
};

export function useBootstrap(): BootstrapContextValue {
  const ctx = useContext(BootstrapContext);
  if (!ctx) {
    throw new Error('useBootstrap must be used within a BootstrapProvider');
  }
  return ctx;
}
