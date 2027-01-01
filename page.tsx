
"use client";

import { useState } from "react";

export default function Page() {
  const [status, setStatus] = useState("SESSION LOCKED");

  return (
    <main className="min-h-screen bg-slate-950 text-white p-6">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="border-b border-cyan-900 pb-5">
          <h1 className="text-3xl font-bold text-cyan-400">
            A DARK WEB
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Device Management Dashboard
          </p>
        </header>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="text-xl font-semibold">
            Session Status
          </h2>

          <p className="mt-3 text-cyan-400" role="status">
            {status}
          </p>

          <button
            type="button"
            onClick={() =>
              setStatus("DASHBOARD READY")
            }
            className="mt-5 rounded-lg bg-cyan-600 px-5 py-3 font-semibold hover:bg-cyan-500"
          >
            Open Dashboard
          </button>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="font-semibold text-cyan-400">
              Connected Devices
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Device information will appear here.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="font-semibold text-cyan-400">
              System Logs
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              System activity will appear here.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
