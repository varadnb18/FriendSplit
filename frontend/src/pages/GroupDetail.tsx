import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../utils/api";
import { useAuth } from "../context/AuthContext";
import toast from "react-hot-toast";
import {
  HiOutlinePlus,
  HiOutlineArrowLeft,
  HiOutlineX,
  HiOutlineArrowRight,
  HiOutlineLightningBolt,
  HiOutlineUserAdd,
  HiOutlinePencil,
  HiOutlineTrash,
  HiOutlineCalendar,
  HiOutlineViewList,
} from "react-icons/hi";
import GroupExpenseCalendar from "../components/GroupExpenseCalendar";
import { toLocalDateStr } from "../utils/date";

interface Member {
  _id: string;
  name: string;
  email: string;
}

interface Split {
  userId: Member;
  amount: number;
}

interface Expense {
  _id: string;
  paidBy: Member;
  amount: number;
  description: string;
  splitType: string;
  splits: Split[];
  date: string;
}

interface SimplifiedDebt {
  from: { userId: string; name: string };
  to: { userId: string; name: string };
  amount: number;
}

interface Balance {
  userId: string;
  name: string;
  email: string;
  amount: number;
}

export default function GroupDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const todayStr = toLocalDateStr();

  const [group, setGroup] = useState<{ _id: string; name: string; members: Member[] } | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [simplifiedDebts, setSimplifiedDebts] = useState<SimplifiedDebt[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [loading, setLoading] = useState(true);

  // Add / Edit expense modal
  const [showModal, setShowModal] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expAmount, setExpAmount] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [expPaidBy, setExpPaidBy] = useState("");
  const [expDate, setExpDate] = useState(() => toLocalDateStr());
  const [expSplitType, setExpSplitType] = useState<"equal" | "custom">("equal");
  const [customSplits, setCustomSplits] = useState<Record<string, string>>({});
  const [savingExpense, setSavingExpense] = useState(false);

  // Add member modal
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [newMemberEmails, setNewMemberEmails] = useState("");
  const [addingMember, setAddingMember] = useState(false);

  // Tab & view state
  const [activeTab, setActiveTab] = useState<"expenses" | "debts">("expenses");
  const [expenseView, setExpenseView] = useState<"list" | "calendar">("list");

  useEffect(() => {
    fetchGroupDetail();
    fetchSimplifiedDebts();
  }, [id]);

  const fetchGroupDetail = async () => {
    try {
      const res = await api.get(`/groups/${id}`);
      setGroup(res.data.group);
      setExpenses(res.data.expenses);
    } catch (err) {
      toast.error("Failed to load group");
      navigate("/groups");
    } finally {
      setLoading(false);
    }
  };

  const fetchSimplifiedDebts = async () => {
    try {
      const res = await api.get(`/expenses/simplified/${id}`);
      setSimplifiedDebts(res.data.simplifiedDebts);
      setBalances(res.data.balances);
    } catch (err) {
      console.error("Failed to load simplified debts");
    }
  };

  const openAddExpenseModal = (initialDate?: string) => {
    setEditingExpenseId(null);
    setExpDesc("");
    setExpAmount("");
    setExpDate(initialDate || toLocalDateStr());
    setExpSplitType("equal");
    setExpPaidBy(user?.id || group?.members[0]?._id || "");
    setCustomSplits({});
    setShowModal(true);
  };

  const openEditExpenseModal = (expense: Expense) => {
    setEditingExpenseId(expense._id);
    setExpDesc(expense.description);
    setExpAmount(String(expense.amount));
    setExpPaidBy(expense.paidBy?._id || user?.id || "");
    setExpDate(toLocalDateStr(new Date(expense.date)));
    const splitType = expense.splitType === "custom" ? "custom" : "equal";
    setExpSplitType(splitType);

    const initialSplits: Record<string, string> = {};
    if (group) {
      group.members.forEach((m) => {
        initialSplits[m._id] = "";
      });
    }
    expense.splits.forEach((s) => {
      if (s.userId?._id) {
        initialSplits[s.userId._id] = String(s.amount);
      }
    });
    setCustomSplits(initialSplits);
    setShowModal(true);
  };

  const handleDistributeEqually = () => {
    if (!group || group.members.length === 0) return;
    const total = parseFloat(expAmount);
    if (!total || total <= 0) {
      toast.error("Enter a valid total amount first");
      return;
    }
    const totalPaise = Math.round(total * 100);
    const basePaise = Math.floor(totalPaise / group.members.length);
    const remainder = totalPaise % group.members.length;
    const nextSplits: Record<string, string> = {};
    group.members.forEach((m, idx) => {
      const share = (basePaise + (idx < remainder ? 1 : 0)) / 100;
      nextSplits[m._id] = share.toFixed(2);
    });
    setCustomSplits(nextSplits);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(expAmount);
    if (!numAmount || numAmount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    if (!expDesc.trim()) {
      toast.error("Enter a description");
      return;
    }
    if (expDate && expDate > todayStr) {
      toast.error("Future dates are not allowed");
      return;
    }

    let splitsPayload: { userId: string; amount: number }[] | undefined;

    if (expSplitType === "custom") {
      if (!group) return;

      const parsedSplits: { userId: string; amount: number }[] = [];
      let totalCustom = 0;

      for (const member of group.members) {
        const raw = customSplits[member._id] ?? "";
        const val = raw.trim() === "" ? 0 : parseFloat(raw);
        if (Number.isNaN(val) || val < 0) {
          toast.error(`Enter a valid split amount for ${member.name}`);
          return;
        }
        const rounded = Math.round(val * 100) / 100;
        totalCustom += rounded;
        if (rounded > 0) {
          parsedSplits.push({ userId: member._id, amount: rounded });
        }
      }

      if (Math.abs(totalCustom - numAmount) > 0.01 || parsedSplits.length === 0) {
        toast.error(
          `Custom splits (₹${totalCustom.toFixed(2)}) must equal total amount (₹${numAmount.toFixed(2)})`
        );
        return;
      }

      splitsPayload = parsedSplits;
    }

    setSavingExpense(true);
    try {
      const payload = {
        groupId: id,
        amount: numAmount,
        description: expDesc.trim(),
        splitType: expSplitType,
        paidBy: expPaidBy || user?.id,
        date: expDate || todayStr,
        ...(expSplitType === "custom" ? { splits: splitsPayload } : {}),
      };

      if (editingExpenseId) {
        await api.put(`/expenses/${editingExpenseId}`, payload);
        toast.success("Expense updated! ✅");
      } else {
        await api.post("/expenses", payload);
        toast.success("Expense added! ✅");
      }

      setExpAmount("");
      setExpDesc("");
      setCustomSplits({});
      setEditingExpenseId(null);
      setShowModal(false);
      fetchGroupDetail();
      fetchSimplifiedDebts();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || "Failed to save expense");
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (!confirm("Delete this expense?")) return;
    try {
      await api.delete(`/expenses/${expenseId}`);
      toast.success("Expense deleted");
      fetchGroupDetail();
      fetchSimplifiedDebts();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || "Failed to delete expense");
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const emails = newMemberEmails
      .split(",")
      .map((email) => email.trim())
      .filter((email) => email.length > 0);

    if (emails.length === 0) {
      toast.error("Enter at least one member email");
      return;
    }

    setAddingMember(true);
    try {
      const res = await api.post(`/groups/${id}/members`, {
        memberEmails: emails,
      });
      setGroup(res.data);
      setNewMemberEmails("");
      setShowAddMemberModal(false);
      toast.success("Member added to group! 🎉");
      fetchSimplifiedDebts();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || "Failed to add member");
    } finally {
      setAddingMember(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="main-content">
        <div className="spinner"></div>
      </div>
    );
  }

  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const parsedExpAmount = parseFloat(expAmount) || 0;
  const assignedCustomTotal = group
    ? group.members.reduce((sum, m) => {
        const val = parseFloat(customSplits[m._id] || "0");
        return sum + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0)
    : 0;
  const customRemaining = Math.round((parsedExpAmount - assignedCustomTotal) * 100) / 100;

  return (
    <div className="main-content">
      {/* Header */}
      <div className="flex-between" style={{ marginBottom: "var(--space-xl)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)", minWidth: 0 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => navigate("/groups")}>
            <HiOutlineArrowLeft />
          </button>
          <div style={{ minWidth: 0 }}>
            <h1 style={{
              fontSize: "var(--font-size-2xl)",
              fontWeight: 800,
              background: "var(--accent-gradient)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              overflowWrap: "anywhere",
            }}>
              {group?.name}
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "var(--font-size-sm)" }}>
              {group?.members.length} members • ₹{totalExpenses.toLocaleString()} total
            </p>
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => openAddExpenseModal()} id="add-expense-btn">
          <HiOutlinePlus /> Add Expense
        </button>
      </div>

      {/* Members Avatars */}
      <div className="card" style={{ marginBottom: "var(--space-xl)" }}>
        <div className="flex-between" style={{ marginBottom: "var(--space-md)" }}>
          <h3 style={{ fontSize: "var(--font-size-sm)", fontWeight: 600, color: "var(--text-secondary)" }}>
            Members ({group?.members.length || 0})
          </h3>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setShowAddMemberModal(true)}
            id="add-member-btn"
          >
            <HiOutlineUserAdd size={15} /> Add Member
          </button>
        </div>
        <div style={{ display: "flex", gap: "var(--space-md)", flexWrap: "wrap" }}>
          {group?.members.map((member) => (
            <div
              key={member._id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "var(--space-sm)",
                padding: "6px 12px",
                background: "var(--bg-input)",
                borderRadius: "var(--radius-full)",
                fontSize: "var(--font-size-sm)",
              }}
            >
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  background: "var(--accent-gradient)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "white",
                }}
              >
                {member.name.charAt(0).toUpperCase()}
              </div>
              <span>{member.name}</span>
              {member._id === user?.id && (
                <span className="badge badge-info" style={{ fontSize: "10px" }}>You</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div style={{
        display: "flex",
        gap: "var(--space-xs)",
        marginBottom: "var(--space-lg)",
        background: "var(--bg-input)",
        borderRadius: "var(--radius-md)",
        padding: "4px",
      }}>
        <button
          className={`btn btn-sm ${activeTab === "expenses" ? "btn-primary" : ""}`}
          onClick={() => setActiveTab("expenses")}
          style={{ flex: 1 }}
        >
          Expenses ({expenses.length})
        </button>
        <button
          className={`btn btn-sm ${activeTab === "debts" ? "btn-primary" : ""}`}
          onClick={() => setActiveTab("debts")}
          style={{ flex: 1 }}
        >
          <HiOutlineLightningBolt /> Simplified Debts
        </button>
      </div>

      {/* Expenses Tab */}
      {activeTab === "expenses" && (
        <>
          <div className="flex-between" style={{ marginBottom: "var(--space-md)" }}>
            <h2 style={{ fontSize: "var(--font-size-lg)", fontWeight: 700 }}>
              Expense History
            </h2>
            <div
              style={{
                display: "inline-flex",
                gap: "4px",
                background: "var(--bg-input)",
                borderRadius: "var(--radius-md)",
                padding: "4px",
                border: "1px solid var(--border-color)",
              }}
            >
              <button
                type="button"
                className={`btn btn-sm ${expenseView === "list" ? "btn-primary" : ""}`}
                onClick={() => setExpenseView("list")}
                id="group-view-list-btn"
              >
                <HiOutlineViewList size={15} /> List
              </button>
              <button
                type="button"
                className={`btn btn-sm ${expenseView === "calendar" ? "btn-primary" : ""}`}
                onClick={() => setExpenseView("calendar")}
                id="group-view-calendar-btn"
              >
                <HiOutlineCalendar size={15} /> Calendar
              </button>
            </div>
          </div>

          {expenseView === "calendar" ? (
            <GroupExpenseCalendar
              expenses={expenses}
              currentUserId={user?.id}
              todayStr={todayStr}
              onAddForDate={(d) => openAddExpenseModal(d)}
              onEdit={openEditExpenseModal}
              onDelete={handleDeleteExpense}
            />
          ) : expenses.length === 0 ? (
            <div className="empty-state">
              <div className="icon">🧾</div>
              <h3>No expenses yet</h3>
              <p>Add the first expense for this group</p>
              <button className="btn btn-primary" onClick={() => openAddExpenseModal()}>
                <HiOutlinePlus /> Add Expense
              </button>
            </div>
          ) : (
            <div className="list-grid">
              {expenses.map((expense, index) => (
                <div
                  key={expense._id}
                  className="card animate-in"
                  style={{ animationDelay: `${index * 0.05}s` }}
                >
                  <div className="flex-between" style={{ marginBottom: "var(--space-sm)" }}>
                    <h3 style={{ fontWeight: 600 }}>{expense.description}</h3>
                    <span style={{ fontWeight: 700, fontSize: "var(--font-size-lg)", color: "var(--accent-primary)" }}>
                      ₹{expense.amount.toLocaleString()}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)", marginBottom: "var(--space-sm)", flexWrap: "wrap" }}>
                    <span className="badge badge-info">
                      Paid by {expense.paidBy?._id === user?.id ? "You" : expense.paidBy?.name}
                    </span>
                    <span className="badge badge-neutral">{expense.splitType} split</span>
                    <span style={{ fontSize: "var(--font-size-xs)", color: "var(--text-muted)", marginLeft: "auto" }}>
                      {formatDate(expense.date)}
                    </span>
                  </div>
                  <div style={{ fontSize: "var(--font-size-xs)", color: "var(--text-muted)", marginBottom: "var(--space-sm)" }}>
                    Split: {expense.splits.map((s) => (
                      <span key={s.userId?._id || Math.random()} style={{ marginRight: "var(--space-sm)" }}>
                        {s.userId?._id === user?.id ? "You" : s.userId?.name}: ₹{s.amount.toLocaleString()}
                      </span>
                    ))}
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-sm)", borderTop: "1px solid var(--border-color)", paddingTop: "var(--space-sm)" }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => openEditExpenseModal(expense)}
                      title="Edit Expense"
                      aria-label="Edit Expense"
                    >
                      <HiOutlinePencil size={14} /> Edit
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteExpense(expense._id)}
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
        </>
      )}

      {/* Simplified Debts Tab */}
      {activeTab === "debts" && (
        <>
          {/* Individual Balances */}
          <div style={{ marginBottom: "var(--space-lg)" }}>
            <h3 style={{ fontSize: "var(--font-size-sm)", fontWeight: 600, marginBottom: "var(--space-md)", color: "var(--text-secondary)" }}>
              Individual Balances
            </h3>
            <div className="list-grid">
              {balances.map((b) => (
                <div
                  key={b.userId}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "var(--space-sm)",
                    flexWrap: "wrap",
                    padding: "var(--space-md)",
                    background: "var(--bg-card)",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--border-color)",
                  }}
                >
                  <span style={{ fontWeight: 500 }}>
                    {b.userId === user?.id ? "You" : b.name}
                  </span>
                  <span
                    style={{
                      fontWeight: 700,
                      color:
                        b.amount > 0
                          ? "var(--color-positive)"
                          : b.amount < 0
                          ? "var(--color-negative)"
                          : "var(--text-secondary)",
                    }}
                  >
                    {b.amount > 0
                      ? `gets back ₹${b.amount.toLocaleString()}`
                      : b.amount < 0
                      ? `owes ₹${Math.abs(b.amount).toLocaleString()}`
                      : "settled ✓"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Simplified Flows */}
          <h3 style={{ fontSize: "var(--font-size-sm)", fontWeight: 600, marginBottom: "var(--space-md)", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
            <HiOutlineLightningBolt style={{ color: "var(--color-warning)" }} />
            Minimum Transactions to Settle
          </h3>

          {simplifiedDebts.length === 0 ? (
            <div className="card" style={{ textAlign: "center", padding: "var(--space-xl)", color: "var(--color-positive)" }}>
              ✅ All debts are settled!
            </div>
          ) : (
            simplifiedDebts.map((debt, i) => (
              <div className="debt-flow animate-in" key={i} style={{ animationDelay: `${i * 0.1}s` }}>
                <span className="person" style={{ color: "var(--color-negative)" }}>
                  {debt.from.userId === user?.id ? "You" : debt.from.name}
                </span>
                <HiOutlineArrowRight className="arrow" />
                <span className="person" style={{ color: "var(--color-positive)" }}>
                  {debt.to.userId === user?.id ? "You" : debt.to.name}
                </span>
                <span className="debt-amount">₹{debt.amount.toLocaleString()}</span>
              </div>
            ))
          )}
        </>
      )}

      {/* Add / Edit Expense Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingExpenseId ? "Edit Expense" : "Add Expense"}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>
                <HiOutlineX size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveExpense}>
              <div className="form-group">
                <label className="form-label">Description</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Dinner, Cab fare..."
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  autoFocus
                  id="expense-desc"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Amount (₹)</label>
                <input
                  type="number"
                  className="form-input"
                  placeholder="Enter total amount"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  min="0.01"
                  step="0.01"
                  id="expense-amount"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Date</label>
                <input
                  type="date"
                  className="form-input"
                  value={expDate}
                  max={todayStr}
                  onChange={(e) => setExpDate(e.target.value)}
                  id="expense-date"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Paid By</label>
                <select
                  className="form-select"
                  value={expPaidBy}
                  onChange={(e) => setExpPaidBy(e.target.value)}
                  id="expense-paid-by"
                >
                  {group?.members.map((member) => (
                    <option
                      key={member._id}
                      value={member._id}
                      style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}
                    >
                      {member._id === user?.id ? `${member.name} (You)` : member.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Split Type</label>
                <div className="modal-two-col">
                  <button
                    type="button"
                    className={`btn ${expSplitType === "equal" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setExpSplitType("equal")}
                    id="split-equal"
                  >
                    ⚖️ Equal Split
                  </button>
                  <button
                    type="button"
                    className={`btn ${expSplitType === "custom" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setExpSplitType("custom")}
                    id="split-custom"
                  >
                    ✏️ Custom Split
                  </button>
                </div>
              </div>

              {expSplitType === "equal" ? (
                <p style={{ fontSize: "var(--font-size-xs)", color: "var(--text-muted)", marginBottom: "var(--space-md)" }}>
                  💡 Equal split divides the total among all {group?.members.length} members.
                </p>
              ) : (
                <div className="custom-split-box">
                  <div className="custom-split-header">
                    <span className="custom-split-title">
                      Enter each member&apos;s share
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm custom-split-auto-btn"
                      onClick={handleDistributeEqually}
                    >
                      Split Equally
                    </button>
                  </div>

                  <div className="custom-split-list">
                    {group?.members.map((member) => (
                      <div key={member._id} className="custom-split-row">
                        <span className="custom-split-member">
                          {member._id === user?.id ? `${member.name} (You)` : member.name}
                        </span>
                        <input
                          type="number"
                          className="form-input custom-split-input"
                          placeholder="0.00"
                          min="0"
                          step="0.01"
                          value={customSplits[member._id] ?? ""}
                          onChange={(e) =>
                            setCustomSplits((prev) => ({
                              ...prev,
                              [member._id]: e.target.value,
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>

                  <div className="custom-split-summary">
                    <span style={{ color: "var(--text-secondary)" }}>
                      Assigned: ₹{assignedCustomTotal.toFixed(2)} / ₹{parsedExpAmount.toFixed(2)}
                    </span>
                    <span
                      style={{
                        fontWeight: 600,
                        color:
                          parsedExpAmount > 0 && Math.abs(customRemaining) <= 0.01
                            ? "var(--color-positive)"
                            : customRemaining < -0.01
                            ? "var(--color-negative)"
                            : "var(--color-warning)",
                      }}
                    >
                      {parsedExpAmount <= 0
                        ? "Enter total amount"
                        : Math.abs(customRemaining) <= 0.01
                        ? "✓ Matches total"
                        : customRemaining > 0
                        ? `Remaining: ₹${customRemaining.toFixed(2)}`
                        : `Exceeds by ₹${Math.abs(customRemaining).toFixed(2)}`}
                    </span>
                  </div>
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={savingExpense}
                id="submit-expense"
              >
                {savingExpense
                  ? editingExpenseId
                    ? "Updating..."
                    : "Adding..."
                  : editingExpenseId
                  ? "Save Changes"
                  : "Add Expense"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Member Modal */}
      {showAddMemberModal && (
        <div className="modal-overlay" onClick={() => setShowAddMemberModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Add Member</h2>
              <button className="modal-close" onClick={() => setShowAddMemberModal(false)}>
                <HiOutlineX size={20} />
              </button>
            </div>
            <form onSubmit={handleAddMember}>
              <div className="form-group">
                <label className="form-label">Member Email(s) (comma-separated)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="friend1@email.com, friend2@email.com"
                  value={newMemberEmails}
                  onChange={(e) => setNewMemberEmails(e.target.value)}
                  autoFocus
                  id="add-member-emails-input"
                />
                <p style={{ fontSize: "var(--font-size-xs)", color: "var(--text-muted)", marginTop: "var(--space-xs)" }}>
                  Members must already have a FriendSplit account.
                </p>
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-full mt-md"
                disabled={addingMember}
                id="submit-add-member"
              >
                {addingMember ? "Adding..." : "Add to Group"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
