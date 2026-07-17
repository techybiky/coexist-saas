"use client";

import { useState, useEffect, useMemo, useRef, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Button from "@/components/Button";

interface FieldResult {
  tag: string;
  label: string;
  value: string;
  valid: boolean;
  severity?: "error" | "warning";
  message?: string;
}

interface ValidationResult {
  messageType: string;
  isValid: boolean;
  fields: FieldResult[];
  summary: { errors: number; warnings: number; fieldsChecked: number };
}

const SAMPLE_MT103 = `:20:FT26011300472
:23B:CRED
:32A:260113USD10000,00
:50K:/GB29NWBK60161331926819
J PATEL
:59:/DE89370400440532013000
A MUELLER GMBH INTERNATIONAL TRADING DIVISION
:71A:SHA`;

function ValidatePageContent() {
  const searchParams = useSearchParams();
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState(() => searchParams.get("type") || "AUTO");
  const [result, setResult] = useState<ValidationResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [stale, setStale] = useState(false);
  const [showOnlyIssues, setShowOnlyIssues] = useState(false);
  const [copiedTag, setCopiedTag] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Mark any existing result as stale the moment the input or type changes,
  // so a leftover result from a previous run/type can never be mistaken for current.
  // Set directly in the change handlers below rather than in an effect.

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const handleValidate = useCallback(async () => {
    if (!message.trim()) return;
    setLoading(true);
    setError("");
    setStale(false);
    try {
      const res = await fetch("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, messageType }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Validation failed");
        setResult(null);
      } else {
        setResult(data);
      }
    } catch {
      setError("Network error — please try again");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [message, messageType]);

  // Ctrl/Cmd+Enter to validate from anywhere on the page
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handleValidate();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleValidate]);

  function loadFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setMessage(reader.result);
        if (result || error) setStale(true);
        setToast(`Loaded ${file.name}`);
      }
    };
    reader.readAsText(file);
  }

  function copyValue(tag: string, value: string) {
    navigator.clipboard?.writeText(value);
    setCopiedTag(tag);
    setTimeout(() => setCopiedTag((t) => (t === tag ? null : t)), 1200);
  }

  function copyFullReport() {
    if (!result) return;
    const lines = [
      `${result.messageType} — ${result.isValid ? "VALID" : `${result.summary.errors} error(s)`}`,
      `${result.summary.fieldsChecked} checked, ${result.fields.filter((f) => f.valid).length} pass, ${result.summary.errors} fail, ${result.summary.warnings} warn`,
      "",
      ...result.fields.map((f) => {
        const status = f.valid ? "PASS" : f.severity === "warning" ? "WARN" : "FAIL";
        return `[${status}] :${f.tag}: ${f.label}${f.message ? " — " + f.message : ""}`;
      }),
    ];
    navigator.clipboard?.writeText(lines.join("\n"));
    setToast("Report copied to clipboard");
  }

  function downloadReport() {
    if (!result) return;
    const payload = JSON.stringify(result, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `coexist-${result.messageType.replace(/[^a-z0-9.]/gi, "_")}-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function jumpToFirstIssue() {
    const firstBad = result?.fields.find((f) => !f.valid);
    if (!firstBad) return;
    setShowOnlyIssues(false);
    requestAnimationFrame(() => {
      const el = resultRefs.current[firstBad.tag];
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  const visibleFields = useMemo(() => {
    if (!result) return [];
    return showOnlyIssues ? result.fields.filter((f) => !f.valid) : result.fields;
  }, [result, showOnlyIssues]);

  // Lightweight live preview of how many fields the pasted text looks like it contains,
  // computed client-side before you even hit Validate.
  const liveFieldCount = useMemo(() => {
    const trimmed = message.trim();
    if (!trimmed) return 0;
    if (trimmed.startsWith("<?xml") || /<Document/.test(trimmed)) {
      return (trimmed.match(/<[A-Za-z][\w.-]*>/g) || []).length;
    }
    return (trimmed.match(/^:(\d{2}[A-Z]?):/gm) || []).length;
  }, [message]);

  const lineCount = message ? message.split("\n").length : 0;

  return (
    <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-12">
      <h1 className="font-display text-4xl mb-2">Validate a message</h1>
      <p className="text-ink/60 mb-2">Paste raw MT103 / MT202 SWIFT text or an ISO 20022 XML payload below.</p>
      <p className="text-sm text-ink/40 mb-8">
        Need to check several messages at once? <Link href="/validate/batch" className="link-sweep text-copper">Try batch validation</Link>.
        {" "}Tip: press <kbd className="px-1.5 py-0.5 border border-rule rounded-sm font-mono text-xs">Ctrl</kbd>+<kbd className="px-1.5 py-0.5 border border-rule rounded-sm font-mono text-xs">Enter</kbd> to validate.
      </p>

      <div className="grid md:grid-cols-2 gap-8 items-stretch">
        {/* Input panel */}
        <div className="lift bg-white/50 border border-rule rounded-sm p-6 flex flex-col h-full">
          <div className="flex justify-between items-center mb-3">
            <label className="tag-label text-sm text-wire">MESSAGE INPUT</label>
            <div className="flex items-center gap-4">
              {message && (
                <button
                  onClick={() => { setMessage(""); setResult(null); setError(""); setStale(false); }}
                  className="text-sm text-ink/40 hover:text-brick transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 rounded-sm"
                >
                  Clear
                </button>
              )}
              <button onClick={() => fileInputRef.current?.click()} className="link-sweep text-sm text-copper transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 rounded-sm">
                Upload file
              </button>
              <button onClick={() => { setMessage(SAMPLE_MT103); if (result || error) setStale(true); }} className="link-sweep text-sm text-copper transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 rounded-sm">
                Load sample
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.xml,.mt,.dat"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])}
              />
            </div>
          </div>

          <select
            value={messageType}
            onChange={(e) => {
              setMessageType(e.target.value);
              if (result || error) setStale(true);
            }}
            className="w-full mb-3 border border-rule bg-paper px-3 py-2.5 text-sm font-mono rounded-sm focus:outline-none focus:ring-2 focus:ring-copper/40 transition-shadow duration-200"
          >
            <option value="AUTO">Auto-detect</option>
            <optgroup label="SWIFT MT — Payments">
              <option value="MT103">MT103 — Customer Credit Transfer</option>
              <option value="MT101">MT101 — Request for Transfer</option>
              <option value="MT202">MT202 — FI Transfer</option>
              <option value="MT202COV">MT202 COV — FI Transfer (Cover Payment)</option>
              <option value="MT210">MT210 — Notice to Receive</option>
            </optgroup>
            <optgroup label="SWIFT MT — Confirmations & Queries">
              <option value="MT900">MT900 — Confirmation of Debit</option>
              <option value="MT910">MT910 — Confirmation of Credit</option>
              <option value="MT192">MT192 — Request for Cancellation</option>
              <option value="MT195">MT195 — Queries</option>
              <option value="MT196">MT196 — Answers</option>
              <option value="MT199">MT199 — Free Format Message</option>
              <option value="MT299">MT299 — Free Format Message (FI)</option>
            </optgroup>
            <optgroup label="SWIFT MT — Statements">
              <option value="MT940">MT940 — Customer Statement</option>
              <option value="MT950">MT950 — Statement Message</option>
            </optgroup>
            <optgroup label="ISO 20022 (MX)">
              <option value="ISO20022">pain.001 — Credit Transfer Initiation</option>
              <option value="PAIN008">pain.008 — Customer Direct Debit Initiation</option>
              <option value="PACS008">pacs.008 — FI to FI Customer Credit Transfer</option>
              <option value="PACS009">pacs.009 — FI Credit Transfer</option>
              <option value="PACS002">pacs.002 — FI to FI Payment Status Report</option>
              <option value="PACS004">pacs.004 — Payment Return</option>
              <option value="PACS007">pacs.007 — FI to FI Payment Reversal</option>
              <option value="PACS010">pacs.010 — FI Direct Debit</option>
              <option value="CAMT053">camt.053 — Bank to Customer Statement</option>
              <option value="CAMT052">camt.052 — Bank to Customer Account Report</option>
              <option value="CAMT054">camt.054 — Debit Credit Notification</option>
              <option value="CAMT056">camt.056 — Payment Cancellation Request</option>
              <option value="CAMT029">camt.029 — Resolution of Investigation</option>
              <option value="PAIN002">pain.002 — Payment Status Report</option>
            </optgroup>
          </select>

          <div
            className="relative flex-1 flex flex-col min-h-[20rem]"
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) loadFile(file);
            }}
          >
            <textarea
              ref={textareaRef}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (result || error) setStale(true);
              }}
              placeholder="Paste message text here, or drag a .txt/.xml file in..."
              spellCheck={false}
              className={`w-full flex-1 border bg-ink text-paper font-mono text-sm p-4 pb-8 resize-none rounded-sm focus:outline-none focus:ring-2 focus:ring-copper/50 transition-all duration-200 ${
                dragOver ? "border-copper ring-2 ring-copper/50" : "border-rule"
              }`}
            />
            {dragOver && (
              <div className="absolute inset-0 flex items-center justify-center bg-ink/80 text-copper text-sm font-mono pointer-events-none rounded-sm">
                Drop file to load
              </div>
            )}
            <div className="absolute bottom-2 right-3 flex gap-3 text-[11px] font-mono text-paper/30 select-none pointer-events-none">
              {liveFieldCount > 0 && <span>{liveFieldCount} field{liveFieldCount !== 1 ? "s" : ""} detected</span>}
              {lineCount > 0 && <span>{lineCount} line{lineCount !== 1 ? "s" : ""}</span>}
            </div>
          </div>

          <Button onClick={handleValidate} disabled={loading || !message.trim()} className="mt-4">
            {loading && (
              <span className="h-3.5 w-3.5 rounded-full border-2 border-paper/40 border-t-paper animate-spin" />
            )}
            {loading ? "Validating…" : "Validate message"}
          </Button>
          {error && (
            <p className="field-row mt-3 text-brick text-sm border-l-2 border-brick pl-3">{error}</p>
          )}
        </div>

        {/* Result panel */}
        <div className="lift bg-white/50 border border-rule rounded-sm p-6 flex flex-col h-full">
          <div className="flex justify-between items-center mb-3">
            <label className="tag-label text-sm text-wire">RESULT</label>
            {result && (
              <div className="flex items-center gap-3">
                {!result.isValid && (
                  <button onClick={jumpToFirstIssue} className="text-xs text-brick hover:underline">
                    Jump to first issue
                  </button>
                )}
                <button
                  onClick={() => setShowOnlyIssues((v) => !v)}
                  className={`text-xs px-2.5 py-1 rounded-sm border transition-colors duration-200 ${
                    showOnlyIssues ? "bg-brick/10 border-brick/40 text-brick" : "border-rule text-ink/50 hover:text-ink"
                  }`}
                >
                  {showOnlyIssues ? "Showing issues only" : "Show issues only"}
                </button>
              </div>
            )}
          </div>

          {!result && !error && (
            <div className="border border-dashed border-rule flex-1 flex flex-col items-center justify-center text-ink/40 text-sm gap-2 min-h-[20rem]">
              <span className="text-2xl">⋯</span>
              Validation results will appear here
            </div>
          )}

          {result && (
            <div className={`field-row border rounded-sm overflow-hidden transition-opacity duration-300 flex-1 flex flex-col ${stale ? "opacity-50 border-copper/50" : "border-rule"}`}>
              {stale && (
                <div className="bg-copper/10 text-copper text-xs px-4 py-2 border-b border-copper/30 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-copper" />
                  Input changed since this result — click Validate again to refresh
                </div>
              )}
              <div className="flex justify-between items-center px-4 py-3 border-b border-rule bg-ink/[0.03]">
                <span className="font-mono text-sm">{result.messageType}</span>
                <span className={`text-sm font-medium transition-colors duration-300 ${result.isValid ? "text-verdigris" : "text-brick"}`}>
                  {result.isValid ? "VALID" : `${result.summary.errors} error${result.summary.errors !== 1 ? "s" : ""}`}
                </span>
              </div>

              {/* Summary chips */}
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-rule bg-ink/[0.015]">
                <div className="flex gap-4 text-xs font-mono">
                  <span className="text-ink/50">{result.summary.fieldsChecked} checked</span>
                  <span className="text-verdigris">{result.fields.filter((f) => f.valid).length} pass</span>
                  {result.summary.errors > 0 && <span className="text-brick">{result.summary.errors} fail</span>}
                  {result.summary.warnings > 0 && <span className="text-copper">{result.summary.warnings} warn</span>}
                </div>
                <div className="flex gap-3">
                  <button onClick={copyFullReport} className="text-xs text-ink/50 hover:text-copper transition-colors duration-150">
                    Copy report
                  </button>
                  <button onClick={downloadReport} className="text-xs text-ink/50 hover:text-copper transition-colors duration-150">
                    Download JSON
                  </button>
                </div>
              </div>

              <div className="divide-y divide-rule flex-1 overflow-y-auto min-h-0">
                {visibleFields.length === 0 && (
                  <div className="px-4 py-6 text-center text-sm text-ink/40">No failing or warning fields — everything passed.</div>
                )}
                {visibleFields.map((f, i) => (
                  <div
                    key={`${f.tag}-${i}`}
                    ref={(el) => { resultRefs.current[f.tag] = el; }}
                    className="field-row group px-4 py-3 border-l-2 hover:bg-ink/[0.02] transition-colors duration-150 scroll-mt-4"
                    style={{ borderColor: f.valid ? "var(--verdigris)" : f.severity === "warning" ? "var(--copper)" : "var(--brick)", animationDelay: `${i * 40}ms` }}
                  >
                    <div className="flex justify-between text-sm">
                      <span className="font-mono text-wire">:{f.tag}: {f.label}</span>
                      <span className="flex items-center gap-1.5" style={{ color: f.valid ? "var(--verdigris)" : f.severity === "warning" ? "var(--copper)" : "var(--brick)" }}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: f.valid ? "var(--verdigris)" : f.severity === "warning" ? "var(--copper)" : "var(--brick)" }} />
                        {f.valid ? "PASS" : f.severity === "warning" ? "WARN" : "FAIL"}
                      </span>
                    </div>
                    {f.value && (
                      <button
                        onClick={() => copyValue(f.tag, f.value)}
                        title="Click to copy"
                        className="block w-full text-left font-mono text-xs whitespace-pre-wrap mt-1 text-ink/70 hover:text-ink cursor-pointer"
                      >
                        {f.value}
                        <span className="ml-2 text-[10px] text-copper opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                          {copiedTag === f.tag ? "copied ✓" : "copy"}
                        </span>
                      </button>
                    )}
                    {f.message && <div className="text-xs mt-1" style={{ color: f.severity === "warning" ? "var(--copper)" : "var(--brick)" }}>{f.message}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 bg-ink text-paper text-sm px-4 py-2.5 rounded-sm shadow-2xl shadow-ink/30 field-row z-50">
          {toast}
        </div>
      )}
    </main>
  );
}

export default function ValidatePage() {
  return (
    <Suspense fallback={<main className="flex-1 max-w-5xl mx-auto w-full px-6 py-12" />}>
      <ValidatePageContent />
    </Suspense>
  );
}