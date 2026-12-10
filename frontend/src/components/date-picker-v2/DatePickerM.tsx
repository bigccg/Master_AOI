import React, { useEffect, useState } from "react";
import { CalendarIcon, ChevronDown, ChevronLeft, ChevronRight } from "./icons";
import { TH_MONTHS, TH_MONTHS_SHORT, formatThaiMonth, isIsoMonth, toIsoMonth } from "./thai";
import { usePickerPopover } from "./usePickerPopover";
import "./date-picker-v2.css";

// Thai month picker (month + year only). Value is "YYYY-MM" or "" (none).

export interface DatePickerMProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  alignRight?: boolean; // panel hangs from the trigger's right edge
  portal?: boolean; // render the panel into <body>; use inside modals
  disabled?: boolean;
  formatValue?: (value: string) => string; // text on the closed button; default "พฤศจิกายน 2026"
  thisMonthLabel?: string;
  clearLabel?: string;
  ariaLabel?: string;
  className?: string;
  // "field" (default): a bordered box with a calendar icon.
  // "bare": just the text (or placeholder), no box or icons, for tight
  // spots such as a table cell; the panel is the same. Pair it with portal
  // when the spot clips its content.
  variant?: "field" | "bare";
}

export const DatePickerM: React.FC<DatePickerMProps> = ({
  value,
  onChange,
  placeholder = "เลือกเดือน / ปี",
  alignRight = false,
  portal = false,
  disabled = false,
  formatValue = formatThaiMonth,
  thisMonthLabel = "เลือกเดือนนี้",
  clearLabel = "ล้างตัวเลือก",
  ariaLabel,
  className,
  variant = "field",
}) => {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const pop = usePickerPopover({ alignRight, portal, layoutKey: viewYear });

  // Open on the year of the picked month.
  useEffect(() => {
    if (isIsoMonth(value)) setViewYear(Number(value.slice(0, 4)));
  }, [value]);

  const pick = (y: number, month: number) => {
    onChange(toIsoMonth(y, month));
    pop.close();
  };

  return (
    <div className={["dpv2-wrap", disabled ? "dpv2-disabled" : "", className ?? ""].filter(Boolean).join(" ")} ref={pop.wrapRef}>
      <button
        ref={pop.triggerRef}
        type="button"
        className={`dpv2-trigger ${variant === "bare" ? "is-bare" : ""} ${pop.isOpen ? "open" : ""}`}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={pop.isOpen}
        aria-label={ariaLabel}
        onClick={() => pop.setIsOpen(!pop.isOpen)}
      >
        {variant === "field" && <CalendarIcon className="dpv2-icon" />}
        <span className={`dpv2-text ${!value ? "is-placeholder" : ""}`}>{value ? formatValue(value) : placeholder}</span>
        {variant === "field" && <ChevronDown className="dpv2-chevron" />}
      </button>

      {pop.renderPanel(
        <div ref={pop.panelRef} className={pop.panelClass} style={pop.panelStyle} role="dialog" aria-label={ariaLabel ?? placeholder}>
          <div className="dpv2-body-cal">
            <div className="dpv2-cal-head">
              <button type="button" className="dpv2-cal-btn" aria-label="ปีก่อนหน้า" onClick={() => setViewYear(viewYear - 1)}>
                <ChevronLeft size={16} />
              </button>
              <span className="dpv2-cal-title">
                {viewYear} ({viewYear + 543})
              </span>
              <button type="button" className="dpv2-cal-btn" aria-label="ปีถัดไป" onClick={() => setViewYear(viewYear + 1)}>
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="dpv2-month-grid">
              {TH_MONTHS.map((name, i) => {
                const sel = value === toIsoMonth(viewYear, i);
                const isNow = i === today.getMonth() && viewYear === today.getFullYear();
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={sel}
                    className={`dpv2-month-cell ${isNow ? "today" : ""} ${sel ? "sel" : ""}`}
                    onClick={() => pick(viewYear, i)}
                  >
                    <span>{TH_MONTHS_SHORT[i]}</span>
                    <span className="dpv2-month-cell-sub">{name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="dpv2-foot is-split">
            <button type="button" className="dpv2-now" onClick={() => pick(today.getFullYear(), today.getMonth())}>
              {thisMonthLabel}
            </button>
            {value && (
              <button
                type="button"
                className="dpv2-clear"
                onClick={() => {
                  onChange("");
                  pop.close();
                }}
              >
                {clearLabel}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DatePickerM;
