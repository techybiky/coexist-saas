export default function Footer() {
  return (
    <footer className="border-t border-rule">
      <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col md:flex-row justify-between gap-6 text-sm text-ink/50">
        <div>
          <p className="font-display text-lg text-ink mb-1">Coexist</p>
          <p>Field-level validation for SWIFT MT and ISO 20022 payment messages.</p>
        </div>
        <div className="flex flex-col gap-1 md:items-end">
          <p>No message content is stored beyond your session.</p>
          <p>Built for banking &amp; fintech QA / payments-ops teams.</p>
        </div>
      </div>
    </footer>
  );
}
