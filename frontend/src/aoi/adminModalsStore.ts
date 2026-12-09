// Which administrator window is open: the Zone & Shelf manager (AOI
// openTopologyManager) or the backup window (openBackupManager); at most one.
// Opened by the app bar buttons and ?manage=1 / ?backup=1 (aoi/AoiShell.tsx),
// closed by the windows themselves. Same pattern as adminLoginStore.ts.

export type AdminModal = 'topology' | 'backup';
type Listener = () => void;

let open: AdminModal | null = null;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

export function openAdminModal(which: AdminModal): void {
  open = which;
  emit();
}

export function closeAdminModal(): void {
  open = null;
  emit();
}

export const openAdminModalNow = (): AdminModal | null => open;

export function subscribeAdminModal(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
