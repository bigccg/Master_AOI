// "The board data changed on the server" — after an administrator saved zones /
// shelves or restored a backup. AOI then calls loadTable() / refreshSheetData()
// (applyTopology, bmConfirmRestore); here the page that shows the data listens
// (views/MasterBoard/main/Page.tsx: reload table + sheet data) and the windows
// emit. The bootstrap (topology, tabs) is refreshed separately by the caller.

type Listener = () => void;
const listeners = new Set<Listener>();

export function emitDataChanged(): void {
  listeners.forEach((l) => l());
}

export function onDataChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
