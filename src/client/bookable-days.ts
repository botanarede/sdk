/** `YYYY-MM-DD` of `date` in local time. */
function localDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * The bookable days of a booking rule from `today` for `days` days: allowed
 * weekdays only, blocked dates removed. The API re-checks every rule.
 */
export function bookableDays(
  rule: { readonly weekdays: readonly number[]; readonly blockedDates: readonly string[] },
  today: Date,
  days = 60,
): string[] {
  const blocked = new Set(rule.blockedDates);
  const result: string[] = [];
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  for (let i = 0; i < days; i += 1) {
    const day = localDay(cursor);
    if (rule.weekdays.includes(cursor.getDay()) && !blocked.has(day)) result.push(day);
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}
