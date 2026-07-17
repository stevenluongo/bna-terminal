"use client";

import { useCallback, useEffect, useState } from "react";
import { formatMoney } from "@/lib/money";
import type { TransactionItem } from "@/lib/types";

export default function TransactionsPage() {
  const [items, setItems] = useState<TransactionItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [receiptFor, setReceiptFor] = useState<string | null>(null);
  const [receiptEmail, setReceiptEmail] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/transactions");
      if (!res.ok) throw new Error();
      setItems(await res.json());
    } catch {
      setError("Couldn't load transactions.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function refund(id: string) {
    if (!confirm("Refund this payment in full?")) return;
    setBusyId(id);
    setNotice(null);
    const res = await fetch("/api/refund", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentIntentId: id }),
    });
    const data = await res.json();
    setBusyId(null);
    if (!res.ok) {
      setNotice(data.error ?? "Refund failed");
      return;
    }
    setNotice("Refund issued.");
    void load();
  }

  async function sendReceipt(id: string) {
    setBusyId(id);
    setNotice(null);
    const res = await fetch("/api/receipt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentIntentId: id, email: receiptEmail }),
    });
    const data = await res.json();
    setBusyId(null);
    if (!res.ok) {
      setNotice(data.error ?? "Couldn't send receipt");
      return;
    }
    setNotice(`Receipt sent to ${receiptEmail}.`);
    setReceiptFor(null);
    setReceiptEmail("");
    void load();
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-4">
      <h1 className="text-xl font-semibold">Transactions</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Recent sales made through this terminal.
      </p>

      {notice && (
        <div className="mt-3 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm">
          {notice}
        </div>
      )}
      {error && <p className="mt-4 text-red-400">{error}</p>}
      {items === null && !error && (
        <p className="mt-4 text-zinc-500">Loading…</p>
      )}
      {items?.length === 0 && (
        <p className="mt-4 text-zinc-400">No sales yet.</p>
      )}

      <div className="mt-4 space-y-2">
        {items?.map((t) => (
          <div
            key={t.id}
            className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">
                  {formatMoney(t.amount)}
                  {t.tipAmount ? (
                    <span className="ml-2 text-xs font-normal text-emerald-400">
                      incl. {formatMoney(t.tipAmount)} tip
                    </span>
                  ) : null}
                </p>
                <p className="text-xs text-zinc-400">
                  {new Date(t.created * 1000).toLocaleString()}
                  {t.brand && t.last4 && ` · ${t.brand} •••• ${t.last4}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={t.refunded ? "refunded" : t.status} />
                {t.status === "succeeded" && !t.refunded && (
                  <>
                    <button
                      onClick={() =>
                        setReceiptFor(receiptFor === t.id ? null : t.id)
                      }
                      className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs hover:bg-zinc-800"
                    >
                      Receipt
                    </button>
                    <button
                      onClick={() => refund(t.id)}
                      disabled={busyId === t.id}
                      className="rounded-lg border border-red-500/40 px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                    >
                      {busyId === t.id ? "…" : "Refund"}
                    </button>
                  </>
                )}
              </div>
            </div>
            {receiptFor === t.id && (
              <div className="mt-3 flex gap-2">
                <input
                  type="email"
                  autoFocus
                  value={receiptEmail}
                  onChange={(e) => setReceiptEmail(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendReceipt(t.id)}
                  placeholder={t.receiptEmail ?? "customer@email.com"}
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  onClick={() => sendReceipt(t.id)}
                  disabled={!receiptEmail.includes("@") || busyId === t.id}
                  className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:bg-zinc-700 disabled:text-zinc-400"
                >
                  Send
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    succeeded: "bg-emerald-500/15 text-emerald-300",
    refunded: "bg-zinc-500/20 text-zinc-300",
    canceled: "bg-zinc-500/20 text-zinc-400",
    requires_payment_method: "bg-amber-500/15 text-amber-300",
  };
  const labels: Record<string, string> = {
    succeeded: "Paid",
    refunded: "Refunded",
    canceled: "Canceled",
    requires_payment_method: "Incomplete",
  };
  return (
    <span
      className={`rounded-full px-2 py-1 text-xs ${
        styles[status] ?? "bg-zinc-500/20 text-zinc-400"
      }`}
    >
      {labels[status] ?? status}
    </span>
  );
}
