// Administrator console — Ctrl/⌘+K palette: type to filter, ↑↓ move, Enter runs, Esc closes.
// A command the server's rules forbid stays listed, greyed, with the rule's own reason.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { filterCommands, type Command } from '../hooks/adminModel';

export default function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useMemo(() => filterCommands(commands, q), [commands, q]);
  useEffect(() => input.current?.focus(), []);
  useEffect(() => setAt(0), [q]);

  const run = (c: Command | undefined) => {
    if (!c || c.reason) return;
    onClose();
    c.run();
  };

  return (
    <div className="gm-overlay no-print fixed inset-0 z-[1300] flex items-start justify-center bg-black/40 p-4 pt-[12vh] backdrop-blur-sm" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="คำสั่ง / Command palette"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl"
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(list.length - 1, i + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
          else if (e.key === 'Enter') { e.preventDefault(); run(list[at]); }
        }}
      >
        <label className="flex items-center gap-2 border-b border-base-200 px-4 py-3">
          <Search size={15} className="text-base-content/50" aria-hidden="true" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            role="combobox"
            aria-label="ค้นหาคำสั่ง"
            aria-expanded="true"
            aria-controls="cmd-list"
            aria-activedescendant={list[at] ? `cmd-${list[at].id}` : undefined}
            placeholder="พิมพ์คำสั่ง เช่น ไป B200, ปิด CD300, เพิ่ม Shelf…"
            className="w-full bg-transparent text-sm outline-none"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <ul id="cmd-list" role="listbox" className="max-h-80 overflow-y-auto p-1.5">
          {list.length === 0 ? <li className="px-3 py-6 text-center text-xs text-base-content/50">ไม่พบคำสั่ง / No match</li> : null}
          {list.map((c, i) => (
            <li
              key={c.id}
              id={`cmd-${c.id}`}
              role="option"
              aria-selected={i === at}
              aria-disabled={c.reason ? true : undefined}
              onMouseEnter={() => setAt(i)}
              onClick={() => run(c)}
              className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-xs ${i === at ? 'bg-primary/10' : ''}${c.reason ? ' cursor-not-allowed opacity-45' : ''}`}
            >
              <span className="min-w-0 flex-1 truncate font-medium">{c.label}</span>
              <span className="max-w-[45%] truncate text-[11px] text-base-content/50" title={c.reason ?? c.hint}>{c.hint}</span>
            </li>
          ))}
        </ul>
        <p className="border-t border-base-200 px-4 py-1.5 text-[10px] text-base-content/50">
          <kbd>↑↓</kbd> เลือก · <kbd>Enter</kbd> สั่งงาน · <kbd>Esc</kbd> ปิด
        </p>
      </div>
    </div>
  );
}
