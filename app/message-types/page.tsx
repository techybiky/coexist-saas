import Link from "next/link";
import { MX_TYPE_REFERENCE } from "@/lib/validators";
import Reveal from "@/components/Reveal";

const CATEGORY_ORDER = ["Payments", "Customer", "CashMgmt", "Investigations"] as const;
const CATEGORY_LABELS: Record<string, string> = {
  Payments: "Payments (FI to FI)",
  Customer: "Customer Initiation",
  CashMgmt: "Cash Management & Statements",
  Investigations: "Investigations & Cancellations",
};

const MT_LEGACY_TYPES = [
  { code: "MT103", desc: "Customer Credit Transfer" },
  { code: "MT101", desc: "Request for Transfer" },
  { code: "MT202", desc: "FI Transfer (incl. COV)" },
  { code: "MT210", desc: "Notice to Receive" },
  { code: "MT900 / MT910", desc: "Debit / Credit Confirmation" },
  { code: "MT192 / MT195 / MT196", desc: "Cancellation, Queries, Answers" },
  { code: "MT199 / MT299", desc: "Free Format Message" },
  { code: "MT940 / MT950", desc: "Customer / Bank Statement" },
];

export default function MessageTypesPage() {
  const byCategory = CATEGORY_ORDER.map((cat) => ({
    category: cat,
    types: MX_TYPE_REFERENCE.filter((t) => t.category === cat),
  })).filter((g) => g.types.length > 0);

  return (
    <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-16">
      <Reveal>
        <p className="tag-label text-sm text-copper mb-2">:23B: MESSAGE TYPE REFERENCE</p>
        <h1 className="font-display text-4xl mb-4">ISO 20022 (MX) coverage</h1>
        <p className="text-ink/60 max-w-2xl mb-12">
          SWIFT is retiring MT in favor of ISO 20022 across the CBPR+ migration — so this is where
          we&rsquo;re investing depth. Every type below gets real XML-tree parsing, IBAN checksum
          validation, BIC format checks, and schema-version awareness, not just &ldquo;does this tag
          exist somewhere in the file.&rdquo;
        </p>
      </Reveal>

      {byCategory.map((group, gi) => (
        <Reveal key={group.category} delay={gi * 60}>
          <section className="mb-12">
            <h2 className="font-display text-xl mb-4 pb-2 border-b border-rule">{CATEGORY_LABELS[group.category]}</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {group.types.map((t) => (
                <div key={t.code} className="lift border border-rule rounded-sm p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-baseline justify-between mb-1">
                      <span className="font-mono text-lg text-ink">{t.humanName}</span>
                      <span className="tag-label text-xs text-copper">
                        {t.officialVersion ? `v${t.officialVersion}` : "version varies"}
                      </span>
                    </div>
                    <p className="text-sm text-ink/60 mb-4">{t.description}</p>
                  </div>
                  <Link href={`/validate?type=${t.code}`} className="link-sweep text-sm text-copper self-start">
                    Try a sample →
                  </Link>
                </div>
              ))}
            </div>
          </section>
        </Reveal>
      ))}

      <Reveal>
        <section className="mt-16 pt-8 border-t border-rule">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-display text-xl text-ink/50">Legacy SWIFT MT (still supported)</h2>
            <span className="tag-label text-xs text-ink/30">being phased out industry-wide</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {MT_LEGACY_TYPES.map((t) => (
              <div key={t.code} className="text-sm text-ink/50 border-l-2 border-rule pl-3 py-1">
                <span className="font-mono text-ink/70">{t.code}</span> — {t.desc}
              </div>
            ))}
          </div>
          <p className="text-xs text-ink/40 mt-6">
            Still fully validated here for teams mid-migration, but new coverage effort is going into MX.
          </p>
        </section>
      </Reveal>
    </main>
  );
}