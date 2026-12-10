import React, { useState, useEffect, useRef } from "react";
import { Calendar as CalendarIcon, ChevronDown, List } from "lucide-react";
import { CalendarView } from "./CalendarView";
import { DropdownDateView, type DdCol } from "./DropdownDateView";
import { fmtDisplay, parseIso, toIso } from "./datePickerUtils";
import { usePanelFlip } from "./usePanelFlip";
import "./DatePicker.css";

export interface DatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (val: string) => void;
  placeholder?: string;
  alignRight?: boolean;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export const DatePicker: React.FC<DatePickerProps> = ({
  value,
  onChange,
  placeholder = "เลือกวันที่",
  alignRight = false,
  disabled = false,
  className = "",
  size = "md",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<"cal" | "dd">("cal");

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  // Dropdown tab selections
  const [ddDay, setDdDay] = useState(today.getDate());
  const [ddMonth, setDdMonth] = useState(today.getMonth());
  const [ddYear, setDdYear] = useState(today.getFullYear());
  const [openDdCol, setOpenDdCol] = useState<DdCol | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const flipped = usePanelFlip(isOpen, alignRight, containerRef, panelRef);

  // Sync internal state when external value changes
  useEffect(() => {
    const p = parseIso(value);
    if (!p) return;
    setViewYear(p.y);
    setViewMonth(p.m);
    setDdYear(p.y);
    setDdMonth(p.m);
    setDdDay(p.d);
  }, [value]);

  // Click outside to close
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setOpenDdCol(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    setOpenDdCol(null);
  };

  const handleSelectDate = (y: number, m: number, d: number) => {
    onChange(toIso(y, m, d));
    close();
  };

  const handleClear = () => {
    onChange("");
    close();
  };

  const shiftMonth = (delta: 1 | -1) => {
    const next = viewMonth + delta;
    if (next < 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else if (next > 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(next);
    }
  };

  const handleSetToday = () => {
    const now = new Date();
    setDdDay(now.getDate());
    setDdMonth(now.getMonth());
    setDdYear(now.getFullYear());
  };

  const handleConfirmDd = () => {
    const maxDay = new Date(ddYear, ddMonth + 1, 0).getDate();
    handleSelectDate(ddYear, ddMonth, Math.min(ddDay, maxDay));
  };

  const switchMode = (m: "cal" | "dd") => {
    setMode(m);
    setOpenDdCol(null);
  };

  return (
    <div className={`dp-wrap ${size ? `dp-${size}` : ""} ${disabled ? "dp-disabled" : ""} ${className}`} ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        className={`dp-trigger ${isOpen ? "open" : ""}`}
        onClick={() => {
          if (disabled) return;
          setIsOpen(!isOpen);
          setOpenDdCol(null);
        }}
      >
        <CalendarIcon className="dp-icon" />
        <span className={`dp-text ${!value ? "is-placeholder" : ""}`}>{value ? fmtDisplay(value) : placeholder}</span>
        <ChevronDown className="dp-chevron" />
      </button>

      <div ref={panelRef} className={`dp-panel ${isOpen ? "open" : ""} ${alignRight !== flipped ? "align-right" : ""}`}>
        <div className="dp-tabs">
          <button type="button" className={`dp-tab ${mode === "cal" ? "active" : ""}`} onClick={() => switchMode("cal")}>
            <CalendarIcon size={13} /> ปฏิทิน
          </button>
          <button type="button" className={`dp-tab ${mode === "dd" ? "active" : ""}`} onClick={() => switchMode("dd")}>
            <List size={13} /> เลือกวัน/เดือน/ปี
          </button>
        </div>

        {mode === "cal" ? (
          <CalendarView
            viewYear={viewYear}
            viewMonth={viewMonth}
            value={value}
            today={today}
            onPrev={() => shiftMonth(-1)}
            onNext={() => shiftMonth(1)}
            onSelect={handleSelectDate}
          />
        ) : (
          <DropdownDateView
            day={ddDay}
            month={ddMonth}
            year={ddYear}
            openCol={openDdCol}
            onToggle={setOpenDdCol}
            onDay={setDdDay}
            onMonth={setDdMonth}
            onYear={setDdYear}
            onToday={handleSetToday}
            onConfirm={handleConfirmDd}
          />
        )}

        <div className="dp-foot">
          <button type="button" className="dp-clear" onClick={handleClear}>
            ล้างวันที่
          </button>
        </div>
      </div>
    </div>
  );
};

export default DatePicker;
