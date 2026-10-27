/**
 * Placeholder email sender. Real sending is activated by running the email
 * template scaffold after the school's sender domain is set up and verified
 * (More -> Emails). Until then every send fails openly instead of pretending.
 */
export const EMAIL_CONFIGURED = false;

export async function sendTemplateEmail(
  _template: string,
  _to: string,
  _options: { templateData?: Record<string, string>; idempotencyKey?: string } = {},
): Promise<{ sent: boolean; reason?: string }> {
  throw new Error("Email sending is not set up yet — the school's sender domain has not been configured.");
}
