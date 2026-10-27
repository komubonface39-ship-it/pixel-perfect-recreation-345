// Library management helpers — pure functions shared by the page and tests.

export const LIBRARY_CATEGORIES = ["textbook", "reference", "storybook", "magazine", "general"] as const;
export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

export const LIBRARY_CATEGORY_LABELS: Record<LibraryCategory, string> = {
  textbook: "Textbook",
  reference: "Reference",
  storybook: "Storybook / reader",
  magazine: "Magazine / periodical",
  general: "General",
};

export const COPY_CONDITIONS = ["new", "good", "fair", "poor", "damaged", "lost"] as const;
export type CopyCondition = (typeof COPY_CONDITIONS)[number];

export const COPY_CONDITION_LABELS: Record<CopyCondition, string> = {
  new: "New",
  good: "Good",
  fair: "Fair",
  poor: "Poor",
  damaged: "Damaged",
  lost: "Lost",
};

export const COPY_STATUSES = ["available", "issued", "lost", "damaged", "retired"] as const;
export type CopyStatus = (typeof COPY_STATUSES)[number];

export type LibrarySettings = { loan_days: number; max_renewals: number; max_books: number };
export const DEFAULT_LIBRARY_SETTINGS: LibrarySettings = { loan_days: 14, max_renewals: 2, max_books: 3 };

/** Due date = issue date + loanDays, returned as an ISO date (yyyy-mm-dd). */
export function computeDueDate(issuedAt: string | Date, loanDays: number): string {
  const d = new Date(issuedAt);
  d.setDate(d.getDate() + loanDays);
  return d.toISOString().slice(0, 10);
}

export type LoanLike = { due_date: string; returned_at: string | null; renewed_count: number };
export type LoanState = "returned" | "overdue" | "due_soon" | "active";

/** Loan state relative to today (ISO date). Returned loans stay "returned" even if they were late. */
export function loanState(loan: LoanLike, today: string): LoanState {
  if (loan.returned_at) return "returned";
  if (loan.due_date < today) return "overdue";
  const due = new Date(loan.due_date);
  const now = new Date(today);
  const daysLeft = Math.round((due.getTime() - now.getTime()) / 86400000);
  return daysLeft <= 3 ? "due_soon" : "active";
}

/** A loan can be renewed while active and under the school's renewal cap. */
export function canRenew(loan: LoanLike, settings: LibrarySettings): boolean {
  return !loan.returned_at && loan.renewed_count < settings.max_renewals;
}

/** A borrower can take another copy while under the school's max-books cap. */
export function canBorrow(activeLoans: number, settings: LibrarySettings): boolean {
  return activeLoans < settings.max_books;
}

export type CopyLike = { status: CopyStatus };
export type Availability = { total: number; available: number; issued: number; unavailable: number };

/** Stock availability for a resource from its physical copies. */
export function summarizeCopies(copies: CopyLike[]): Availability {
  const available = copies.filter((c) => c.status === "available").length;
  const issued = copies.filter((c) => c.status === "issued").length;
  return { total: copies.length, available, issued, unavailable: copies.length - available - issued };
}

/** Simple catalogue search across title, author, subject, ISBN and shelf location. */
export function matchesSearch(resource: { title: string; author: string | null; subject: string | null; isbn: string | null; shelf_location: string | null }, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [resource.title, resource.author, resource.subject, resource.isbn, resource.shelf_location]
    .filter(Boolean)
    .some((v) => v!.toLowerCase().includes(q));
}
