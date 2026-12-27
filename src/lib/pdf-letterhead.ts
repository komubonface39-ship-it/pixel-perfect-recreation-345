import type { jsPDF } from "jspdf";

export interface PdfLetterhead {
  name: string;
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

/** Draws the school letterhead and returns the next free y position. */
export async function drawPdfLetterhead(
  doc: jsPDF,
  id: PdfLetterhead,
  title: string,
  subtitle = "",
): Promise<number> {
  const mid = doc.internal.pageSize.getWidth() / 2;
  const logo = await imageDataUrl(id.logoUrl);

  let y = 8;

  if (logo) {
    const h = 16;
    const w = Math.min(30, h * logo.ratio);
    doc.addImage(logo.data, "PNG", mid - w / 2, y, w, w / logo.ratio);
  } else {
    doc.setLineWidth(0.5);
    doc.circle(mid, y + 8, 8);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(id.initials, mid, y + 9.5, { align: "center" });
  }

  y += 21;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("REPUBLIC OF KENYA · MINISTRY OF EDUCATION", mid, y, {
    align: "center",
  });
  y += 5.5;

  doc.setFontSize(14);
  doc.text(id.name.toUpperCase(), mid, y, { align: "center" });
  y += 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const contactLines = id.contacts ? doc.splitTextToSize(id.contacts, doc.internal.pageSize.getWidth() - 28) : [];
  if (contactLines.length) { doc.text(contactLines, mid, y, { align: "center" }); y += contactLines.length * 3.5 + 2; }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(title.toUpperCase(), mid, y, { align: "center" });
  y += 5;

  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(subtitle, mid, y, { align: "center" });
    y += 5;
  }

  doc.setLineWidth(0.4);
  doc.line(14, y - 2, doc.internal.pageSize.getWidth() - 14, y - 2);

  return y + 2;
}

/** Adds official school signatories at the bottom of a PDF report. */
export async function drawPdfSignatures(
  doc: jsPDF,
  id: PdfLetterhead,
  y: number,
): Promise<void> {
  const pageHeight = doc.internal.pageSize.getHeight();

  if (y > pageHeight - 55) {
    doc.addPage();
    y = 25;
  }

  const left = 18;
  const right = doc.internal.pageSize.getWidth() - 85;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);

  doc.text("Class teacher:", left, y);
  doc.line(left, y + 17, left + 55, y + 17);

  doc.text("Deputy headteacher:", right, y);
  doc.line(right, y + 17, right + 55, y + 17);

  y += 27;

  doc.text("Headteacher:", left, y);

  if (id.headteacherName) {
    doc.setFont("helvetica", "bold");
    doc.text(id.headteacherName, left, y + 5);
    doc.setFont("helvetica", "normal");
  }

  const signature = await imageDataUrl(id.signatureUrl);
  if (signature) {
    const h = 12;
    const w = Math.min(40, h * signature.ratio);
    doc.addImage(signature.data, "PNG", left, y + 6, w, w / signature.ratio);
  }

  doc.line(left, y + 22, left + 55, y + 22);

  const stamp = await imageDataUrl(id.stampUrl);
  if (stamp) {
    const h = 22;
    const w = Math.min(35, h * stamp.ratio);
    doc.addImage(stamp.data, "PNG", right, y - 3, w, w / stamp.ratio);
  }

  doc.text("Official school stamp", right, y + 25);
}
