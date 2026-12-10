import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../utils/api";
import toast from "react-hot-toast";
import {
  HiOutlinePlus,
  HiOutlineArrowLeft,
  HiOutlineX,
  HiOutlineTrash,
  HiOutlineTrendingUp,
  HiOutlineTrendingDown,
  HiOutlineCash,
  HiOutlineClock,
  HiOutlineShare,
  HiOutlineLink,
  HiOutlineCheck,
  HiOutlinePencil,
  HiOutlineCalendar,
  HiOutlineViewList,
} from "react-icons/hi";
import TransactionCalendar from "../components/TransactionCalendar";
import AiTransactionAgent from "../components/AiTransactionAgent";

interface Transaction {
  _id: string;
  amount: number;
  type: "given" | "received";
  date: string;
  note: string;
  settled: boolean;
}

interface FriendDetail {
  _id: string;
  name: string;
}

interface Summary {
  totalGiven: number;
  totalReceived: number;
  netBalance: number;
}

const getLocalDateStr = (d: Date = new Date()) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function FriendDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const todayStr = getLocalDateStr();

  const [friend, setFriend] = useState<FriendDetail | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<Summary>({ totalGiven: 0, totalReceived: 0, netBalance: 0 });
  const [loading, setLoading] = useState(true);
  const [historyView, setHistoryView] = useState<"timeline" | "calendar">("timeline");

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingTransactionId, setEditingTransactionId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"given" | "received">("given");
  const [date, setDate] = useState(() => getLocalDateStr());
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState(false);

  // Share Modal state
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareStartDate, setShareStartDate] = useState(() =>
    getLocalDateStr(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))
  );
  const [shareEndDate, setShareEndDate] = useState(() => getLocalDateStr());
  const [generatingLink, setGeneratingLink] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = async () => {
    try {
      const res = await api.get(`/transactions/${id}`);
      setFriend(res.data.friend);
      setTransactions(res.data.transactions);
      setSummary(res.data.summary);
    } catch (err) {
      toast.error("Failed to load data");
      navigate("/friends");
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = (initialDate?: string) => {
    setEditingTransactionId(null);
    setAmount("");
    setType("given");
    setDate(initialDate || getLocalDateStr());
    setNote("");
    setShowModal(true);
  };

  const openEditModal = (t: Transaction) => {
    setEditingTransactionId(t._id);
    setAmount(String(t.amount));
    setType(t.type);
    setDate(getLocalDateStr(new Date(t.date)));
    setNote(t.note || "");
    setShowModal(true);
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();

    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    if (date && date > todayStr) {
      toast.error("Future dates are not allowed");
      return;
    }

    setAdding(true);
    try {
      if (editingTransactionId) {
        await api.put(`/transactions/${editingTransactionId}`, {
          amount: numAmount,
          type,
          date,
          note,
        });
        toast.success("Transaction updated! ✅");
      } else {
        await api.post("/transactions", {
          friendId: id,
          amount: numAmount,
          type,
          date,
          note,
        });
        toast.success("Transaction added! ✅");
      }
      setAmount("");
      setNote("");
      setEditingTransactionId(null);
      setShowModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to save");
    } finally {
      setAdding(false);
    }
  };

  const handleSettle = async (transactionId: string) => {
    try {
      await api.patch(`/transactions/${transactionId}/settle`);
      toast.success("Updated!");
      fetchData();
    } catch (err) {
      toast.error("Failed to update");
    }
  };

  const handleDelete = async (transactionId: string) => {
    if (!confirm("Delete this transaction?")) return;
    try {
      await api.delete(`/transactions/${transactionId}`);
      toast.success("Deleted");
      fetchData();
    } catch (err) {
      toast.error("Failed to delete");
    }
  };

  const handleGenerateShareLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (shareStartDate > todayStr || shareEndDate > todayStr) {
      toast.error("Future dates are not allowed");
      return;
    }
    if (shareStartDate > shareEndDate) {
      toast.error("From date cannot be after To date");
      return;
    }

    setGeneratingLink(true);
    try {
      const res = await api.post("/share/generate", {
        friendId: id,
        startDate: shareStartDate,
        endDate: shareEndDate,
      });
      const url = `${window.location.origin}/shared/${res.data.token}`;
      setShareUrl(url);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to generate link");
    } finally {
      setGeneratingLink(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast.success("Link copied!");
    setTimeout(() => setCopied(false), 2000);
  };

  const shareViaWeb = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "FriendSplit Statement",
          text: `Here is our FriendSplit statement for ${friend?.name}`,
          url: shareUrl,
        });
      } catch (err) {
        console.log("Error sharing", err);
      }
    } else {
      copyToClipboard();
    }
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const getDaysAgo = (dateStr: string) => {
    const days = Math.floor(
      (Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24)
    );
    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    return `${days} days ago`;
  };

  if (loading) {
    return (
      <div className="main-content">
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <div className="main-content">
      {/* Header */}
      <div className="flex-between" style={{ marginBottom: "var(--space-xl)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => navigate("/friends")}
          >
            <HiOutlineArrowLeft />
          </button>
          <div>
            <h1 style={{
              fontSize: "var(--font-size-2xl)",
              fontWeight: 800,
              background: "var(--accent-gradient)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}>
              {friend?.name}
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "var(--font-size-sm)" }}>
              {transactions.length} transaction{transactions.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
        <div style={{ display: "flex", gap: "var(--space-sm)", flexWrap: "wrap", justifyContent: "flex-end" }}>
          <AiTransactionAgent
            contextFriendId={id}
            contextFriendName={friend?.name}
            onSuccess={fetchData}
          />
          <button className="btn btn-secondary" onClick={() => { setShowShareModal(true); setShareUrl(""); }} title="Share Statement">
            <HiOutlineShare /> Share
          </button>
          <button className="btn btn-primary" onClick={() => openAddModal()} id="add-transaction-btn">
            <HiOutlinePlus /> Add
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="summary-grid">
        <div className="summary-card positive">
          <div className="icon-wrapper">
            <HiOutlineTrendingUp />
          </div>
          <div className="label">You Gave</div>
          <div className="value text-positive">₹{summary.totalGiven.toLocaleString()}</div>
        </div>

        <div className="summary-card negative">
          <div className="icon-wrapper">
            <HiOutlineTrendingDown />
          </div>
          <div className="label">You Received</div>
          <div className="value text-negative">₹{summary.totalReceived.toLocaleString()}</div>
        </div>

        <div className="summary-card accent">
          <div className="icon-wrapper">
            <HiOutlineCash />
          </div>
          <div className="label">Net Balance</div>
          <div className={`value ${summary.netBalance >= 0 ? "text-positive" : "text-negative"}`}>
            {summary.netBalance >= 0
              ? `+₹${summary.netBalance.toLocaleString()}`
              : `-₹${Math.abs(summary.netBalance).toLocaleString()}`}
          </div>
        </div>
      </div>

      {/* Net Balance Status */}
      {summary.netBalance !== 0 && (
        <div
          className="card"
          style={{
            marginBottom: "var(--space-xl)",
            borderColor:
              summary.netBalance > 0
                ? "rgba(0, 214, 143, 0.2)"
                : "rgba(255, 92, 124, 0.2)",
            background:
              summary.netBalance > 0
                ? "rgba(0, 214, 143, 0.05)"
                : "rgba(255, 92, 124, 0.05)",
            textAlign: "center",
            padding: "var(--space-lg)",
          }}
        >
          <p style={{ fontSize: "var(--font-size-lg)", fontWeight: 600 }}>
            {summary.netBalance > 0 ? (
              <span className="text-positive">
                {friend?.name} owes you ₹{summary.netBalance.toLocaleString()}
              </span>
            ) : (
              <span className="text-negative">
                You owe {friend?.name} ₹{Math.abs(summary.netBalance).toLocaleString()}
              </span>
            )}
          </p>
        </div>
      )}

      {/* Transaction History */}
      <div className="flex-between" style={{ marginBottom: "var(--space-md)" }}>
        <h2 style={{ fontSize: "var(--font-size-lg)", fontWeight: 700 }}>
          Transaction History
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
            className={`btn btn-sm ${historyView === "timeline" ? "btn-primary" : ""}`}
            onClick={() => setHistoryView("timeline")}
            id="view-timeline-btn"
          >
            <HiOutlineViewList size={15} /> Timeline
          </button>
          <button
            type="button"
            className={`btn btn-sm ${historyView === "calendar" ? "btn-primary" : ""}`}
            onClick={() => setHistoryView("calendar")}
            id="view-calendar-btn"
          >
            <HiOutlineCalendar size={15} /> Calendar
          </button>
        </div>
      </div>

      {historyView === "calendar" ? (
        <TransactionCalendar
          transactions={transactions}
          todayStr={todayStr}
          onAddForDate={(d) => openAddModal(d)}
          onEdit={openEditModal}
          onDelete={handleDelete}
          onToggleSettle={handleSettle}
        />
      ) : transactions.length === 0 ? (
        <div className="empty-state">
          <div className="icon">💸</div>
          <h3>No transactions yet</h3>
          <p>Start by adding your first transaction</p>
          <button className="btn btn-primary" onClick={() => openAddModal()}>
            <HiOutlinePlus /> Add Transaction
          </button>
        </div>
      ) : (
        <div className="timeline">
          {transactions.map((t, index) => (
            <div
              key={t._id}
              className={`timeline-item ${t.type} animate-in`}
              style={{ animationDelay: `${index * 0.05}s` }}
            >
              <div className="t-type" style={{ color: t.type === "given" ? "var(--color-negative)" : "var(--color-positive)" }}>
                {t.type === "given" ? "💸 You gave" : "💰 You received"}
              </div>
              <div className="t-header">
                <div className="t-amount" style={{ color: t.type === "given" ? "var(--color-negative)" : "var(--color-positive)" }}>
                  {t.type === "given" ? "-" : "+"}₹{t.amount.toLocaleString()}
                </div>
                <div className="flex-gap">
                  {!t.settled && (
                    <span className="badge badge-warning" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <HiOutlineClock size={12} /> {getDaysAgo(t.date)}
                    </span>
                  )}
                  {t.settled && <span className="badge badge-positive">✓ Settled</span>}
                </div>
              </div>
              <div className="t-date">{formatDate(t.date)}</div>
              {t.note && <div className="t-note" style={{ marginTop: "4px" }}>📝 {t.note}</div>}

              <div className="flex-gap" style={{ marginTop: "var(--space-sm)" }}>
                <button
                  className={`btn btn-sm ${t.settled ? "btn-secondary" : "btn-primary"}`}
                  onClick={() => handleSettle(t._id)}
                  style={{ fontSize: "11px" }}
                >
                  {t.settled ? "Mark Unsettled" : "Mark Settled"}
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => openEditModal(t)}
                  style={{ fontSize: "11px" }}
                  title="Edit Transaction"
                  aria-label="Edit Transaction"
                >
                  <HiOutlinePencil size={14} />
                </button>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => handleDelete(t._id)}
                  style={{ fontSize: "11px" }}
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

      {/* Add / Edit Transaction Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingTransactionId ? "Edit Transaction" : "Add Transaction"}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>
                <HiOutlineX size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveTransaction}>
              <div className="form-group">
                <label className="form-label">Amount (₹)</label>
                <input
                  type="number"
                  className="form-input"
                  placeholder="Enter amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  min="0.01"
                  step="0.01"
                  autoFocus
                  id="transaction-amount"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Type</label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-sm)" }}>
                  <button
                    type="button"
                    className={`btn ${type === "given" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setType("given")}
                    id="type-given"
                  >
                    💸 I Gave Money
                  </button>
                  <button
                    type="button"
                    className={`btn ${type === "received" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setType("received")}
                    id="type-received"
                  >
                    💰 I Received
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Date</label>
                <input
                  type="date"
                  className="form-input"
                  value={date}
                  max={todayStr}
                  onChange={(e) => setDate(e.target.value)}
                  id="transaction-date"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Note (optional)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Lunch at cafe, Movie tickets..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  id="transaction-note"
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full mt-md"
                disabled={adding}
                id="submit-transaction"
              >
                {adding
                  ? editingTransactionId
                    ? "Updating..."
                    : "Adding..."
                  : editingTransactionId
                  ? "Save Changes"
                  : "Add Transaction"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {showShareModal && (
        <div className="modal-overlay" onClick={() => setShowShareModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Share Statement</h2>
              <button className="modal-close" onClick={() => setShowShareModal(false)}>
                <HiOutlineX size={20} />
              </button>
            </div>
            
            {!shareUrl ? (
              <form onSubmit={handleGenerateShareLink}>
                <p style={{ marginBottom: "var(--space-md)", color: "var(--text-secondary)", fontSize: "var(--font-size-sm)" }}>
                  Generate a secure, read-only link to share transaction history with {friend?.name}.
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-md)", marginBottom: "var(--space-md)" }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">From Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={shareStartDate}
                      max={shareEndDate && shareEndDate < todayStr ? shareEndDate : todayStr}
                      onChange={(e) => setShareStartDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">To Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={shareEndDate}
                      min={shareStartDate}
                      max={todayStr}
                      onChange={(e) => setShareEndDate(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="btn btn-primary btn-full"
                  disabled={generatingLink}
                >
                  <HiOutlineLink /> {generatingLink ? "Generating..." : "Generate Link"}
                </button>
              </form>
            ) : (
              <div style={{ textAlign: "center" }}>
                <div style={{ 
                  background: "var(--bg-input)", 
                  padding: "var(--space-md)", 
                  borderRadius: "var(--radius-md)",
                  marginBottom: "var(--space-md)",
                  wordBreak: "break-all",
                  fontSize: "var(--font-size-sm)",
                  color: "var(--accent-primary)",
                  border: "1px dashed var(--border-accent)"
                }}>
                  {shareUrl}
                </div>
                <div style={{ display: "flex", gap: "var(--space-md)", flexDirection: "column" }}>
                  <button className="btn btn-primary btn-full" onClick={shareViaWeb}>
                    <HiOutlineShare /> Share Link
                  </button>
                  <button className="btn btn-secondary btn-full" onClick={copyToClipboard}>
                    {copied ? <HiOutlineCheck className="text-positive" /> : <HiOutlineLink />} 
                    {copied ? "Copied!" : "Copy Link"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
