import { describe, expect, it } from "vitest";
import { validateDocumentFile } from "@/components/learner-documents";

const file = (name: string, size: number) => ({ name, size }) as File;

describe("validateDocumentFile", () => {
  it("accepts a small PDF", () => {
    expect(validateDocumentFile(file("birth-cert.pdf", 500_000))).toBeNull();
  });

  it("accepts images and Word documents", () => {
    expect(validateDocumentFile(file("photo.JPG", 2_000_000))).toBeNull();
    expect(validateDocumentFile(file("letter.docx", 100_000))).toBeNull();
  });

  it("rejects files over 10 MB", () => {
    expect(validateDocumentFile(file("big.pdf", 10 * 1024 * 1024 + 1))).toMatch(/limit is 10 MB/);
  });

  it("accepts a file of exactly 10 MB", () => {
    expect(validateDocumentFile(file("exact.pdf", 10 * 1024 * 1024))).toBeNull();
  });

  it("rejects unsupported types like executables", () => {
    expect(validateDocumentFile(file("virus.exe", 1000))).toMatch(/not a supported file type/);
  });

  it("rejects empty files", () => {
    expect(validateDocumentFile(file("empty.pdf", 0))).toMatch(/is empty/);
  });
});
