# Pixel Perfect Recreation — Guidelines

## Components

The design system exports these components — import them from `@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70` and compose them before building anything from scratch:

`AbsenceNotifications`, `AlertDialogAction`, `AlertDialogCancel`, `AlertDialogContent`, `AlertDialogDescription`, `AlertDialogFooter`, `AlertDialogHeader`, `AlertDialogOverlay`, `AlertDialogPortal`, `AlertDialogTitle`, `AlertDialogTrigger`, `AlertDialog`, `Badge`, `BrandAttribution`, `BrandIdentity`, `Button`, `CalendarEntriesEditor`, `Checkbox`, `ClubEvidenceUpload`, `CombinedReportCards`, `Constants`, `CurriculumDesigns`, `DesignsTab`, `DialogClose`, `DialogContent`, `DialogDescription`, `DialogFooter`, `DialogHeader`, `DialogOverlay`, `DialogPortal`, `DialogTitle`, `DialogTrigger`, `Dialog`, `DocumentEditor`, `DocumentsTab`, `EmptyState`, `EvidencePhotoGrid`, `FieldBlock`, `HeroCarousel`, `Input`, `Label`, `LearnerBooks`, `LearnerDocuments`, `LessonGeneratorTab`, `LibraryTab`, `PageHeader`, `PlannerDashboard`, `PlannerSettings`, `PrintView`, `Progress`, `ScanImageButton`, `SchemeGeneratorTab`, `SchemeSummaryLine`, `SchoolProvider`, `SelectContent`, `SelectGroup`, `SelectItem`, `SelectLabel`, `SelectScrollDownButton`, `SelectScrollUpButton`, `SelectSeparator`, `SelectTrigger`, `SelectValue`, `Select`, `SimpleSelect`, `Textarea`, `WeightedGuidanceTable`

Per-component details (import stanzas, props, variants, examples) live in `.lovable/rules/libraries/{slug}/components.md` — on disk, not auto-loaded. Read that file or the component source when the name alone isn't enough.

## Theme Files

The design system's theme is delivered through the following files. The author's original source files carry the full wiring the design system needs — variable declarations, framework-specific directives, provider objects, etc. — and are the canonical import target.

- `@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70/styles.css` (source — preferred import)
- `@ws-46213cdb04aa9bc00ba7/292d5a55-c137-47bd-b5c9-02fe56458b70/dist/tokens.css` (auto-generated flat list of CSS custom properties — a raw-values fallback only; does NOT carry framework-specific wiring that the source files above provide)

