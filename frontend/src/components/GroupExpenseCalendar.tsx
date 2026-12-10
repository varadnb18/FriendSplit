import { useMemo, useState } from "react";
import {
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlinePencil,
  HiOutlinePlus,
  HiOutlineTrash,
} from "react-icons/hi";
import {
  CALENDAR_WEEKDAYS,
  buildMonthCalendarDays,
  toLocalDateStr,
} from "../utils/date";

export interface CalendarGroupMember {
  _id: string;
  name: string;
  email: string;
}

export interface CalendarGroupSplit {
  userId: CalendarGroupMember;
  amount: number;
}

export interface CalendarGroupExpense {
  _id: string;
  paidBy: CalendarGroupMember;
  amount: number;
  description: string;
  splitType: string;
  splits: CalendarGroupSplit[];
  date: string;
}

interface GroupExpenseCalendarProps {
  expenses: CalendarGroupExpense[];
  currentUserId?: string;
  todayStr: string;
  onAddForDate: (dateStr: string) => void;
  onEdit: (expense: CalendarGroupExpense) => void;
  onDelete: (expenseId: string) => void;
}

export default function GroupExpenseCalendar({
  expenses,
  currentUserId,
  todayStr,
  onAddForDate,
  onEdit,
  onDelete,
}: GroupExpenseCalendarProps) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const expensesByDate = useMemo(() => {
    const map: Record<string, CalendarGroupExpense[]> = {};
    expenses.forEach((exp) => {
      const key = toLocalDateStr(new Date(exp.date));
      if (!map[key]) map[key] = [];
      map[key].push(exp);
    });
    return map;
  }, [expenses]);

  const calendarDays = useMemo(
    () => buildMonthCalendarDays(viewYear, viewMonth, todayStr),
    [viewYear, viewMonth, todayStr]
  );

  const monthSummary = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-`;
    let total = 0;
    let count = 0;
    Object.entries(expensesByDate).forEach(([dateKey, list]) => {
      if (dateKey.startsWith(prefix)) {
        list.forEach((exp) => {
          total += exp.amount;
          count += 1;
        });
      }
    });
    return { total: Math.round(total * 100) / 100, count };
  }, [expensesByDate, viewYear, viewMonth]);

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

  const selectedExpenses = expensesByDate[selectedDate] || [];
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
              <span className="badge badge-info">
                Total: ₹{monthSummary.total.toLocaleString()}
              </span>
              <span className="badge badge-neutral">
                {monthSummary.count} expense{monthSummary.count !== 1 ? "s" : ""}
              </span>
            </div>
          </div>

          <div className="calendar-nav">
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
              className="btn btn-secondary btn-sm calendar-nav-today"
              onClick={handleGoToday}
            >
              Today
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleNextMonth}
              disabled={isCurrentMonth}
              style={{
                opacity: isCurrentMonth ? 0.4 : 1,
                cursor: isCurrentMonth ? "not-allowed" : "pointer",
              }}
              aria-label="Next Month"
            >
              <HiOutlineChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* 7-Column Grid */}
        <div className="calendar-scroll">
          <div className="calendar-grid">
            {CALENDAR_WEEKDAYS.map((day) => (
              <div key={day} className="calendar-weekday">
                {day}
              </div>
            ))}

            {calendarDays.map((cell) => {
              const dayExpenses = expensesByDate[cell.dateStr] || [];
              const visibleExpenses = dayExpenses.slice(0, 3);
              const extraCount = dayExpenses.length - visibleExpenses.length;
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
                  } ${cell.isFuture ? "future" : ""} ${isSelected ? "selected" : ""} ${
                    dayExpenses.length > 0 ? "has-events" : ""
                  }`}
                >
                  <div className="calendar-cell-head">
                    <span className="calendar-day-num">{cell.dayNum}</span>
                    {dayExpenses.length > 0 && (
                      <span className="calendar-day-count">
                        {dayExpenses.length}
                      </span>
                    )}
                  </div>

                  <div className="calendar-events">
                    {visibleExpenses.map((exp) => (
                      <div key={exp._id} className="calendar-chip expense">
                        <span>₹{exp.amount.toLocaleString()}</span>
                        <span className="calendar-chip-note">{exp.description}</span>
                      </div>
                    ))}
                    {extraCount > 0 && (
                      <div className="calendar-more">
                        +{extraCount}
                        <span className="calendar-more-label"> more</span>
                      </div>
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
              {selectedExpenses.length} expense{selectedExpenses.length !== 1 ? "s" : ""}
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

        {selectedExpenses.length === 0 ? (
          <p style={{ fontSize: "var(--font-size-sm)", color: "var(--text-muted)" }}>
            No expenses recorded on {selectedDateFormatted}.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
            {selectedExpenses.map((exp) => (
              <div key={exp._id} className="calendar-day-item">
                <div className="calendar-day-item-info">
                  <div className="flex-gap" style={{ flexWrap: "wrap", marginBottom: "4px" }}>
                    <span style={{ fontWeight: 700 }}>{exp.description}</span>
                    <span style={{ fontWeight: 700, color: "var(--accent-primary)" }}>
                      ₹{exp.amount.toLocaleString()}
                    </span>
                    <span className="badge badge-info">
                      Paid by {exp.paidBy?._id === currentUserId ? "You" : exp.paidBy?.name}
                    </span>
                    <span className="badge badge-neutral">{exp.splitType} split</span>
                  </div>
                  <div style={{ fontSize: "var(--font-size-xs)", color: "var(--text-muted)" }}>
                    Split:{" "}
                    {exp.splits.map((s) => (
                      <span key={s.userId?._id || Math.random()} style={{ marginRight: "var(--space-sm)" }}>
                        {s.userId?._id === currentUserId ? "You" : s.userId?.name}: ₹
                        {s.amount.toLocaleString()}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="calendar-day-item-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onEdit(exp)}
                    title="Edit Expense"
                    aria-label="Edit Expense"
                  >
                    <HiOutlinePencil size={14} /> Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => onDelete(exp._id)}
                    title="Delete Expense"
                    aria-label="Delete Expense"
                  >
                    <HiOutlineTrash size={14} /> Delete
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
