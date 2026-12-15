# Design Tokens

Token reference for **Pixel Perfect Recreation**. Use utility classes and CSS variables — never raw values.

## Colors

Apply with any color utility: `bg-<name>`, `text-<name>`, `border-<name>`, `ring-<name>`, `divide-<name>`, etc.

| Name | CSS variable |
|---|---|
| `scheme-ink` | `--scheme-ink` |
| `scheme-paper` | `--scheme-paper` |
| `scheme-rule` | `--scheme-rule` |
| `scheme-stripe` | `--scheme-stripe` |
| `background` | `--background` |
| `foreground` | `--foreground` |
| `card` | `--card` |
| `card-foreground` | `--card-foreground` |
| `popover` | `--popover` |
| `popover-foreground` | `--popover-foreground` |
| `primary` | `--primary` |
| `primary-foreground` | `--primary-foreground` |
| `secondary` | `--secondary` |
| `secondary-foreground` | `--secondary-foreground` |
| `muted` | `--muted` |
| `muted-foreground` | `--muted-foreground` |
| `accent` | `--accent` |
| `accent-foreground` | `--accent-foreground` |
| `destructive` | `--destructive` |
| `destructive-foreground` | `--destructive-foreground` |
| `success` | `--success` |
| `warning` | `--warning` |
| `border` | `--border` |
| `input` | `--input` |
| `ring` | `--ring` |
| `chart-1` | `--chart-1` |
| `chart-2` | `--chart-2` |
| `chart-3` | `--chart-3` |
| `chart-4` | `--chart-4` |
| `chart-5` | `--chart-5` |
| `sidebar` | `--sidebar` |
| `sidebar-foreground` | `--sidebar-foreground` |
| `sidebar-primary` | `--sidebar-primary` |
| `sidebar-primary-foreground` | `--sidebar-primary-foreground` |
| `sidebar-accent` | `--sidebar-accent` |
| `sidebar-accent-foreground` | `--sidebar-accent-foreground` |
| `sidebar-border` | `--sidebar-border` |
| `sidebar-ring` | `--sidebar-ring` |
| `public-navy` | `--public-navy` |
| `public-blue` | `--public-blue` |
| `public-blue-deep` | `--public-blue-deep` |
| `public-gold` | `--public-gold` |
| `public-ink` | `--public-ink` |
| `public-muted` | `--public-muted` |
| `public-border` | `--public-border` |
| `public-tint` | `--public-tint` |
| `tt-ink` | `--tt-ink` |
| `tt-title` | `--tt-title` |
| `tt-head` | `--tt-head` |
| `tt-day` | `--tt-day` |
| `tt-rule` | `--tt-rule` |
| `tt-lesson` | `--tt-lesson` |
| `tt-lesson-alt` | `--tt-lesson-alt` |
| `tt-break` | `--tt-break` |
| `tt-lunch` | `--tt-lunch` |
| `tt-games` | `--tt-games` |
| `tt-clubs` | `--tt-clubs` |
| `tt-activity` | `--tt-activity` |
| `tt-health` | `--tt-health` |
| `tt-banner` | `--tt-banner` |
| `report-ink` | `--report-ink` |
| `report-paper` | `--report-paper` |
| `report-rule` | `--report-rule` |
| `report-green` | `--report-green` |
| `report-blue` | `--report-blue` |
| `report-gold` | `--report-gold` |
| `report-tint` | `--report-tint` |
| `report-alt` | `--report-alt` |
| `report-label` | `--report-label` |
| `report-chart-height` | `--report-chart-height` |

## Typography

Typography classes (`font-*` for families, `text-*` for sizes):

| Class | CSS variable |
|---|---|
| `font-sans` | `--font-sans` |
| `font-display` | `--font-display` |
| — | `--scheme-text` |
| — | `--scheme-font-size` |
| — | `--merit-print-min-font` |
| — | `--merit-print-max-font` |
| — | `--merit-print-analysis-font` |
| — | `--cl-scheme-font-size` |
| — | `--tt-banner-text` |
| — | `--report-font` |
| — | `--report-title-font` |
| — | `--report-label-font` |
| — | `--report-small-font` |

## Spacing

Apply with any spacing utility: `p-<name>`, `m-<name>`, `gap-<name>`, `space-<name>`, `w-<name>`, `h-<name>`, etc.

| Name | CSS variable |
|---|---|
| — | `--scheme-cell-space` |
| — | `--report-space` |
| — | `--report-small-space` |
| — | `--report-bar-gap` |
| — | `--report-page-space` |

## Border Radius

Border-radius classes:

| Class | CSS variable |
|---|---|
| `rounded-sm` | `--radius-sm` |
| `rounded-md` | `--radius-md` |
| `rounded-xl` | `--radius-xl` |
| `rounded-2xl` | `--radius-2xl` |
| `rounded` | `--radius` |

## Other

Reference via `var(--name)` in inline styles or CSS.

| CSS variable |
|---|
| `--cl-scheme-preview-width` |
| `--report-logo-size` |
| `--report-width` |
| `--report-bar-width` |
| `--report-trend-height` |
| `--report-trend-width` |

