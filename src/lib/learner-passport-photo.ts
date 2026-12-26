export const LEARNER_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export type PassportPhotoSelection = { file: File; x: number; y: number };

export function learnerPassportPathAllowed(path: string, schoolId: string, learnerId: string) {
  const parts = path.split("/");
  return parts.length === 3 && parts[0] === schoolId && parts[1] === learnerId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/i.test(parts[2] ?? "");
}

function isJpeg(bytes: Uint8Array) {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}
function isPng(bytes: Uint8Array) {
  return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
}

export async function validatePassportPhoto(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type)) throw new Error("Choose a JPG, JPEG or PNG image.");
  if (file.size > LEARNER_PHOTO_MAX_BYTES) throw new Error("The photograph must not exceed 2 MB.");
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!(isJpeg(bytes) || isPng(bytes))) throw new Error("The selected file is not a valid JPEG or PNG image.");
}

export async function cropPassportPhoto(file: File, position: { x: number; y: number }) {
  await validatePassportPhoto(file);
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const width = 512;
    const height = 640;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawnWidth = image.naturalWidth * scale;
    const drawnHeight = image.naturalHeight * scale;
    const excessX = drawnWidth - width;
    const excessY = drawnHeight - height;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare the photograph.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, -(excessX * position.x / 100), -(excessY * position.y / 100), drawnWidth, drawnHeight);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not crop the photograph.")), "image/jpeg", 0.9),
    );
    if (blob.size > LEARNER_PHOTO_MAX_BYTES) throw new Error("The cropped photograph exceeds 2 MB. Choose a smaller image.");
    return new File([blob], "passport-photo.jpg", { type: "image/jpeg", lastModified: Date.now() });
  } finally {
    URL.revokeObjectURL(source);
  }
}

