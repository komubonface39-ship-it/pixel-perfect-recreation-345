import { describe, expect, it } from "vitest";
import { LEARNER_PHOTO_MAX_BYTES, learnerPassportPathAllowed, validatePassportPhoto } from "@/components/learner-passport-photo";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x01]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe("learner passport photo validation", () => {
  it("accepts correctly signed JPEG and PNG uploads", async () => {
    await expect(validatePassportPhoto(new File([jpeg], "learner.jpg", { type: "image/jpeg" }))).resolves.toBeUndefined();
    await expect(validatePassportPhoto(new File([png], "learner.png", { type: "image/png" }))).resolves.toBeUndefined();
  });

  it("rejects unsupported types and mismatched file signatures", async () => {
    await expect(validatePassportPhoto(new File([jpeg], "learner.pdf", { type: "application/pdf" }))).rejects.toThrow("JPG, JPEG or PNG");
    await expect(validatePassportPhoto(new File(["not an image"], "fake.jpg", { type: "image/jpeg" }))).rejects.toThrow("not a valid");
  });

  it("rejects files larger than 2 MB", async () => {
    const bytes = new Uint8Array(LEARNER_PHOTO_MAX_BYTES + 1);
    bytes.set(jpeg);
    await expect(validatePassportPhoto(new File([bytes], "large.jpg", { type: "image/jpeg" }))).rejects.toThrow("2 MB");
  });

  it("only accepts a unique JPEG path under the matching school and learner", () => {
    const photo = "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.jpg";
    expect(learnerPassportPathAllowed(photo, "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222")).toBe(true);
    expect(learnerPassportPathAllowed(photo, "99999999-9999-4999-8999-999999999999", "22222222-2222-4222-8222-222222222222")).toBe(false);
    expect(learnerPassportPathAllowed(photo, "11111111-1111-4111-8111-111111111111", "99999999-9999-4999-8999-999999999999")).toBe(false);
    expect(learnerPassportPathAllowed("../outside.jpg", "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222")).toBe(false);
  });
});
