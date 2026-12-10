import React from "react";
import { ChevronDown } from "lucide-react";
import { DP_TH_MONTHS } from "./datePickerUtils";

export type DdCol = "day" | "month" | "year";

interface DdSelectProps {
  label: string;
  col: DdCol;
  openCol: DdCol | null;
  onToggle: (col: DdCol | null) => void;
  display: React.ReactNode;
  options: { key: string | number; label: React.ReactNode; selected: boolean; onPick: () => void }[];
}

/** One custom select column (day / month / year). */
const DdSelect: React.FC<DdSelectProps> = ({ label, col, openCol, onToggle, display, options }) => (
  <div className="dp-dd-col">
    <label>{label}</label>
    <div className={`dp-sel ${openCol === col ? "open" : ""}`}>
      <button type="button" className="dp-sel-trigger" onClick={() => onToggle(openCol === col ? null : col)}>
        <span className="dp-sel-val">{display}</span>
        <ChevronDown className="dp-sel-arrow" />
      </button>
      <div className="dp-sel-list">
        {options.map((o) => (
          <div
            key={o.key}
            className={`dp-sel-option ${o.selected ? "selected" : ""}`}
            onClick={() => {
              o.onPick();
              onToggle(null);
            }}
          >
            {o.label}
          </div>
        ))}
      </div>
    </div>
  </div>
);

interface Props {
  day: number;
  month: number;
  year: number;
  openCol: DdCol | null;
  onToggle: (col: DdCol | null) => void;
  onDay: (d: number) => void;
  onMonth: (m: number) => void;
  onYear: (y: number) => void;
  onToday: () => void;
  onConfirm: () => void;
}

/** "เลือกวัน/เดือน/ปี" tab: three dropdowns plus Today / Confirm. */
export const DropdownDateView: React.FC<Props> = ({
  day, month, year, openCol, onToggle, onDay, onMonth, onYear, onToday, onConfirm,
}) => (
  <div className="dp-body-dd">
    <div className="dp-dd-row">
      <DdSelect
        label="วัน" col="day" openCol={openCol} onToggle={onToggle} display={day}
        options={Array.from({ length: 31 }, (_, i) => i + 1).map((d) => ({
          key: d, label: d, selected: day === d, onPick: () => onDay(d),
        }))}
      />
      <DdSelect
        label="เดือน" col="month" openCol={openCol} onToggle={onToggle} display={DP_TH_MONTHS[month]}
        options={DP_TH_MONTHS.map((name, i) => ({
          key: name, label: name, selected: month === i, onPick: () => onMonth(i),
        }))}
      />
      <DdSelect
        label="ปี" col="year" openCol={openCol} onToggle={onToggle} display={year}
        options={Array.from({ length: 30 }, (_, i) => 2020 + i).map((y) => ({
          key: y, label: y, selected: year === y, onPick: () => onYear(y),
        }))}
      />
    </div>
    <div className="dp-dd-actions">
      <button type="button" className="dp-dd-now" onClick={onToday}>
        วันนี้
      </button>
      <button type="button" className="dp-dd-confirm" onClick={onConfirm}>
        ยืนยัน
      </button>
    </div>
  </div>
);
