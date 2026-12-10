/**
 * Parses a date input (YYYY-MM-DD or ISO string) and checks that it is valid
 * and not in the future relative to the end of today.
 */
function isFutureDate(dateInput) {
  if (!dateInput) return { valid: true };

  const str = String(dateInput).trim();
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  const parsed = ymdMatch
    ? new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]))
    : new Date(str);

  if (Number.isNaN(parsed.getTime())) {
    return { valid: false, error: "Invalid date" };
  }

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  if (parsed > endOfToday) {
    return { valid: false, error: "Future dates are not allowed" };
  }

  return { valid: true, parsed };
}

module.exports = { isFutureDate };
