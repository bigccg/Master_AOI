// Thai month / weekday names and the value formats both pickers use.
// Values are always Gregorian: "YYYY-MM-DD" (DatePickerV2), "YYYY-MM" (DatePickerM).

export const TH_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

export const TH_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

export const TH_WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

const pad = (n: number) => String(n).padStart(2, "0");

export const isIsoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
export const isIsoMonth = (v: string) => /^\d{4}-\d{2}$/.test(v);

// month is 0-based, as in Date.
export const toIsoDate = (y: number, month: number, d: number) => `${y}-${pad(month + 1)}-${pad(d)}`;
export const toIsoMonth = (y: number, month: number) => `${y}-${pad(month + 1)}`;

// "2026-11-19" -> "19 พฤศจิกายน 2026"
export const formatThaiDate = (v: string) => {
  if (!isIsoDate(v)) return "";
  const [y, m, d] = v.split("-").map(Number);
  return `${d} ${TH_MONTHS[m - 1]} ${y}`;
};

// "2026-11" -> "พฤศจิกายน 2026"
export const formatThaiMonth = (v: string) => {
  if (!isIsoMonth(v)) return "";
  const [y, m] = v.split("-").map(Number);
  return `${TH_MONTHS[m - 1]} ${y}`;
};
