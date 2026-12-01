import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { LiveSyncStatus } from '../hooks/useLiveSync';

export interface LiveSyncBannerState {
  status: LiveSyncStatus;
  onSyncNow?: () => void;
}

interface HeaderActionsContextValue {
  actions: React.ReactNode;
  setActions: (node: React.ReactNode) => void;
  liveSync: LiveSyncBannerState | null;
  setLiveSync: (state: LiveSyncBannerState | null) => void;
  adminModalOpen: boolean;
  openAdminModal: () => void;
  closeAdminModal: () => void;
}

const HeaderActionsContext = createContext<HeaderActionsContextValue | null>(null);

export const HeaderActionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [actions, setActions] = useState<React.ReactNode>(null);
  const [liveSync, setLiveSync] = useState<LiveSyncBannerState | null>(null);
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  const openAdminModal = useCallback(() => setAdminModalOpen(true), []);
  const closeAdminModal = useCallback(() => setAdminModalOpen(false), []);

  const value = useMemo<HeaderActionsContextValue>(
    () => ({
      actions,
      setActions,
      liveSync,
      setLiveSync,
      adminModalOpen,
      openAdminModal,
      closeAdminModal,
    }),
    [actions, liveSync, adminModalOpen, openAdminModal, closeAdminModal],
  );

  return <HeaderActionsContext.Provider value={value}>{children}</HeaderActionsContext.Provider>;
};

export function useHeaderActions(): HeaderActionsContextValue {
  const ctx = useContext(HeaderActionsContext);
  if (!ctx) {
    throw new Error('useHeaderActions must be used within HeaderActionsProvider');
  }
  return ctx;
}

/** Convenience hook for pages to publish toolbar controls to AppBar and clean up on unmount. */
export function usePageHeaderActions(node: React.ReactNode, syncState?: LiveSyncBannerState | null): void {
  const { setActions, setLiveSync } = useHeaderActions();

  useEffect(() => {
    setActions(node);
    return () => setActions(null);
  }, [node, setActions]);

  useEffect(() => {
    if (syncState !== undefined) {
      setLiveSync(syncState);
    }
    return () => setLiveSync(null);
  }, [syncState, setLiveSync]);
}
