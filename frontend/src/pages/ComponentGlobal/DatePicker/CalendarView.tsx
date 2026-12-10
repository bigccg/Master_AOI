import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DP_TH_DAYS, DP_TH_MONTHS, buildCalendarCells } from "./datePickerUtils";

interface Props {
  viewYear: number;
  viewMonth: number;
  value: string;
  today: Date;
  onPrev: () => void;
  onNext: () => void;
  onSelect: (y: number, m: number, d: number) => void;
}

/** Month grid with prev / next navigation. */
export const CalendarView: React.FC<Props> = ({ viewYear, viewMonth, value, today, onPrev, onNext, onSelect }) => (
  <div className="dp-body-cal">
    <div className="dp-cal-head">
      <button type="button" className="dp-cal-btn" onClick={onPrev} aria-label="Previous month">
        <ChevronLeft size={15} />
      </button>
      <span className="dp-cal-title">
        {DP_TH_MONTHS[viewMonth]} {viewYear}
      </span>
      <button type="button" className="dp-cal-btn" onClick={onNext} aria-label="Next month">
        <ChevronRight size={15} />
      </button>
    </div>
    <div className="dp-cal-days">
      {DP_TH_DAYS.map((name) => (
        <span key={name}>{name}</span>
      ))}
    </div>
    <div className="dp-cal-grid">
      {buildCalendarCells(viewYear, viewMonth, value, today).map((c, idx) => (
        <button
          key={idx}
          type="button"
          disabled={c.isOther}
          onClick={() => onSelect(viewYear, viewMonth, c.day)}
          className={`dp-cal-day ${c.isOther ? "other-month" : ""} ${c.isToday ? "today" : ""} ${c.isSel ? "sel" : ""}`}
        >
          {c.day}
        </button>
      ))}
    </div>
  </div>
);
