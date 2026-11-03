# Components

Component catalog for **Pixel Perfect Recreation**. Import all components from `@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70`.

### AbsenceNotifications

```ts
import { AbsenceNotifications } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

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

### ClubEvidenceUpload

```ts
import { ClubEvidenceUpload } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### CombinedReportCards

```ts
import { CombinedReportCards } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

Generate a combined school-scoped PDF for a selected class and term using the current saved performance settings.

**Props:**

| Prop | Type | Default |
|---|---|---|
| `schoolId` | string | `—` |
| `schoolName` | string | `—` |
| `schoolCode` | string | `—` |
| `klass` | object | `—` |
| `term` | object | `—` |
| `subjects` | object | `—` |
| `learners` | any | `—` |
| `assessments` | any | `—` |
| `reports` | any | `—` |

**Examples:**

_Export class reports_
```tsx
<CombinedReportCards schoolId={school.id} schoolName={school.name} schoolCode={school.school_code} klass={selectedClass} term={selectedTerm} subjects={subjects} learners={learners} assessments={assessments} reports={reports} />
```

**Avoid:**

- Do not supply learners or marks from another school.
- Do not overwrite raw scores or manually approved comments when performance settings change.

### Constants

```ts
import { Constants } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### CurriculumDesigns

```ts
import { CurriculumDesigns } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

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

### EvidencePhotoGrid

```ts
import { EvidencePhotoGrid } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### HeroCarousel

```ts
import { HeroCarousel } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### Input

```ts
import { Input } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### Label

```ts
import { Label } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### LearnerBooks

```ts
import { LearnerBooks } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### LearnerDocuments

```ts
import { LearnerDocuments } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### PageHeader

```ts
import { PageHeader } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### ScanImageButton

```ts
import { ScanImageButton } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

### SchoolProvider

```ts
import { SchoolProvider } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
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

### WeightedGuidanceTable

```ts
import { WeightedGuidanceTable } from "@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70"
```

