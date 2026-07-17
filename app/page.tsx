import Link from "next/link";
import Reveal from "@/components/Reveal";
import Badge from "@/components/Badge";
import { buttonClass } from "@/components/buttonStyles";

const sampleFields = [
  { tag: "20", label: "Sender's Reference", value: "FT26011300472", ok: true },
  { tag: "23B", label: "Bank Operation Code", value: "CRED", ok: true },
  { tag: "32A", label: "Value Date/Ccy/Amount", value: "260113USD10000,00", ok: true },
  { tag: "50K", label: "Ordering Customer", value: "/GB29NWBK60161331926819\nJ PATEL", ok: true },
  { tag: "59", label: "Beneficiary Customer", value: "/DE89370400440532013000\nA MUELLER GMBH", ok: false, note: "Line exceeds 35 characters" },
  { tag: "71A", label: "Details of Charges", value: "SHA", ok: true },
];

const trustBadges = [
  "SWIFT Standards Release aligned",
  "ISO 20022 CBPR+ structure checks",
  "No message data retained",
];

const stats = [
  { value: "16", label: "Message types supported" },
  { value: "40+", label: "Field-level validation rules" },
  { value: "<100ms", label: "Typical validation time" },
  { value: "0", label: "Messages stored server-side" },
];

const messageTypeGroups = [
  { title: "Payments", types: "MT103 · MT101 · MT202 · MT210", desc: "Customer and institution credit transfers, including request-for-transfer chains." },
  { title: "Confirmations & Queries", types: "MT900 · MT910 · MT192 · MT196 · MT199", desc: "Debit/credit confirmations, cancellations, and free-format correspondence." },
  { title: "Statements", types: "MT940 · MT950", desc: "Customer and bank statement messages with balance and entry checks." },
  { title: "ISO 20022 (MX)", types: "pain.001 · pacs.008 · pacs.009 · camt.053 · pain.002", desc: "XML structure and required-element validation for the coexistence period." },
];

export default function Home() {
  return (
    <main className="flex-1">
      {/* Hero */}
      <section className="border-b border-rule">
        <div className="max-w-6xl mx-auto px-6 py-20 grid md:grid-cols-2 gap-12 items-center">
          <div className="hero-in">
            <p className="tag-label text-sm text-copper mb-4">:20: COEXIST-VALIDATOR</p>
            <h1 className="font-display text-5xl md:text-6xl leading-[1.05] mb-6">
              Every wire, <em className="italic">read</em> before it's sent.
            </h1>
            <p className="text-lg text-ink/70 mb-8 max-w-md">
              Paste an MT103, MT202, or ISO 20022 pain.001 message and see exactly which
              fields pass SWIFT formatting rules — and which ones will bounce back from
              the correspondent bank.
            </p>
            <div className="flex gap-4 mb-8">
              <Link href="/validate" className={buttonClass("primary", "lg")}>
                Validate a message — free
              </Link>
              <Link href="/pricing" className={buttonClass("outline", "lg")}>
                See Pro features
              </Link>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {trustBadges.map((b) => (
                <span key={b} className="flex items-center gap-1.5 text-xs text-ink/50 tag-label">
                  <span className="w-1 h-1 rounded-full bg-verdigris" />
                  {b}
                </span>
              ))}
            </div>
          </div>

          {/* Signature element: a live-looking parsed wire message */}
          <div className="hero-in" style={{ animationDelay: "150ms" }}>
            <div className="lift bg-ink text-paper rounded-sm p-6 font-mono text-sm shadow-2xl shadow-ink/20">
              <div className="flex justify-between text-wire mb-4 text-xs">
                <span>MT103 — SINGLE CUSTOMER CREDIT TRANSFER</span>
                <span>1 error found</span>
              </div>
              <div className="space-y-3">
                {sampleFields.map((f, i) => (
                  <div
                    key={f.tag}
                    className="field-row border-l-2 pl-3 transition-colors duration-300"
                    style={{ borderColor: f.ok ? "var(--verdigris)" : "var(--brick)", animationDelay: `${300 + i * 80}ms` }}
                  >
                    <div className="flex justify-between">
                      <span className="text-wire">:{f.tag}: {f.label}</span>
                      <span style={{ color: f.ok ? "var(--verdigris)" : "var(--brick)" }}>{f.ok ? "PASS" : "FAIL"}</span>
                    </div>
                    <div className="whitespace-pre-wrap text-paper/90">{f.value}</div>
                    {f.note && <div className="text-brick text-xs mt-1">{f.note}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <section className="border-b border-rule bg-ink text-paper">
        <div className="max-w-6xl mx-auto px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-8">
          {stats.map((s, i) => (
            <Reveal key={s.label} delay={i * 80}>
              <p className="font-display text-3xl md:text-4xl text-copper mb-1">{s.value}</p>
              <p className="text-xs text-paper/60 tag-label uppercase">{s.label}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Message types */}
      <section id="message-types" className="max-w-6xl mx-auto px-6 py-20 scroll-mt-24">
        <Reveal>
          <p className="tag-label text-sm text-copper mb-2">:23B: SUPPORTED MESSAGE TYPES</p>
          <h2 className="font-display text-3xl mb-10">Full coverage across payments, confirmations, and statements.</h2>
        </Reveal>
        <div className="grid md:grid-cols-2 gap-6">
          {messageTypeGroups.map((m, i) => (
            <Reveal key={m.title} delay={i * 90}>
              <div className="lift h-full border border-rule bg-white/40 p-6 rounded-sm">
                <h3 className="font-display text-xl mb-1">{m.title}</h3>
                <p className="tag-label text-xs text-copper mb-3">{m.types}</p>
                <p className="text-ink/70 text-sm">{m.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Free vs Pro */}
      <section className="border-t border-rule bg-ink/[0.03]">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <Reveal>
            <p className="tag-label text-sm text-copper mb-2">:71A: PRICING</p>
            <h2 className="font-display text-3xl mb-10">Start free. Scale when your team needs it.</h2>
          </Reveal>
          <div className="grid md:grid-cols-2 gap-8">
            <Reveal delay={0}>
              <div className="lift bg-paper border border-rule p-8 h-full rounded-sm">
                <h3 className="font-display text-3xl mb-1">Free</h3>
                <p className="text-ink/60 mb-6">5 validations / day</p>
                <ul className="space-y-2 text-ink/80 text-sm">
                  <li>— Single-message validation</li>
                  <li>— Field-by-field pass/fail</li>
                  <li>— All 16 supported message types</li>
                </ul>
              </div>
            </Reveal>
            <Reveal delay={120}>
              <div className="lift bg-ink text-paper p-8 relative h-full rounded-sm shadow-2xl shadow-ink/20">
                <Badge className="absolute -top-3 left-8">PRO</Badge>
                <h3 className="font-display text-3xl mb-1">$15/mo</h3>
                <p className="text-paper/60 mb-6">Unlimited + team features</p>
                <ul className="space-y-2 text-paper/90 mb-8 text-sm">
                  <li>— Unlimited validations</li>
                  <li>— Batch CSV validation</li>
                  <li>— MT ⇄ MX conversion</li>
                  <li>— Exportable PDF audit reports</li>
                  <li>— API access for CI/CD pipelines</li>
                </ul>
                <Link href="/pricing" className={buttonClass("accent", "lg")}>
                  Upgrade to Pro
                </Link>
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    </main>
  );
}
