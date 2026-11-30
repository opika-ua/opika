const FULL_DATE = new Intl.DateTimeFormat("uk", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * «листопада 2026»: the month in the genitive, which «Удома з …» needs and only a full date gives,
 * then the year; the day and the «р.» literal drop out with it (owner, 2026-11-30). Native `Intl`,
 * no month list; the server sends only the month, so mid-month is as good as any day.
 */
export function homeMonthLabel(adopted: { readonly year: number; readonly month: number }): string {
  const parts = FULL_DATE.formatToParts(new Date(Date.UTC(adopted.year, adopted.month - 1, 15)));
  const month = parts.find((part) => part.type === "month")?.value;
  const year = parts.find((part) => part.type === "year")?.value;
  if (month === undefined || year === undefined) {
    throw new Error("homeMonthLabel: Intl gave no month or year part");
  }
  return `${month} ${year}`;
}
