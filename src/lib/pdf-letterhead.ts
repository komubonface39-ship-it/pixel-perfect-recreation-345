import type { jsPDF } from "jspdf";

export interface PdfLetterhead {
  name: string;
  code: string;
  contacts: string;
  logoUrl: string | null;
  signatureUrl?: string | null;
  stampUrl?: string | null;
  headteacherName?: string;
  initials: string;
}

/** Loads an image as a PNG data URL; resolves null (never throws) when it cannot be read. */
export async function imageDataUrl(url: string | null): Promise<{ data: string; ratio: number } | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const src = URL.createObjectURL(await res.blob());
    try {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext("2d"); if (!ctx || !c.width || !c.height) return null;
      ctx.drawImage(img, 0, 0);
      return { data: c.toDataURL("image/png"), ratio: c.width / c.height };
    } finally { URL.revokeObjectURL(src); }
  } catch { return null; }
}

/** Draws the school letterhead centred on the current page (millimetres) and returns the next free y position. */
export async function drawPdfLetterhead(doc: jsPDF, id: PdfLetterhead, title: string, subtitle = ""): Promise<number> {
  const mid = doc.internal.pageSize.getWidth() / 2;
  const logo = await imageDataUrl(id.logoUrl);
  let y = 8;
  if (logo) { const h = 16, w = Math.min(30, h * logo.ratio); doc.addImage(logo.data, "PNG", mid - w / 2, y, w, w / logo.ratio); }
  else { doc.setLineWidth(0.5); doc.circle(mid, y + 8, 8); doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text(id.initials, mid, y + 9.5, { align: "center" }); }
  y += 21;
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text("REPUBLIC OF KENYA · MINISTRY OF EDUCATION", mid, y, { align: "center" }); y += 5.5;
  doc.setFontSize(14); doc.text(id.name.toUpperCase(), mid, y, { align: "center" }); y += 4.5;
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.text(`School code: ${id.code || "—"}${id.contacts ? ` · ${id.contacts}` : ""}`, mid, y, { align: "center" }); y += 6;
  doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text(title.toUpperCase(), mid, y, { align: "center" }); y += 5;
  if (subtitle) { doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.text(subtitle, mid, y, { align: "center" }); y += 5; }
  doc.setLineWidth(0.4); doc.line(14, y - 2, doc.internal.pageSize.getWidth() - 14, y - 2);
  return y + 2;
}
