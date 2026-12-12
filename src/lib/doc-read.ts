/** Browser-side reading of an uploaded school document into something the review screens can use. */
export type UploadContent =
  | { kind: "sheet"; rows: string[][]; text: string }
  | { kind: "text"; text: string }
  | { kind: "file"; base64: string; mime: "application/pdf" | "image/png" | "image/jpeg"; name: string };

export const UPLOAD_ACCEPT = ".xlsx,.xls,.csv,.docx,.pdf,.jpg,.jpeg,.png";
const MAX_FILE = 6 * 1024 * 1024;

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf); let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function readUpload(file: File): Promise<UploadContent> {
  const name = file.name.toLowerCase();
  if (file.size > 15 * 1024 * 1024) throw new Error("That file is larger than 15 MB.");
  if (/\.(xlsx|xls|csv)$/.test(name)) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const rows: string[][] = []; const text: string[] = [];
    for (const sheet of wb.SheetNames) {
      const ws = wb.Sheets[sheet]; if (!ws) continue;
      rows.push(...XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "", raw: false }).map((r) => r.map((c) => String(c ?? "").trim())));
      text.push(`# ${sheet}\n${XLSX.utils.sheet_to_csv(ws)}`);
    }
    return { kind: "sheet", rows: rows.filter((r) => r.some(Boolean)), text: text.join("\n\n") };
  }
  if (/\.docx$/.test(name)) {
    const mammoth = await import("mammoth/mammoth.browser");
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    if (!value.trim()) throw new Error("No text could be read from that Word document.");
    return { kind: "text", text: value };
  }
  if (/\.doc$/.test(name)) throw new Error("Old .doc files cannot be read. Save the document as .docx or PDF and upload it again.");
  const mime = /\.pdf$/.test(name) ? "application/pdf" : /\.png$/.test(name) ? "image/png" : /\.jpe?g$/.test(name) ? "image/jpeg" : null;
  if (!mime) throw new Error("Upload an Excel, CSV, Word (.docx), PDF, JPG or PNG file.");
  if (file.size > MAX_FILE) throw new Error("PDFs and photos must be under 6 MB. Split the document or take a smaller photo.");
  return { kind: "file", base64: toBase64(await file.arrayBuffer()), mime, name: file.name };
}
