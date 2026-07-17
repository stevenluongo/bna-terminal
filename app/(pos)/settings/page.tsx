"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReaderInfo } from "@/lib/types";

const READER_STORAGE_KEY = "bna:readerId";

export default function SettingsPage() {
  const [readers, setReaders] = useState<ReaderInfo[] | null>(null);
  const [testMode, setTestMode] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/readers");
    if (!res.ok) {
      setNotice("Couldn't load readers.");
      return;
    }
    const data: { testMode: boolean; readers: ReaderInfo[] } = await res.json();
    setReaders(data.readers);
    setTestMode(data.testMode);
    setSelected(localStorage.getItem(READER_STORAGE_KEY));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function choose(id: string) {
    localStorage.setItem(READER_STORAGE_KEY, id);
    setSelected(id);
  }

  async function createSimulatedReader() {
    setBusy(true);
    setNotice(null);
    const res = await fetch("/api/dev/reader", { method: "POST" });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setNotice(data.error ?? "Couldn't create simulated reader");
      return;
    }
    setNotice(`Created ${data.label}.`);
    void load();
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 p-4">
      <h1 className="text-xl font-semibold">Settings</h1>

      <section className="mt-4">
        <h2 className="text-sm font-medium text-zinc-400">Card reader</h2>
        <p className="mt-1 text-xs text-zinc-500">
          Sales from this device are sent to the selected reader.
        </p>
        {notice && (
          <div className="mt-3 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm">
            {notice}
          </div>
        )}
        {readers === null && <p className="mt-3 text-zinc-500">Loading…</p>}
        {readers?.length === 0 && (
          <p className="mt-3 text-sm text-zinc-400">
            No readers registered yet. Register the WisePOS E in the Stripe
            Dashboard (Terminal → Readers), then refresh this page.
          </p>
        )}
        <div className="mt-3 space-y-2">
          {readers?.map((r) => (
            <button
              key={r.id}
              onClick={() => choose(r.id)}
              className={`flex w-full items-center justify-between rounded-xl border p-3 text-left ${
                selected === r.id
                  ? "border-emerald-500/60 bg-emerald-500/10"
                  : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-600"
              }`}
            >
              <div>
                <p className="font-medium">{r.label}</p>
                <p className="text-xs text-zinc-400">{r.deviceType}</p>
              </div>
              <span className="flex items-center gap-2 text-sm">
                <span
                  className={`h-2 w-2 rounded-full ${
                    r.status === "online" ? "bg-emerald-400" : "bg-red-400"
                  }`}
                />
                {r.status}
              </span>
            </button>
          ))}
        </div>
        {testMode && (
          <button
            onClick={createSimulatedReader}
            disabled={busy}
            className="mt-3 rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800 disabled:opacity-50"
          >
            {busy ? "Creating…" : "Create simulated reader (test mode)"}
          </button>
        )}
      </section>

      <section className="mt-8 space-y-2 text-sm text-zinc-400">
        <h2 className="text-sm font-medium text-zinc-400">Notes</h2>
        <ul className="list-inside list-disc space-y-1 text-xs text-zinc-500">
          <li>
            Products and prices are managed in the Stripe Dashboard — changes
            appear here automatically.
          </li>
          <li>
            On-reader tipping is configured in the Dashboard under Settings →
            Terminal → Reader configurations.
          </li>
          <li>
            The reader needs internet (Wi-Fi or Ethernet dock); this app does
            not need to be on the same network.
          </li>
        </ul>
      </section>
    </main>
  );
}
