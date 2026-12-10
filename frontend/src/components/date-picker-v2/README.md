# Date picker V2

Two Thai-language pickers that share one look:

| Component      | Picks         | Value          |
|----------------|---------------|----------------|
| `DatePickerV2` | a day         | `"YYYY-MM-DD"` |
| `DatePickerM`  | a month + year | `"YYYY-MM"`   |

`""` means nothing picked. Years are Gregorian (DatePickerM also shows the
Buddhist-era year in its header).

## Use in another project

Copy this whole folder. It only needs `react` and `react-dom` (17+); no icon
library, Tailwind or daisyUI. The CSS is imported by the components, so any
bundler that handles `import "./x.css"` (Vite, Next, CRA, Astro) is enough.

```tsx
import { DatePickerV2, DatePickerM } from "./date-picker-v2";

const [day, setDay] = useState("");
const [month, setMonth] = useState("");

<DatePickerV2 value={day} onChange={setDay} />
<DatePickerM value={month} onChange={setMonth} alignRight />
```

The trigger fills its container's width, so size it with a wrapper
(`<div style={{ width: 160 }}>`).

## Props

Both: `value`, `onChange`, `placeholder`, `alignRight`, `portal`, `disabled`,
`formatValue`, `clearLabel`, `ariaLabel`, `className`, `variant`.

- `alignRight` — the panel hangs from the trigger's right edge. Either way it
  flips sides on its own when it would run off the edge.
- `portal` — render the panel into `<body>` with `position: fixed`. Use it
  inside modals or any `overflow: hidden` box that would clip the panel.
- `formatValue` — text on the closed button (defaults: `19 พฤศจิกายน 2026`,
  `พฤศจิกายน 2026`).

- `variant` — `"field"` (default) is a bordered box with a calendar icon;
  `"bare"` shows only the text / placeholder, sized and coloured by its
  parent, for tight spots like a table cell. The panel is the same. Inside
  something that clips (a table cell, a modal), also pass `portal`.

DatePickerM also has `thisMonthLabel` (the "เลือกเดือนนี้" button).

Esc or a click outside closes the panel.

## Theme

Set any of these on `:root` (or an ancestor). Each has a light default.

| Variable            | Default   | Used for                         |
|---------------------|-----------|----------------------------------|
| `--dpv2-accent`     | `#2563eb` | selected day / month, focus ring |
| `--dpv2-on-accent`  | `#fff`    | text on the accent               |
| `--dpv2-surface`    | `#fff`    | trigger and panel background     |
| `--dpv2-ink`        | `#1f2937` | text                             |
| `--dpv2-today`      | `#16a34a` | today outline                    |
| `--dpv2-on-today`   | `#fff`    | text on the today colour         |
| `--dpv2-danger`     | `#dc2626` | Clear button                     |
| `--dpv2-font`       | the page's | font family                   |
| `--dpv2-z`          | `100`     | panel z-index                    |
| `--dpv2-z-portal`   | `10001`   | panel z-index with `portal`      |

Lines, muted text and hover tints are mixed from accent / ink / surface, so a
dark theme only needs dark `--dpv2-surface` and light `--dpv2-ink`.

daisyUI example (follows the active theme):

```css
:root {
  --dpv2-accent: oklch(var(--p));
  --dpv2-on-accent: oklch(var(--pc));
  --dpv2-surface: oklch(var(--b1));
  --dpv2-ink: oklch(var(--bc));
  --dpv2-today: oklch(var(--su));
  --dpv2-on-today: oklch(var(--suc));
  --dpv2-danger: oklch(var(--er));
}
```

## Files

- `DatePickerV2.tsx`, `DatePickerM.tsx` — the components
- `usePickerPopover.ts` — open / close, click outside, Esc, flip, portal placement
- `thai.ts` — month / weekday names and value helpers (also exported)
- `icons.tsx` — the four inline SVG icons
- `date-picker-v2.css` — all styles, class prefix `dpv2-`
