// "Newest request wins" for one kind of load (table, matrix, sheet data), after
// AOI's reqSeq + AbortController in data-table/loader.js / defect-matrix.js:
//  - start() aborts the request it supersedes and returns a ticket;
//  - ticket.current() is false once a newer request started (its answer is dropped);
//  - every request is aborted after LOAD_TIMEOUT_MS, so a stalled server ends
//    in the AOI error view (with Retry) instead of "Loading" forever
//    (AOI itself sets no timeout; a stalled fetch there spins until reload);
//  - inflight: a request is on its way (live sync then leaves this load alone).
export const LOAD_TIMEOUT_MS = 30000;

export type Ticket = {
  signal: AbortSignal;
  current: () => boolean;
  // the request settled (call once, whatever the outcome)
  end: () => void;
};

export class LatestRequest {
  private seq = 0;
  private ctrl: AbortController | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  inflight = false;

  start(timeoutMs = LOAD_TIMEOUT_MS): Ticket {
    this.cancel();
    const seq = ++this.seq;
    const ctrl = new AbortController();
    this.ctrl = ctrl;
    this.inflight = true;
    this.timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const current = () => seq === this.seq;
    return {
      signal: ctrl.signal,
      current,
      end: () => {
        if (!current()) return;
        clearTimeout(this.timer);
        this.inflight = false;
        this.ctrl = null;
      },
    };
  }

  // drop whatever is on its way (a newer state needs no request, or unmount)
  cancel(): void {
    clearTimeout(this.timer);
    this.ctrl?.abort();
    this.ctrl = null;
    this.inflight = false;
    ++this.seq;
  }
}
