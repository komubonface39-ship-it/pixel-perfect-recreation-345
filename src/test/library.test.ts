import { describe, it, expect } from "vitest";
import {
  computeDueDate, loanState, canRenew, canBorrow, summarizeCopies, matchesSearch,
  DEFAULT_LIBRARY_SETTINGS, LIBRARY_CATEGORIES, COPY_CONDITIONS,
} from "@/lib/library";

describe("due dates from school rules", () => {
  it("adds the configured loan days to the issue date", () => {
    expect(computeDueDate("2026-10-27T08:00:00Z", 14)).toBe("2026-11-10");
    expect(computeDueDate("2026-10-27", 7)).toBe("2026-11-03");
  });
  it("default school rule is 14 days, 2 renewals, 3 books", () => {
    expect(DEFAULT_LIBRARY_SETTINGS).toEqual({ loan_days: 14, max_renewals: 2, max_books: 3 });
  });
});

describe("loan state and overdue tracking", () => {
  const today = "2026-10-27";
  it("a returned loan is never overdue", () => {
    expect(loanState({ due_date: "2026-10-01", returned_at: "2026-10-20T10:00:00Z", renewed_count: 0 }, today)).toBe("returned");
  });
  it("an active loan past its due date is overdue", () => {
    expect(loanState({ due_date: "2026-10-26", returned_at: null, renewed_count: 0 }, today)).toBe("overdue");
  });
  it("a loan due within 3 days is due soon", () => {
    expect(loanState({ due_date: "2026-10-29", returned_at: null, renewed_count: 0 }, today)).toBe("due_soon");
  });
  it("a loan due later is simply active", () => {
    expect(loanState({ due_date: "2026-11-10", returned_at: null, renewed_count: 0 }, today)).toBe("active");
  });
});

describe("renewal and borrowing limits", () => {
  const s = { loan_days: 14, max_renewals: 2, max_books: 3 };
  it("renews while under the renewal cap and not returned", () => {
    expect(canRenew({ due_date: "2026-11-10", returned_at: null, renewed_count: 1 }, s)).toBe(true);
    expect(canRenew({ due_date: "2026-11-10", returned_at: null, renewed_count: 2 }, s)).toBe(false);
    expect(canRenew({ due_date: "2026-11-10", returned_at: "2026-10-27T09:00:00Z", renewed_count: 0 }, s)).toBe(false);
  });
  it("blocks borrowing past the max-books cap", () => {
    expect(canBorrow(2, s)).toBe(true);
    expect(canBorrow(3, s)).toBe(false);
  });
});

describe("stock availability", () => {
  it("counts available, issued and unavailable copies", () => {
    const copies = [
      { status: "available" as const }, { status: "available" as const },
      { status: "issued" as const }, { status: "lost" as const },
    ];
    expect(summarizeCopies(copies)).toEqual({ total: 4, available: 2, issued: 1, unavailable: 1 });
  });
  it("handles an empty stock", () => {
    expect(summarizeCopies([])).toEqual({ total: 0, available: 0, issued: 0, unavailable: 0 });
  });
});

describe("catalogue search", () => {
  const book = { title: "River and the Source", author: "Margaret Ogola", subject: "English", isbn: "9789966", shelf_location: "Shelf B3" };
  it("matches title, author, subject, ISBN and shelf", () => {
    expect(matchesSearch(book, "ogola")).toBe(true);
    expect(matchesSearch(book, "9966")).toBe(true);
    expect(matchesSearch(book, "b3")).toBe(true);
    expect(matchesSearch(book, "chemistry")).toBe(false);
  });
  it("an empty query matches everything", () => {
    expect(matchesSearch(book, "  ")).toBe(true);
  });
});

describe("catalogue vocabulary", () => {
  it("covers textbooks, reference and other resource categories", () => {
    expect(LIBRARY_CATEGORIES).toContain("textbook");
    expect(LIBRARY_CATEGORIES).toContain("reference");
  });
  it("tracks copy conditions including damaged and lost", () => {
    expect(COPY_CONDITIONS).toContain("damaged");
    expect(COPY_CONDITIONS).toContain("lost");
  });
});
