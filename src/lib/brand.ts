/** Platform identity only. Never substitute these values for a school's identity. */
export const BRAND = {
  product: "Worshipper Edu",
  company: "Worshipper Technologies",
  tagline: "Empowering Education Through Technology",
  mark: "/favicon.svg",
} as const;

export const brandTitle = (page: string) => `${page} — ${BRAND.product}`;