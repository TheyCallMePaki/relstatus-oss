export interface SmsSender {
  /**
   * Sends a one-time code. On Kavenegar this goes through verify/lookup,
   * which uses shared sender lines with a pre-approved template — no line
   * rental, highest delivery priority, and not subject to filtering.
   */
  sendOtp(to: string, code: string): Promise<void>

  /**
   * Sends free-form text. Requires a rented dedicated line on Kavenegar,
   * so nothing in Phase 1 uses it — it exists for Phase 2 renewal reminders.
   */
  send(to: string, text: string): Promise<void>
}
