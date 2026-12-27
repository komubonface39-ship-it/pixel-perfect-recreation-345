/** Report-generation dates use the school's local timezone (Kenya). */
export function reportGenerationDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}
