"use client";

import { useState } from "react";
import Button from "@/components/Button";

export default function PricingPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleUpgrade() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/stripe/checkout", { method: "POST" });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        setError(data.error || "Could not start checkout — please sign in first.");
      }
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex-1 max-w-4xl mx-auto w-full px-6 py-20">
      <div className="text-center mb-12">
        <p className="tag-label text-sm text-copper mb-2">:71A: PRICING</p>
        <h1 className="font-display text-5xl mb-4">Start free. Scale when your team needs it.</h1>
        <p className="text-ink/60 max-w-md mx-auto">Unlimited validations, batch mode, MT⇄MX conversion, and API access on Pro.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-8 items-stretch">
        <div className="lift bg-paper border border-rule p-8 h-full rounded-sm text-left">
          <h2 className="font-display text-3xl mb-1">Free</h2>
          <p className="text-ink/60 mb-6">5 validations / day</p>
          <ul className="space-y-2 text-ink/80 text-sm mb-8">
            <li>— Single-message validation</li>
            <li>— Field-by-field pass/fail</li>
            <li>— All 16 supported message types</li>
          </ul>
          <span className="text-sm text-ink/40">Included automatically — no signup required.</span>
        </div>

        <div className="lift bg-ink text-paper p-8 relative h-full rounded-sm shadow-2xl shadow-ink/20 text-left">
          <span className="absolute -top-3 left-8 bg-copper text-paper text-xs px-3 py-1 rounded-sm tag-label">PRO</span>
          <h2 className="font-display text-3xl mb-1">$15/mo</h2>
          <p className="text-paper/60 mb-6">Unlimited + team features</p>
          <ul className="space-y-2 text-paper/90 text-sm mb-8">
            <li>— Unlimited validations (free tier: 5/day)</li>
            <li>— Batch CSV validation</li>
            <li>— MT ⇄ MX conversion</li>
            <li>— Exportable PDF audit reports</li>
            <li>— API access for CI/CD pipelines</li>
          </ul>
          <Button onClick={handleUpgrade} disabled={loading} variant="accent" className="w-full sm:w-auto">
            {loading ? "Redirecting…" : "Upgrade with Stripe"}
          </Button>
          {error && <p className="mt-3 text-brick text-sm">{error}</p>}
        </div>
      </div>
    </main>
  );
}
