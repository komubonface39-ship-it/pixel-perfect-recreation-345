import worshipperLogo from "@/assets/logos/worshipper-online-cybers.png";

/** Platform identity only. Never substitute these values for a school's identity. */
export const BRAND = {
  product: "Worshipper Edu",
  company: "Worshipper Technologies",
  tagline: "Empowering Education Through Technology",
  mark: worshipperLogo,
} as const;

export const brandTitle = (page: string) => `${page} — ${BRAND.product}`;