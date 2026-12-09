import { useMemo } from "react";

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

/**
 * Shared year/month/day filter range used by admin report pages.
 * Missing year means no date filter; missing month/day widens the range.
 */
export function useReportDateRange(year: string, month: string, day: string) {
  return useMemo(() => {
    let from: string | undefined;
    let to: string | undefined;
    if (year) {
      const y = Number(year);
      const m = month ? Number(month) : 0;
      if (!m) {
        from = `${y}-01-01`;
        to = `${y}-12-31`;
      } else {
        const lastDay = new Date(y, m, 0).getDate();
        if (!day) {
          from = `${y}-${pad2(m)}-01`;
          to = `${y}-${pad2(m)}-${pad2(lastDay)}`;
        } else {
          from = `${y}-${pad2(m)}-${pad2(Number(day))}`;
          to = from;
        }
      }
    }

    const currentYear = new Date().getFullYear();
    const yearOptions = Array.from({ length: 5 }, (_, index) =>
      String(currentYear - index),
    );
    const daysInMonth =
      year && month ? new Date(Number(year), Number(month), 0).getDate() : 31;

    return { from, to, yearOptions, daysInMonth };
  }, [year, month, day]);
}
