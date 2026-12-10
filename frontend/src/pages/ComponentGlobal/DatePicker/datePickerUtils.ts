export const DP_TH_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

export const DP_TH_DAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-11-16" → "16 พฤศจิกายน 2026" ("" when not a valid ISO date). */
export const fmtDisplay = (isoStr: string) => {
  if (!isoStr || !ISO_RE.test(isoStr)) return "";
  const [y, m, d] = isoStr.split("-").map(Number);
  return `${d} ${DP_TH_MONTHS[m - 1]} ${y}`;
};

/** Parse "YYYY-MM-DD" into numeric parts (month is 0-based), or null. */
export const parseIso = (value: string) => {
  if (!value || !ISO_RE.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  return { y, m: m - 1, d };
};

/** (y, 0-based m, d) → "YYYY-MM-DD". */
export const toIso = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export interface CalCell {
  day: number;
  isOther: boolean;
  isToday: boolean;
  isSel: boolean;
}

/** Month grid (Sunday-first) including grey filler days from the adjacent months. */
export function buildCalendarCells(viewYear: number, viewMonth: number, value: string, today: Date): CalCell[] {
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();
  const filler = (day: number): CalCell => ({ day, isOther: true, isToday: false, isSel: false });

  const cells: CalCell[] = [];
  for (let i = firstDayOfWeek - 1; i >= 0; i--) cells.push(filler(daysInPrevMonth - i));
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      day: d,
      isOther: false,
      isToday: d === today.getDate() && viewMonth === today.getMonth() && viewYear === today.getFullYear(),
      isSel: value === toIso(viewYear, viewMonth, d),
    });
  }
  const remaining = (7 - (cells.length % 7)) % 7;
  for (let i = 1; i <= remaining; i++) cells.push(filler(i));
  return cells;
}
