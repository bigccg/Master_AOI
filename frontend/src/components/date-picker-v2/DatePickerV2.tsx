import React, { useEffect, useState } from "react";
import { CalendarIcon, ChevronDown, ChevronLeft, ChevronRight } from "./icons";
import { TH_MONTHS, TH_WEEKDAYS, formatThaiDate, isIsoDate, toIsoDate } from "./thai";
import { usePickerPopover } from "./usePickerPopover";
import "./date-picker-v2.css";

// Thai calendar date picker. Value is "YYYY-MM-DD" or "" (none).
// The title toggles days -> years -> months -> days for jumping far.

export interface DatePickerV2Props {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  alignRight?: boolean; // panel hangs from the trigger's right edge
  // Render the panel into <body> (position: fixed) so a clipping ancestor
  // such as a modal box can't cut it off. Use inside modals.
  portal?: boolean;
  disabled?: boolean;
  formatValue?: (value: string) => string; // text on the closed button; default "19 พฤศจิกายน 2026"
  clearLabel?: string;
  ariaLabel?: string;
  className?: string;
  // "field" (default): a bordered box with a calendar icon.
  // "bare": just the text (or placeholder), no box or icons, for tight
  // spots such as a table cell; the panel is the same. Pair it with portal
  // when the spot clips its content.
  variant?: "field" | "bare";
}

type CalView = "days" | "months" | "years";

export const DatePickerV2: React.FC<DatePickerV2Props> = ({
  value,
  onChange,
  placeholder = "เลือกวันที่",
  alignRight = false,
  portal = false,
  disabled = false,
  formatValue = formatThaiDate,
  clearLabel = "ล้างวันที่",
  ariaLabel,
  className,
  variant = "field",
}) => {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [calView, setCalView] = useState<CalView>("days");
  const [yearPageStart, setYearPageStart] = useState(today.getFullYear() - 4);

  const pop = usePickerPopover({ alignRight, portal, layoutKey: `${calView}-${viewYear}-${viewMonth}` });

  // Open on the month of the picked date.
  useEffect(() => {
    if (!isIsoDate(value)) return;
    const [y, m] = value.split("-").map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
  }, [value]);

  const pick = (d: number) => {
    onChange(toIsoDate(viewYear, viewMonth, d));
    pop.close();
  };

  const clear = () => {
    // Back to the current month, so an empty picker doesn't open on a stale one.
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setCalView("days");
    onChange("");
    pop.close();
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const prev = () => {
    if (calView === "days") shiftMonth(-1);
    else if (calView === "months") setViewYear(viewYear - 1);
    else setYearPageStart(yearPageStart - 12);
  };
  const next = () => {
    if (calView === "days") shiftMonth(1);
    else if (calView === "months") setViewYear(viewYear + 1);
    else setYearPageStart(yearPageStart + 12);
  };

  // Day grid: blanks from the previous / next month fill whole weeks.
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysInPrev = new Date(viewYear, viewMonth, 0).getDate();
  const cells: { day: number; other: boolean; today: boolean; sel: boolean }[] = [];
  for (let i = firstWeekday - 1; i >= 0; i--) cells.push({ day: daysInPrev - i, other: true, today: false, sel: false });
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      day: d,
      other: false,
      today: d === today.getDate() && viewMonth === today.getMonth() && viewYear === today.getFullYear(),
      sel: value === toIsoDate(viewYear, viewMonth, d),
    });
  }
  for (let i = 1; cells.length % 7 !== 0; i++) cells.push({ day: i, other: true, today: false, sel: false });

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
        onClick={() => {
          pop.setIsOpen(!pop.isOpen);
          setCalView("days");
        }}
      >
        {variant === "field" && <CalendarIcon className="dpv2-icon" />}
        <span className={`dpv2-text ${!value ? "is-placeholder" : ""}`}>{value ? formatValue(value) : placeholder}</span>
        {variant === "field" && <ChevronDown className="dpv2-chevron" />}
      </button>

      {pop.renderPanel(
        <div ref={pop.panelRef} className={pop.panelClass} style={pop.panelStyle} role="dialog" aria-label={ariaLabel ?? placeholder}>
          <div className="dpv2-body-cal">
            <div className="dpv2-cal-head">
              <button type="button" className="dpv2-cal-btn" aria-label="ก่อนหน้า" onClick={prev}>
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="dpv2-cal-title dpv2-cal-title-btn"
                aria-label="เลือกปี / เดือน"
                onClick={() => {
                  if (calView === "days") {
                    setYearPageStart(viewYear - 4);
                    setCalView("years");
                  } else {
                    setCalView("days");
                  }
                }}
              >
                {calView === "days" && `${TH_MONTHS[viewMonth]} ${viewYear}`}
                {calView === "months" && viewYear}
                {calView === "years" && `${yearPageStart} – ${yearPageStart + 11}`}
                <ChevronDown size={13} className={`dpv2-cal-title-arrow ${calView !== "days" ? "up" : ""}`} />
              </button>
              <button type="button" className="dpv2-cal-btn" aria-label="ถัดไป" onClick={next}>
                <ChevronRight size={15} />
              </button>
            </div>

            {calView === "years" && (
              <div className="dpv2-pick-grid">
                {Array.from({ length: 12 }, (_, i) => yearPageStart + i).map((y) => (
                  <button
                    key={y}
                    type="button"
                    className={`dpv2-pick-item ${y === viewYear ? "sel" : ""} ${y === today.getFullYear() && y !== viewYear ? "today" : ""}`}
                    onClick={() => {
                      setViewYear(y);
                      setCalView("months");
                    }}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}

            {calView === "months" && (
              <div className="dpv2-pick-grid">
                {TH_MONTHS.map((name, i) => (
                  <button
                    key={name}
                    type="button"
                    className={`dpv2-pick-item ${i === viewMonth ? "sel" : ""} ${
                      i === today.getMonth() && viewYear === today.getFullYear() && i !== viewMonth ? "today" : ""
                    }`}
                    onClick={() => {
                      setViewMonth(i);
                      setCalView("days");
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}

            {calView === "days" && (
              <>
                <div className="dpv2-cal-days">
                  {TH_WEEKDAYS.map((name) => <span key={name}>{name}</span>)}
                </div>
                <div className="dpv2-cal-grid">
                  {cells.map((c, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={c.other}
                      aria-pressed={c.sel}
                      onClick={() => !c.other && pick(c.day)}
                      className={`dpv2-cal-day ${c.other ? "other-month" : ""} ${c.today ? "today" : ""} ${c.sel ? "sel" : ""}`}
                    >
                      {c.day}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="dpv2-foot">
            <button type="button" className="dpv2-clear" onClick={clear}>{clearLabel}</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DatePickerV2;
