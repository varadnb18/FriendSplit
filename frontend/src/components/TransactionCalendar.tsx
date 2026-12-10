import { useMemo, useState } from "react";
import {
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlinePencil,
  HiOutlinePlus,
  HiOutlineTrash,
} from "react-icons/hi";

export interface CalendarTransaction {
  _id: string;
  amount: number;
  type: "given" | "received";
  date: string;
  note: string;
  settled: boolean;
}

interface TransactionCalendarProps {
  transactions: CalendarTransaction[];
  todayStr: string;
  onAddForDate: (dateStr: string) => void;
  onEdit: (transaction: CalendarTransaction) => void;
  onDelete: (transactionId: string) => void;
  onToggleSettle: (transactionId: string) => void;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toLocalDateStr(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function TransactionCalendar({
  transactions,
  todayStr,
  onAddForDate,
  onEdit,
  onDelete,
  onToggleSettle,
}: TransactionCalendarProps) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);

  // Group transactions by YYYY-MM-DD
  const transactionsByDate = useMemo(() => {
    const map: Record<string, CalendarTransaction[]> = {};
    transactions.forEach((t) => {
      const key = toLocalDateStr(new Date(t.date));
      if (!map[key]) map[key] = [];
      map[key].push(t);
    });
    return map;
  }, [transactions]);

  // Build 6-row (or 5-row) Monday-first grid for the viewed month
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const lastOfMonth = new Date(viewYear, viewMonth + 1, 0);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // Monday = 0, Sunday = 6
    const totalDays = lastOfMonth.getDate();
    const totalCells = Math.ceil((startOffset + totalDays) / 7) * 7;

    const cells: {
      dateStr: string;
      dayNum: number;
      inCurrentMonth: boolean;
      isFuture: boolean;
    }[] = [];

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
  }, [viewYear, viewMonth, todayStr]);

  // Monthly totals for the header summary
  const monthSummary = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-`;
    let given = 0;
    let received = 0;
    Object.entries(transactionsByDate).forEach(([dateKey, list]) => {
      if (dateKey.startsWith(prefix)) {
        list.forEach((t) => {
          if (t.type === "given") given += t.amount;
          else received += t.amount;
        });
      }
    });
    return { given, received };
  }, [transactionsByDate, viewYear, viewMonth]);

  const isCurrentMonth =
    viewYear === now.getFullYear() && viewMonth === now.getMonth();

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (isCurrentMonth) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayStr);
  };

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const selectedTransactions = transactionsByDate[selectedDate] || [];
  const selectedDateFormatted = new Date(`${selectedDate}T00:00:00`).toLocaleDateString(
    "en-IN",
    {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }
  );

  return (
    <div>
      <div className="calendar-shell animate-in">
        {/* Calendar Toolbar */}
        <div className="calendar-toolbar">
          <div>
            <div className="calendar-title">{monthLabel}</div>
            <div className="flex-gap" style={{ marginTop: "4px", flexWrap: "wrap" }}>
              <span className="badge badge-negative">
                Gave: ₹{monthSummary.given.toLocaleString()}
              </span>
              <span className="badge badge-positive">
                Received: ₹{monthSummary.received.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex-gap">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handlePrevMonth}
              aria-label="Previous Month"
            >
              <HiOutlineChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleGoToday}
            >
              Today
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleNextMonth}
              disabled={isCurrentMonth}
              style={{ opacity: isCurrentMonth ? 0.4 : 1, cursor: isCurrentMonth ? "not-allowed" : "pointer" }}
              aria-label="Next Month"
            >
              <HiOutlineChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* 7-column Calendar Grid */}
        <div className="calendar-scroll">
          <div className="calendar-grid">
            {WEEKDAYS.map((day) => (
              <div key={day} className="calendar-weekday">
                {day}
              </div>
            ))}

            {calendarDays.map((cell) => {
              const dayTxns = transactionsByDate[cell.dateStr] || [];
              const visibleTxns = dayTxns.slice(0, 3);
              const extraCount = dayTxns.length - visibleTxns.length;
              const isToday = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === selectedDate;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => {
                    if (!cell.isFuture) setSelectedDate(cell.dateStr);
                  }}
                  className={`calendar-cell ${!cell.inCurrentMonth ? "outside" : ""} ${
                    isToday ? "today" : ""
                  } ${cell.isFuture ? "future" : ""} ${isSelected ? "selected" : ""}`}
                >
                  <div className="calendar-cell-head">
                    <span className="calendar-day-num">{cell.dayNum}</span>
                    {dayTxns.length > 0 && (
                      <span
                        style={{
                          fontSize: "10px",
                          color: "var(--text-muted)",
                          fontWeight: 600,
                        }}
                      >
                        {dayTxns.length}
                      </span>
                    )}
                  </div>

                  <div className="calendar-events">
                    {visibleTxns.map((t) => (
                      <div key={t._id} className={`calendar-chip ${t.type}`}>
                        <span>
                          {t.type === "given" ? "-" : "+"}₹{t.amount.toLocaleString()}
                        </span>
                        {t.note ? (
                          <span className="calendar-chip-note">{t.note}</span>
                        ) : t.settled ? (
                          <span>✓</span>
                        ) : null}
                      </div>
                    ))}
                    {extraCount > 0 && (
                      <div className="calendar-more">+{extraCount} more</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Day Detail Panel */}
      <div className="calendar-day-panel">
        <div className="flex-between" style={{ marginBottom: "var(--space-md)" }}>
          <div>
            <h3 style={{ fontSize: "var(--font-size-base)", fontWeight: 700 }}>
              {selectedDateFormatted}
            </h3>
            <p style={{ fontSize: "var(--font-size-xs)", color: "var(--text-secondary)" }}>
              {selectedTransactions.length} transaction
              {selectedTransactions.length !== 1 ? "s" : ""}
            </p>
          </div>
          {selectedDate <= todayStr && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onAddForDate(selectedDate)}
            >
              <HiOutlinePlus size={14} /> Add on this date
            </button>
          )}
        </div>

        {selectedTransactions.length === 0 ? (
          <p style={{ fontSize: "var(--font-size-sm)", color: "var(--text-muted)" }}>
            No transactions recorded on {selectedDateFormatted}.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
            {selectedTransactions.map((t) => (
              <div key={t._id} className="calendar-day-item">
                <div>
                  <div className="flex-gap">
                    <span
                      style={{
                        fontWeight: 700,
                        color:
                          t.type === "given"
                            ? "var(--color-negative)"
                            : "var(--color-positive)",
                      }}
                    >
                      {t.type === "given" ? "💸 You gave" : "💰 You received"}{" "}
                      {t.type === "given" ? "-" : "+"}₹{t.amount.toLocaleString()}
                    </span>
                    {t.settled && (
                      <span className="badge badge-positive">✓ Settled</span>
                    )}
                  </div>
                  {t.note && (
                    <div
                      style={{
                        fontSize: "var(--font-size-xs)",
                        color: "var(--text-secondary)",
                        marginTop: "4px",
                      }}
                    >
                      📝 {t.note}
                    </div>
                  )}
                </div>

                <div className="flex-gap">
                  <button
                    type="button"
                    className={`btn btn-sm ${t.settled ? "btn-secondary" : "btn-primary"}`}
                    onClick={() => onToggleSettle(t._id)}
                    style={{ fontSize: "11px" }}
                  >
                    {t.settled ? "Mark Unsettled" : "Mark Settled"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onEdit(t)}
                    title="Edit Transaction"
                    aria-label="Edit Transaction"
                  >
                    <HiOutlinePencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => onDelete(t._id)}
                    title="Delete Transaction"
                    aria-label="Delete Transaction"
                  >
                    <HiOutlineTrash size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
