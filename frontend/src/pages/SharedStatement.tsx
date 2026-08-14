import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import api from "../utils/api";
import {
  HiOutlineTrendingUp,
  HiOutlineTrendingDown,
  HiOutlineClock,
  HiOutlineHome,
} from "react-icons/hi";

interface Transaction {
  _id: string;
  amount: number;
  type: "given" | "received";
  date: string;
  note: string;
  settled: boolean;
}

interface SharedData {
  ownerName: string;
  friend: {
    _id: string;
    name: string;
  };
  dateRange: {
    startDate: string;
    endDate: string;
  };
  transactions: Transaction[];
  summary: {
    totalGiven: number;
    totalReceived: number;
    netBalance: number;
  };
}

export default function SharedStatement() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<SharedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchData();
  }, [token]);

  const fetchData = async () => {
    try {
      // Create a specific axios instance without the auth interceptor, or just rely on the backend not enforcing it
      // Our /api/share/:token route is public.
      const res = await api.get(`/share/${token}`);
      setData(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || "Invalid or expired link");
    } finally {
      setLoading(false);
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
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", background: "var(--bg-primary)" }}>
        <div className="spinner"></div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="empty-state" style={{ minHeight: "100vh", display: "flex", flexDirection: "column", justifyContent: "center", background: "var(--bg-primary)" }}>
        <div className="icon">⚠️</div>
        <h3>Oops!</h3>
        <p>{error}</p>
        <Link to="/" className="btn btn-primary" style={{ alignSelf: "center", marginTop: "var(--space-md)" }}>
          <HiOutlineHome /> Go to FriendSplit
        </Link>
      </div>
    );
  }

  const { ownerName, friend, dateRange, transactions, summary } = data;

  return (
    <div style={{ background: "var(--bg-primary)", minHeight: "100vh", padding: "var(--space-lg)", color: "var(--text-primary)" }}>
      <div style={{ maxWidth: "600px", margin: "0 auto" }}>
        
        {/* Branding */}
        <div style={{ textAlign: "center", marginBottom: "var(--space-xl)" }}>
          <h1 style={{ fontSize: "var(--font-size-2xl)", fontWeight: 800 }}>
            Friend<span style={{ background: "var(--accent-gradient)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Split</span>
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "var(--font-size-sm)" }}>Statement of Account</p>
        </div>

        {/* Header */}
        <div className="card" style={{ marginBottom: "var(--space-xl)", textAlign: "center" }}>
          <h2 style={{ fontSize: "var(--font-size-xl)", fontWeight: 700, marginBottom: "var(--space-sm)" }}>
            {ownerName} & {friend.name}
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "var(--font-size-sm)" }}>
            Period: {formatDate(dateRange.startDate)} to {formatDate(dateRange.endDate)}
          </p>
        </div>

        {/* Summary Cards */}
        <div className="summary-grid" style={{ gridTemplateColumns: "1fr 1fr", marginBottom: "var(--space-xl)" }}>
          <div className="summary-card positive">
            <div className="icon-wrapper">
              <HiOutlineTrendingUp />
            </div>
            <div className="label">{ownerName} Gave</div>
            <div className="value text-positive">₹{summary.totalGiven.toLocaleString()}</div>
          </div>

          <div className="summary-card negative">
            <div className="icon-wrapper">
              <HiOutlineTrendingDown />
            </div>
            <div className="label">{ownerName} Received</div>
            <div className="value text-negative">₹{summary.totalReceived.toLocaleString()}</div>
          </div>
        </div>
        
        {/* Net Balance */}
        <div className="card card-accent" style={{ marginBottom: "var(--space-xl)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "var(--space-lg)" }}>
          <div>
            <div style={{ color: "var(--text-secondary)", fontSize: "var(--font-size-sm)", marginBottom: "4px" }}>Net Balance</div>
            <div style={{ fontSize: "var(--font-size-lg)", fontWeight: 600 }}>
              {summary.netBalance > 0 ? (
                <span className="text-positive">{friend.name} owes {ownerName}</span>
              ) : summary.netBalance < 0 ? (
                <span className="text-negative">{ownerName} owes {friend.name}</span>
              ) : (
                <span className="text-secondary">Settled Up</span>
              )}
            </div>
          </div>
          <div style={{ fontSize: "var(--font-size-2xl)", fontWeight: 800 }} className={summary.netBalance >= 0 ? "text-positive" : "text-negative"}>
            ₹{Math.abs(summary.netBalance).toLocaleString()}
          </div>
        </div>

        {/* Transactions */}
        <h3 style={{ fontSize: "var(--font-size-lg)", fontWeight: 700, marginBottom: "var(--space-md)" }}>
          Transactions ({transactions.length})
        </h3>

        {transactions.length === 0 ? (
          <div className="empty-state">
            <p>No transactions in this period.</p>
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
                  {t.type === "given" ? `💸 ${ownerName} gave` : `💰 ${ownerName} received`}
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
              </div>
            ))}
          </div>
        )}
        
        <div style={{ textAlign: "center", marginTop: "var(--space-2xl)", padding: "var(--space-xl) 0" }}>
          <p style={{ color: "var(--text-secondary)", fontSize: "var(--font-size-sm)", marginBottom: "var(--space-sm)" }}>
            Split expenses easily with FriendSplit.
          </p>
          <Link to="/" className="btn btn-secondary btn-sm">
            Create your own account
          </Link>
        </div>
      </div>
    </div>
  );
}
