"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatMoney, parseDollars } from "@/lib/money";
import type { PaymentStatus, ProductItem, ReaderInfo } from "@/lib/types";

type CartLine = {
  key: string;
  priceId?: string;
  name: string;
  unitAmount: number;
  quantity: number;
};

type ChargePhase =
  | { phase: "idle" }
  | { phase: "starting" }
  | { phase: "waiting"; paymentIntentId: string }
  | { phase: "declined"; paymentIntentId: string; message: string }
  | { phase: "succeeded"; amount: number; tip: number | null }
  | { phase: "error"; message: string; paymentIntentId?: string };

const READER_STORAGE_KEY = "bna:readerId";
const POLL_MS = 1500;
const MAX_POLLS = 160; // ~4 minutes

export default function PosPage() {
  const [products, setProducts] = useState<ProductItem[] | null>(null);
  const [readers, setReaders] = useState<ReaderInfo[]>([]);
  const [testMode, setTestMode] = useState(false);
  const [readerId, setReaderId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [email, setEmail] = useState("");
  const [skipTipping, setSkipTipping] = useState(false);
  const [charge, setCharge] = useState<ChargePhase>({ phase: "idle" });
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customAmount, setCustomAmount] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const pollCount = useRef(0);

  useEffect(() => {
    (async () => {
      try {
        const [productsRes, readersRes] = await Promise.all([
          fetch("/api/products"),
          fetch("/api/readers"),
        ]);
        if (!productsRes.ok || !readersRes.ok) throw new Error();
        const productData: ProductItem[] = await productsRes.json();
        const readerData: { testMode: boolean; readers: ReaderInfo[] } =
          await readersRes.json();
        setProducts(productData);
        setReaders(readerData.readers);
        setTestMode(readerData.testMode);
        const saved = localStorage.getItem(READER_STORAGE_KEY);
        const online = readerData.readers.filter((r) => r.status === "online");
        const pick =
          readerData.readers.find((r) => r.id === saved) ?? online[0] ?? null;
        setReaderId(pick?.id ?? null);
      } catch {
        setLoadError(
          "Couldn't load products or readers. Check the Stripe key and connection."
        );
      }
    })();
  }, []);

  const total = cart.reduce((sum, l) => sum + l.unitAmount * l.quantity, 0);
  const reader = readers.find((r) => r.id === readerId) ?? null;

  function addProduct(p: ProductItem) {
    setCart((lines) => {
      const existing = lines.find((l) => l.priceId === p.priceId);
      if (existing) {
        return lines.map((l) =>
          l.key === existing.key ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [
        ...lines,
        {
          key: p.priceId,
          priceId: p.priceId,
          name: p.name,
          unitAmount: p.unitAmount,
          quantity: 1,
        },
      ];
    });
  }

  function addCustom() {
    const cents = parseDollars(customAmount);
    if (cents == null || cents <= 0) return;
    setCart((lines) => [
      ...lines,
      {
        key: `custom-${Date.now()}`,
        name: customName.trim() || "Custom amount",
        unitAmount: cents,
        quantity: 1,
      },
    ]);
    setCustomOpen(false);
    setCustomName("");
    setCustomAmount("");
  }

  function changeQuantity(key: string, delta: number) {
    setCart((lines) =>
      lines
        .map((l) =>
          l.key === key ? { ...l, quantity: l.quantity + delta } : l
        )
        .filter((l) => l.quantity > 0)
    );
  }

  const startCharge = useCallback(async () => {
    if (!readerId || cart.length === 0) return;
    setCharge({ phase: "starting" });
    const res = await fetch("/api/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        readerId,
        skipTipping,
        email: email.trim() || undefined,
        lines: cart.map((l) => ({
          priceId: l.priceId,
          name: l.priceId ? undefined : l.name,
          amount: l.priceId ? undefined : l.unitAmount,
          quantity: l.quantity,
        })),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCharge({ phase: "error", message: data.error ?? "Charge failed" });
      return;
    }
    pollCount.current = 0;
    setCharge({ phase: "waiting", paymentIntentId: data.paymentIntentId });
  }, [readerId, cart, email, skipTipping]);

  const retryCharge = useCallback(
    async (paymentIntentId: string) => {
      if (!readerId) return;
      setCharge({ phase: "starting" });
      const res = await fetch("/api/pay/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readerId, paymentIntentId, skipTipping }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCharge({
          phase: "error",
          message: data.error ?? "Retry failed",
          paymentIntentId,
        });
        return;
      }
      pollCount.current = 0;
      setCharge({ phase: "waiting", paymentIntentId });
    },
    [readerId, skipTipping]
  );

  const cancelCharge = useCallback(
    async (paymentIntentId?: string) => {
      await fetch("/api/pay/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readerId, paymentIntentId }),
      });
      setCharge({ phase: "idle" });
    },
    [readerId]
  );

  // Poll payment status while waiting for the customer to tap/insert.
  useEffect(() => {
    if (charge.phase !== "waiting") return;
    const paymentIntentId = charge.paymentIntentId;
    const interval = setInterval(async () => {
      pollCount.current += 1;
      if (pollCount.current > MAX_POLLS) {
        clearInterval(interval);
        setCharge({
          phase: "error",
          message: "Timed out waiting for the payment. You can cancel and retry.",
          paymentIntentId,
        });
        return;
      }
      try {
        const res = await fetch(`/api/pay/status?pi=${paymentIntentId}`);
        if (!res.ok) return;
        const status: PaymentStatus = await res.json();
        if (status.status === "succeeded") {
          clearInterval(interval);
          setCharge({
            phase: "succeeded",
            amount: status.amount,
            tip: status.tipAmount,
          });
        } else if (status.status === "canceled") {
          clearInterval(interval);
          setCharge({ phase: "idle" });
        } else if (status.declined) {
          clearInterval(interval);
          setCharge({
            phase: "declined",
            paymentIntentId,
            message: status.declineMessage ?? "The card was declined.",
          });
        }
      } catch {
        // transient network error — keep polling
      }
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [charge]);

  function newSale() {
    setCart([]);
    setEmail("");
    setCharge({ phase: "idle" });
  }

  async function simulate(scenario: "success" | "decline") {
    await fetch("/api/dev/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ readerId, scenario }),
    });
  }

  const chargeBusy = charge.phase !== "idle";

  return (
    <main className="flex flex-1 flex-col gap-4 p-4 lg:flex-row">
      {/* Product grid */}
      <section className="flex-1">
        {testMode && (
          <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300">
            Test mode — no real cards are charged.
          </div>
        )}
        {loadError && (
          <div className="mb-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {loadError}
          </div>
        )}
        {products === null && !loadError && (
          <p className="text-zinc-500">Loading products…</p>
        )}
        {products?.length === 0 && (
          <p className="text-zinc-400">
            No products with a default price found. Add products in the Stripe
            Dashboard and they&apos;ll show up here.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {products?.map((p) => (
            <button
              key={p.id}
              onClick={() => addProduct(p)}
              disabled={chargeBusy}
              className="flex min-h-24 flex-col items-start justify-between rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-left hover:border-emerald-500/50 hover:bg-zinc-800 active:bg-zinc-700 disabled:opacity-40"
            >
              <span className="font-medium leading-tight">{p.name}</span>
              <span className="mt-2 text-sm text-emerald-400">
                {formatMoney(p.unitAmount, p.currency)}
              </span>
            </button>
          ))}
          <button
            onClick={() => setCustomOpen(true)}
            disabled={chargeBusy}
            className="flex min-h-24 flex-col items-start justify-between rounded-xl border border-dashed border-zinc-700 p-3 text-left text-zinc-400 hover:border-emerald-500/50 hover:text-white disabled:opacity-40"
          >
            <span className="font-medium">Custom amount</span>
            <span className="mt-2 text-xl leading-none">＋</span>
          </button>
        </div>
      </section>

      {/* Cart / charge panel */}
      <aside className="flex w-full flex-col rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 lg:w-96">
        <div className="mb-3 flex items-center justify-between text-sm">
          <span className="text-zinc-400">Reader</span>
          {reader ? (
            <span className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  reader.status === "online" ? "bg-emerald-400" : "bg-red-400"
                }`}
              />
              {reader.label}
            </span>
          ) : (
            <span className="text-red-400">No reader — see Settings</span>
          )}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto">
          {cart.length === 0 && (
            <p className="py-8 text-center text-sm text-zinc-500">
              Tap products to add them
            </p>
          )}
          {cart.map((line) => (
            <div
              key={line.key}
              className="flex items-center justify-between gap-2 rounded-lg bg-zinc-800/60 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{line.name}</p>
                <p className="text-xs text-zinc-400">
                  {formatMoney(line.unitAmount)} × {line.quantity}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => changeQuantity(line.key, -1)}
                  disabled={chargeBusy}
                  className="h-8 w-8 rounded-md bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40"
                >
                  −
                </button>
                <button
                  onClick={() => changeQuantity(line.key, 1)}
                  disabled={chargeBusy}
                  className="h-8 w-8 rounded-md bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-3 border-t border-zinc-800 pt-4">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email receipt to (optional)"
            disabled={chargeBusy}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm placeholder-zinc-500 focus:border-emerald-500 focus:outline-none disabled:opacity-40"
          />
          <label className="flex items-center gap-2 text-sm text-zinc-400">
            <input
              type="checkbox"
              checked={skipTipping}
              onChange={(e) => setSkipTipping(e.target.checked)}
              disabled={chargeBusy}
              className="h-4 w-4 accent-emerald-500"
            />
            Skip tip prompt
          </label>

          <div className="flex items-center justify-between text-lg font-semibold">
            <span>Total</span>
            <span>{formatMoney(total)}</span>
          </div>

          {charge.phase === "idle" && (
            <button
              onClick={startCharge}
              disabled={cart.length === 0 || !reader || reader.status !== "online"}
              className="w-full rounded-xl bg-emerald-500 py-4 text-lg font-semibold text-zinc-950 hover:bg-emerald-400 active:bg-emerald-600 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-400"
            >
              Charge {formatMoney(total)}
            </button>
          )}

          {charge.phase === "starting" && (
            <div className="rounded-xl bg-zinc-800 py-4 text-center text-sm text-zinc-300">
              Sending to reader…
            </div>
          )}

          {charge.phase === "waiting" && (
            <div className="space-y-2">
              <div className="animate-pulse rounded-xl bg-sky-500/15 py-4 text-center text-sm text-sky-300">
                Waiting for customer to tap or insert card…
              </div>
              {testMode && (
                <div className="flex gap-2">
                  <button
                    onClick={() => simulate("success")}
                    className="flex-1 rounded-lg bg-zinc-800 py-2 text-xs text-zinc-300 hover:bg-zinc-700"
                  >
                    Simulate tap ✓
                  </button>
                  <button
                    onClick={() => simulate("decline")}
                    className="flex-1 rounded-lg bg-zinc-800 py-2 text-xs text-zinc-300 hover:bg-zinc-700"
                  >
                    Simulate decline ✗
                  </button>
                </div>
              )}
              <button
                onClick={() => cancelCharge(charge.paymentIntentId)}
                className="w-full rounded-lg border border-zinc-700 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
              >
                Cancel payment
              </button>
            </div>
          )}

          {charge.phase === "declined" && (
            <div className="space-y-2">
              <div className="rounded-xl bg-red-500/15 px-3 py-3 text-center text-sm text-red-300">
                {charge.message}
              </div>
              <button
                onClick={() => retryCharge(charge.paymentIntentId)}
                className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                Try another card
              </button>
              <button
                onClick={() => cancelCharge(charge.paymentIntentId)}
                className="w-full rounded-lg border border-zinc-700 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
              >
                Cancel sale
              </button>
            </div>
          )}

          {charge.phase === "succeeded" && (
            <div className="space-y-2">
              <div className="rounded-xl bg-emerald-500/15 px-3 py-4 text-center">
                <p className="text-lg font-semibold text-emerald-300">
                  Paid {formatMoney(charge.amount)}
                </p>
                {charge.tip != null && charge.tip > 0 && (
                  <p className="text-sm text-emerald-400/80">
                    includes {formatMoney(charge.tip)} tip
                  </p>
                )}
              </div>
              <button
                onClick={newSale}
                className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                New sale
              </button>
            </div>
          )}

          {charge.phase === "error" && (
            <div className="space-y-2">
              <div className="rounded-xl bg-red-500/15 px-3 py-3 text-center text-sm text-red-300">
                {charge.message}
              </div>
              <button
                onClick={() => cancelCharge(charge.paymentIntentId)}
                className="w-full rounded-lg border border-zinc-700 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
              >
                Reset
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Custom amount modal */}
      {customOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <h2 className="text-lg font-semibold">Custom amount</h2>
            <div className="mt-4 space-y-3">
              <input
                autoFocus
                inputMode="decimal"
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCustom()}
                placeholder="$0.00"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-3 text-xl placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
              <input
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCustom()}
                placeholder="Description (optional)"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setCustomOpen(false)}
                className="flex-1 rounded-lg border border-zinc-700 py-2.5 text-sm hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                onClick={addCustom}
                disabled={parseDollars(customAmount) == null}
                className="flex-1 rounded-lg bg-emerald-500 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:bg-zinc-700 disabled:text-zinc-400"
              >
                Add to cart
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
