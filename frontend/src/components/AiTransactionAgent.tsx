import { useState } from "react";
import api from "../utils/api";
import toast from "react-hot-toast";
import { HiOutlineSparkles, HiOutlineX } from "react-icons/hi";

interface AiTransactionAgentProps {
  contextFriendId?: string;
  contextFriendName?: string;
  onSuccess: () => void;
}

interface PendingFriendCreation {
  friendName: string;
  amount: number;
  type: "given" | "received";
  date: string;
  note: string;
}

export default function AiTransactionAgent({
  contextFriendId,
  contextFriendName,
  onSuccess,
}: AiTransactionAgentProps) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingFriend, setPendingFriend] = useState<PendingFriendCreation | null>(null);

  const examples = contextFriendName
    ? [
        `I gave ${contextFriendName.split(" ")[0]} ₹20 on 20/09/2026`,
        `Received ₹150 from ${contextFriendName.split(" ")[0]} yesterday for lunch`,
        `Gave ₹80 today for cab`,
      ]
    : [
        "I gave Tejas ₹20 on 20/09/2026",
        "Received ₹250 from Rahul yesterday for dinner",
        "Lent ₹100 to Priya today for coffee",
      ];

  const submitPrompt = async (createFriendIfMissing = false) => {
    if (!prompt.trim()) {
      toast.error("Describe a transaction first");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post("/ai/transaction", {
        prompt: prompt.trim(),
        contextFriendId,
        createFriendIfMissing,
      });

      if (res.data?.needsFriendCreation) {
        setPendingFriend(res.data.parsed);
        return;
      }

      const { transaction, friend, createdFriend } = res.data;
      const actionLabel = transaction.type === "given" ? "Gave" : "Received";
      const preposition = transaction.type === "given" ? "to" : "from";
      toast.success(
        `${createdFriend ? `Added ${friend.name} & recorded` : "Recorded"}: ${actionLabel} ₹${transaction.amount} ${preposition} ${friend.name} ✅`
      );

      setPrompt("");
      setPendingFriend(null);
      setOpen(false);
      onSuccess();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || "AI could not process that transaction");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPendingFriend(null);
    submitPrompt(false);
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => {
          setPendingFriend(null);
          setOpen(true);
        }}
        style={{
          borderColor: "var(--border-accent)",
          background: "var(--accent-gradient-subtle)",
        }}
        id="ai-agent-btn"
        title="Create transaction using AI"
      >
        <HiOutlineSparkles style={{ color: "var(--accent-primary)" }} /> AI Add
      </button>

      {open && (
        <div className="modal-overlay" onClick={() => setOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <HiOutlineSparkles style={{ color: "var(--accent-primary)" }} />
                AI Transaction Agent
              </h2>
              <button className="modal-close" onClick={() => setOpen(false)}>
                <HiOutlineX size={20} />
              </button>
            </div>

            <p style={{ fontSize: "var(--font-size-sm)", color: "var(--text-secondary)", marginBottom: "var(--space-md)" }}>
              Tell me what happened in plain language and I&apos;ll automatically create the transaction entry.
            </p>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Your instruction</label>
                <textarea
                  className="form-input"
                  rows={3}
                  placeholder='e.g. "I gave Tejas ₹20 on 20/09/2026 for snacks"'
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    if (pendingFriend) setPendingFriend(null);
                  }}
                  autoFocus
                  id="ai-prompt-input"
                  style={{ resize: "vertical" }}
                />
              </div>

              <div style={{ marginBottom: "var(--space-md)" }}>
                <div style={{ fontSize: "var(--font-size-xs)", color: "var(--text-muted)", marginBottom: "6px" }}>
                  Try an example:
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {examples.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: "11px", padding: "5px 10px" }}
                      onClick={() => {
                        setPrompt(ex);
                        setPendingFriend(null);
                      }}
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>

              {pendingFriend && (
                <div
                  style={{
                    background: "var(--color-warning-bg)",
                    border: "1px solid rgba(255, 184, 77, 0.28)",
                    borderRadius: "var(--radius-md)",
                    padding: "var(--space-md)",
                    marginBottom: "var(--space-md)",
                  }}
                >
                  <p style={{ fontSize: "var(--font-size-sm)", marginBottom: "var(--space-sm)" }}>
                    No friend named <strong>{pendingFriend.friendName}</strong> exists yet. Create{" "}
                    <strong>{pendingFriend.friendName}</strong> and record{" "}
                    <strong>
                      {pendingFriend.type === "given" ? "Gave" : "Received"} ₹{pendingFriend.amount}
                    </strong>{" "}
                    on <strong>{pendingFriend.date}</strong>
                    {pendingFriend.note ? ` (${pendingFriend.note})` : ""}?
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={submitting}
                    onClick={() => submitPrompt(true)}
                  >
                    {submitting ? "Saving..." : `Create "${pendingFriend.friendName}" & Save`}
                  </button>
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={submitting}
                id="ai-submit-btn"
              >
                <HiOutlineSparkles /> {submitting ? "Processing..." : "Create Transaction"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
