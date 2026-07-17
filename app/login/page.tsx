"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(value: string) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: value }),
    });
    if (res.ok) {
      router.replace("/");
      router.refresh();
      return;
    }
    setError("Incorrect PIN");
    setPin("");
    setBusy(false);
  }

  function press(digit: string) {
    if (busy) return;
    if (digit === "⌫") {
      setPin((p) => p.slice(0, -1));
      return;
    }
    const next = pin + digit;
    setPin(next);
    if (next.length >= 6) void submit(next);
  }

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-xs text-center">
        <h1 className="text-2xl font-semibold tracking-tight">BNA Terminal</h1>
        <p className="mt-1 text-sm text-zinc-400">Enter the staff PIN</p>

        <div className="mt-6 flex h-10 items-center justify-center gap-3">
          {pin.length === 0 ? (
            <span className="text-zinc-600 text-sm">
              {error ?? " "}
            </span>
          ) : (
            Array.from({ length: pin.length }).map((_, i) => (
              <span key={i} className="h-3 w-3 rounded-full bg-emerald-400" />
            ))
          )}
        </div>
        {error && pin.length > 0 && (
          <p className="text-sm text-red-400">{error}</p>
        )}

        <div className="mt-4 grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "Go"].map(
            (key) => (
              <button
                key={key}
                onClick={() =>
                  key === "Go" ? pin && void submit(pin) : press(key)
                }
                disabled={busy}
                className="h-16 rounded-xl bg-zinc-900 text-xl font-medium hover:bg-zinc-800 active:bg-zinc-700 disabled:opacity-50 border border-zinc-800"
              >
                {key}
              </button>
            )
          )}
        </div>
      </div>
    </main>
  );
}
