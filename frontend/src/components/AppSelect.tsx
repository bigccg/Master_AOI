// Custom themed dropdown menu replacing browser-default native <select> popups.
// - Visual layer: rounded trigger button with icon, active-filter accent, animated chevron,
//   and a portal-rendered floating listbox (never clipped by overflow-hidden cards) with
//   Check indicator and full keyboard navigation (↑↓ Home End Enter Space Esc).
// - Accessible/form layer: sr-only native <select> synced with the same value/onChange so
//   <label htmlFor>, form names, screen-reader combobox queries, and tests work seamlessly.
// - Theme tokens only (daisyUI semantic classes) so every light/dark theme stays crisp.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type Props = {
  id?: string;
  name?: string;
  label?: string;
  ariaLabel?: string;
  ariaControls?: string;
  title?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  icon?: ReactNode;
  active?: boolean;
  disabled?: boolean;
  mono?: boolean;
  className?: string;
  buttonClassName?: string;
};

type MenuPos = { top: number; left: number; minWidth: number; maxHeight: number; above: boolean };

const MENU_GAP = 6;
const VIEWPORT_PAD = 12;
const PREFERRED_MAX_H = 288;

export default function AppSelect({
  id,
  name,
  label,
  ariaLabel,
  ariaControls,
  title,
  value,
  options,
  onChange,
  icon,
  active = false,
  disabled = false,
  mono = false,
  className = '',
  buttonClassName = '',
}: Props) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [pos, setPos] = useState<MenuPos | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : options[0];

  const firstEnabled = useCallback(
    (from = 0, dir: 1 | -1 = 1) => {
      if (options.length === 0) return -1;
      for (let step = 0; step < options.length; step++) {
        const idx = (from + dir * step + options.length) % options.length;
        if (!options[idx].disabled) return idx;
      }
      return -1;
    },
    [options],
  );

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PAD;
    const spaceAbove = rect.top - VIEWPORT_PAD;
    const above = spaceBelow < 180 && spaceAbove > spaceBelow;
    const avail = Math.max(120, Math.min(PREFERRED_MAX_H, (above ? spaceAbove : spaceBelow) - MENU_GAP));
    const minWidth = Math.max(rect.width, 160);
    const maxLeft = Math.max(VIEWPORT_PAD, window.innerWidth - minWidth - VIEWPORT_PAD);
    const left = Math.min(Math.max(VIEWPORT_PAD, rect.left), maxLeft);
    setPos({
      top: above ? rect.top - MENU_GAP : rect.bottom + MENU_GAP,
      left,
      minWidth,
      maxHeight: avail,
      above,
    });
  }, []);

  const openMenu = useCallback(() => {
    if (disabled || options.length === 0) return;
    updatePosition();
    const start = selectedIndex >= 0 && !options[selectedIndex].disabled ? selectedIndex : firstEnabled(0, 1);
    setHi(start);
    setOpen(true);
  }, [disabled, options, selectedIndex, firstEnabled, updatePosition]);

  const closeMenu = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const pick = useCallback(
    (opt: SelectOption | undefined) => {
      if (!opt || opt.disabled) return;
      if (opt.value !== value) onChange(opt.value);
      closeMenu(true);
    },
    [value, onChange, closeMenu],
  );

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  // Keep menu anchored or close on outside click / resize / outer scroll
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      closeMenu(false);
    };
    const onScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      updatePosition();
    };
    const onResize = () => updatePosition();
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, closeMenu, updatePosition]);

  // Scroll highlighted option into view inside the popover
  useEffect(() => {
    if (!open || hi < 0 || !menuRef.current) return;
    const item = menuRef.current.children[hi] as HTMLElement | undefined;
    item?.scrollIntoView?.({ block: 'nearest' });
  }, [open, hi]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHi((cur) => firstEnabled(cur < 0 ? 0 : cur + 1, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi((cur) => firstEnabled(cur < 0 ? options.length - 1 : cur - 1, -1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setHi(firstEnabled(0, 1));
    } else if (e.key === 'End') {
      e.preventDefault();
      setHi(firstEnabled(options.length - 1, -1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (hi >= 0) pick(options[hi]);
    } else if (e.key === 'Tab') {
      closeMenu(false);
    }
  };

  const listboxId = id ? `${id}-listbox` : undefined;

  return (
    <div className={`relative flex flex-col ${className}`}>
      {label ? (
        <label
          htmlFor={id}
          title={title}
          className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-base-content/65"
        >
          {label}
        </label>
      ) : null}

      {/* Visually-hidden native <select> keeps label association, form submission, and combobox semantics */}
      <select
        id={id}
        name={name}
        value={value}
        disabled={disabled}
        tabIndex={-1}
        aria-label={ariaLabel}
        aria-controls={ariaControls}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => triggerRef.current?.focus()}
        className="sr-only"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>

      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : ariaControls}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={onKeyDown}
        className={[
          'group flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 text-left text-sm transition-all duration-150 outline-none',
          'shadow-xs hover:shadow-sm',
          open
            ? 'border-primary bg-base-100 ring-3 ring-primary/15 shadow-sm'
            : active
              ? 'border-primary/50 bg-primary/5 text-primary hover:border-primary hover:bg-primary/10'
              : 'border-base-300 bg-base-100 text-base-content hover:border-primary/50 hover:bg-base-200/40',
          'focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15',
          'disabled:cursor-not-allowed disabled:opacity-50',
          buttonClassName,
        ].join(' ')}
      >
        <span className="flex min-w-0 items-center gap-2">
          {icon ? (
            <span
              aria-hidden="true"
              className={`shrink-0 transition-colors ${active || open ? 'text-primary' : 'text-base-content/55 group-hover:text-primary'}`}
            >
              {icon}
            </span>
          ) : null}
          <span className={`truncate font-medium ${mono ? 'font-mono' : ''}`}>
            {selected?.label ?? value}
          </span>
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-150 ${open ? 'rotate-180 text-primary' : 'text-base-content/50 group-hover:text-base-content/80'}`}
        />
      </button>

      {open && pos && typeof document !== 'undefined'
        ? createPortal(
            <ul
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel || label || undefined}
              style={{
                position: 'fixed',
                top: pos.top,
                left: pos.left,
                minWidth: pos.minWidth,
                maxHeight: pos.maxHeight,
                maxWidth: `calc(100vw - ${VIEWPORT_PAD * 2}px)`,
                transform: pos.above ? 'translateY(-100%)' : undefined,
              }}
              className="z-[1400] overflow-y-auto rounded-xl border border-base-300 bg-base-100/95 p-1.5 text-base-content shadow-xl backdrop-blur-md [animation:app-select-pop_140ms_cubic-bezier(.16,1,.3,1)_both] motion-reduce:[animation:none]"
            >
              {options.map((opt, idx) => {
                const isSel = opt.value === value;
                const isHi = idx === hi;
                return (
                  <li
                    key={opt.value}
                    role="option"
                    aria-selected={isSel}
                    aria-disabled={opt.disabled || undefined}
                    onMouseEnter={() => !opt.disabled && setHi(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault(); // keep focus transition clean
                      pick(opt);
                    }}
                    className={[
                      'flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                      opt.disabled
                        ? 'cursor-not-allowed opacity-45'
                        : 'cursor-pointer',
                      isSel
                        ? 'bg-primary/12 font-semibold text-primary'
                        : isHi
                          ? 'bg-base-200 text-base-content'
                          : 'text-base-content hover:bg-base-200',
                      mono ? 'font-mono' : '',
                    ].join(' ')}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSel ? <Check size={15} className="shrink-0 text-primary" aria-hidden="true" /> : null}
                  </li>
                );
              })}
            </ul>,
            document.body,
          )
        : null}
    </div>
  );
}
