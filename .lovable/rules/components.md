# Components

Component catalog for **Pixel Perfect Recreation**. Import all components from `@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70`.

### Badge

```ts
import { Badge } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

**Props:**

| Prop | Type | Default |
|---|---|---|
| `variant` | default · secondary · destructive · outline | `default` |

### BrandAttribution

```ts
import { BrandAttribution } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### BrandIdentity

```ts
import { BrandIdentity } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### Button

```ts
import { Button } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

**Props:**

| Prop | Type | Default |
|---|---|---|
| `variant` | default · destructive · outline · secondary · ghost · link | `default` |
| `size` | default · sm · lg · icon | `default` |
| `asChild` | boolean | `false` |

### Checkbox

```ts
import { Checkbox } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

A single on/off choice or one item in a list of independent choices, always paired with a Label.

**Examples:**

_Labelled choice_
```tsx
<div className="flex items-center gap-2">
  <Checkbox id="counts" checked={counts} onCheckedChange={(v) => setCounts(v === true)} />
  <Label htmlFor="counts">Counts as a lesson</Label>
</div>
```

**Avoid:**

- Using it without a Label or aria-label.
- Using it for mutually exclusive options; use Select instead.
- Restyling the tick or border with raw colours instead of the theme tokens.

### Dialog

```ts
import { Dialog } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### DialogClose

```ts
import { DialogClose } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### DialogContent

```ts
import { DialogContent } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### DialogDescription

```ts
import { DialogDescription } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### DialogFooter

```ts
import { DialogFooter } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### DialogHeader

```ts
import { DialogHeader } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### DialogOverlay

```ts
import { DialogOverlay } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### DialogPortal

```ts
import { DialogPortal } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### DialogTitle

```ts
import { DialogTitle } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### DialogTrigger

```ts
import { DialogTrigger } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### EmptyState

```ts
import { EmptyState } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### Input

```ts
import { Input } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### Label

```ts
import { Label } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### PageHeader

```ts
import { PageHeader } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### Select

```ts
import { Select } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### SelectContent

```ts
import { SelectContent } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### SelectGroup

```ts
import { SelectGroup } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### SelectItem

```ts
import { SelectItem } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### SelectLabel

```ts
import { SelectLabel } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### SelectScrollDownButton

```ts
import { SelectScrollDownButton } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### SelectScrollUpButton

```ts
import { SelectScrollUpButton } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### SelectSeparator

```ts
import { SelectSeparator } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### SelectTrigger

```ts
import { SelectTrigger } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### SelectValue

```ts
import { SelectValue } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### Textarea

```ts
import { Textarea } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

Multi-line free text such as remarks, notes or instructions; use Input for single-line values.

**Examples:**

_Remarks field_
```tsx
<Label htmlFor="remarks">Remarks</Label>
<Textarea id="remarks" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
```

**Avoid:**

- Using it for short single-line values.
- Leaving it without a wired Label.
- Setting fixed pixel heights instead of rows.

