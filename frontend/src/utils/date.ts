/**
 * Formats a Date object as a local YYYY-MM-DD string.
 */
export function toLocalDateStr(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export interface CalendarCell {
  dateStr: string;
  dayNum: number;
  inCurrentMonth: boolean;
  isFuture: boolean;
}

/**
 * Builds Monday-first calendar cells for a given month and year.
 */
export function buildMonthCalendarDays(
  viewYear: number,
  viewMonth: number,
  todayStr: string
): CalendarCell[] {
  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const lastOfMonth = new Date(viewYear, viewMonth + 1, 0);
  const startOffset = (firstOfMonth.getDay() + 6) % 7; // Monday = 0, Sunday = 6
  const totalDays = lastOfMonth.getDate();
  const totalCells = Math.ceil((startOffset + totalDays) / 7) * 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const cellDate = new Date(viewYear, viewMonth, 1 - startOffset + i);
    const dateStr = toLocalDateStr(cellDate);
    cells.push({
      dateStr,
      dayNum: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === viewMonth,
      isFuture: dateStr > todayStr,
    });
  }
  return cells;
}

export const CALENDAR_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
