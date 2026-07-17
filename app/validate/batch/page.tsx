"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { MAX_BATCH_SIZE } from "@/lib/validators";
import Button from "@/components/Button";
import Badge from "@/components/Badge";
import { buttonClass } from "@/components/buttonStyles";

interface FieldResult {
  tag: string;
  label: string;
  value: string;
  valid: boolean;
  severity?: "error" | "warning";
  message?: string;
}

interface BatchResult {
  index: number;
  label: string;
  messageType: string;
  isValid: boolean;
  fields: FieldResult[];
  summary: { errors: number; warnings: number; fieldsChecked: number };
}

const PLACEHOLDER = `TYPE: MT103
:20:FT26011300472
:23B:CRED
:32A:260113USD10000,00
:50K:/GB29NWBK60161331926819
J PATEL
:59:/DE89370400440532013000
A MUELLER
:71A:SHA
-----
TYPE: MT202
:20:TRN0001
:21:REL0001
:32A:260113USD25000,00
:58A:DEUTDEFFXXX`;

function parseBatchInput(text: string): { label: string; messageType: string; message: string }[] {
  return text
    .split(/\n-{5,}\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block, i) => {
      const lines = block.split("\n");
      let messageType = "AUTO";
      let label = `Message ${i + 1}`;
      let consumed = 0;
      for (const line of lines.slice(0, 2)) {
        const labelMatch = line.match(/^LABEL:\s*(.+)$/i);
        const typeMatch = line.match(/^TYPE:\s*(\S+)/i);
        if (labelMatch) {
          label = labelMatch[1].trim();
          consumed++;
        } else if (typeMatch) {
          messageType = typeMatch[1].toUpperCase();
          consumed++;
        } else {
          break;
        }
      }
      const body = lines.slice(consumed).join("\n").trim();
      return { label, messageType, message: body };
    });
}

// RFC4180-style CSV parser — handles quoted fields containing commas, newlines, and escaped ("") quotes,
// which a naive split(",") / split("\n") can't do (message text itself contains both commas and newlines).
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += char;
      i++;
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (char === ",") {
      row.push(field);
      field = "";
      i++;
      continue;
    }
    if (char === "\r") {
      i++;
      continue;
    }
    if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
      continue;
    }
    field += char;
    i++;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

// Converts parsed CSV rows (expects a header row with label/type/message columns, any order)
// into the same dash-delimited batch text format the textarea already uses, so the rest of
// the page's logic (parseBatchInput, editing, etc.) doesn't need a separate code path.
function csvToBatchText(rows: string[][]): string {
  if (rows.length < 2) return "";
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const labelIdx = header.indexOf("label");
  const typeIdx = header.findIndex((h) => h === "type" || h === "messagetype" || h === "message type");
  const messageIdx = header.findIndex((h) => h === "message" || h === "content");
  if (messageIdx === -1) return "";

  return rows
    .slice(1)
    .filter((r) => (r[messageIdx] || "").trim() !== "")
    .map((r) => {
      const type = typeIdx !== -1 ? (r[typeIdx] || "AUTO").trim() : "AUTO";
      const label = labelIdx !== -1 ? (r[labelIdx] || "").trim() : "";
      const message = (r[messageIdx] || "").trim();
      const header = label ? `LABEL: ${label}\nTYPE: ${type}` : `TYPE: ${type}`;
      return `${header}\n${message}`;
    })
    .join("\n-----\n");
}

const CSV_TEMPLATE = `label,type,message
"MT103 sample","MT103",":20:FT26011300472
:23B:CRED
:32A:260113USD10000,00
:50K:/GB29NWBK60161331926819
J PATEL
:59:/DE89370400440532013000
A MUELLER
:71A:SHA"
"MT202 sample","MT202",":20:TRN0001
:21:REL0001
:32A:260113USD25000,00
:58A:DEUTDEFFXXX"
`;

function toCSV(results: BatchResult[]): string {
  const rows = [["Label", "Message Type", "Status", "Errors", "Warnings", "Failed Fields"]];
  for (const r of results) {
    const failed = r.fields.filter((f) => !f.valid).map((f) => `${f.tag}:${f.message || "invalid"}`).join("; ");
    rows.push([r.label, r.messageType, r.isValid ? "VALID" : "INVALID", String(r.summary.errors), String(r.summary.warnings), failed]);
  }
  return rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
}

function toExcelWorkbook(results: BatchResult[]): XLSX.WorkBook {
  const summaryRows = results.map((r) => ({
    Label: r.label,
    "Message Type": r.messageType,
    Status: r.isValid ? "VALID" : "INVALID",
    "Fields Checked": r.summary.fieldsChecked,
    Errors: r.summary.errors,
    Warnings: r.summary.warnings,
  }));

  const detailRows = results.flatMap((r) =>
    r.fields
      .filter((f) => !f.valid)
      .map((f) => ({
        Label: r.label,
        "Message Type": r.messageType,
        Tag: f.tag,
        Field: f.label,
        Severity: f.severity === "warning" ? "WARNING" : "ERROR",
        Issue: f.message || "Invalid",
        Value: f.value,
      }))
  );

  const wb = XLSX.utils.book_new();
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 10 }, { wch: 14 }, { wch: 8 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");

  if (detailRows.length > 0) {
    const detailSheet = XLSX.utils.json_to_sheet(detailRows);
    detailSheet["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 8 }, { wch: 24 }, { wch: 10 }, { wch: 40 }, { wch: 30 }];
    XLSX.utils.book_append_sheet(wb, detailSheet, "Failed Fields");
  }

  return wb;
}

export default function BatchValidatePage() {
  const [input, setInput] = useState("");
  const [results, setResults] = useState<BatchResult[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; chunk: number; totalChunks: number } | null>(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<"all" | "invalid" | "valid">("all");
  const PAGE_SIZE = 20;
  const fileRef = useRef<HTMLInputElement>(null);
  const parsedCount = useMemo(() => parseBatchInput(input).length, [input]);

  async function handleValidateAll() {
    setLoading(true);
    setError("");
    setResults(null);
    setProgress(null);
    setPage(1);
    setFilter("all");
    const parsed = parseBatchInput(input);
    if (parsed.length === 0) {
      setError("No messages found. Separate messages with a line of at least 5 dashes (-----).");
      setLoading(false);
      return;
    }

    // Split into chunks of MAX_BATCH_SIZE so batches larger than the per-request limit
    // are handled transparently instead of being rejected outright.
    const chunks: typeof parsed[] = [];
    for (let i = 0; i < parsed.length; i += MAX_BATCH_SIZE) {
      chunks.push(parsed.slice(i, i + MAX_BATCH_SIZE));
    }

    const allResults: BatchResult[] = [];
    let offset = 0;

    for (let c = 0; c < chunks.length; c++) {
      setProgress({ done: offset, total: parsed.length, chunk: c + 1, totalChunks: chunks.length });
      try {
        const res = await fetch("/api/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: chunks[c] }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(
            `${data.error || "Batch validation failed"} (stopped after ${offset}/${parsed.length} messages — results below are partial)`
          );
          break;
        }
        const chunkResults: BatchResult[] = (data.results || []).map((r: BatchResult) => ({ ...r, index: offset + r.index }));
        allResults.push(...chunkResults);
        offset += chunks[c].length;
        setResults([...allResults]); // stream results in as each chunk finishes, rather than waiting for the whole batch
      } catch {
        setError(`Network error (stopped after ${offset}/${parsed.length} messages — results below are partial)`);
        break;
      }
    }

    setProgress(null);
    setLoading(false);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      if (file.name.toLowerCase().endsWith(".csv")) {
        const rows = parseCSV(text);
        const converted = csvToBatchText(rows);
        if (!converted) {
          setError('Could not read that CSV. Make sure it has a header row with at least "message" and "type" columns — try the template below.');
          return;
        }
        setError("");
        setInput(converted);
      } else {
        setInput(text);
      }
    };
    reader.readAsText(file);
  }

  function downloadTemplate() {
    const blob = new Blob([CSV_TEMPLATE], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "coexist-batch-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadCSV() {
    if (!results) return;
    const blob = new Blob([toCSV(results)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "coexist-batch-results.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadExcel() {
    if (!results) return;
    const wb = toExcelWorkbook(results);
    XLSX.writeFile(wb, "coexist-batch-results.xlsx");
  }

  const validCount = results?.filter((r) => r.isValid).length ?? 0;
  const invalidCount = results?.filter((r) => !r.isValid).length ?? 0;

  const filteredResults = useMemo(() => {
    if (!results) return [];
    if (filter === "valid") return results.filter((r) => r.isValid);
    if (filter === "invalid") return results.filter((r) => !r.isValid);
    return results;
  }, [results, filter]);

  const totalPages = Math.max(1, Math.ceil(filteredResults.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageResults = filteredResults.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function changeFilter(f: "all" | "invalid" | "valid") {
    setFilter(f);
    setPage(1);
  }

  return (
    <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-12">
      <div className="flex items-center justify-between mb-2">
        <h1 className="font-display text-4xl">Batch validate</h1>
        <Badge>PRO FEATURE</Badge>
      </div>
      <p className="text-ink/60 mb-8">
        Paste or upload multiple messages, separated by a line of dashes (<code className="font-mono">-----</code>),
        or upload a <strong>CSV</strong> with <code className="font-mono">label</code>, <code className="font-mono">type</code>,
        and <code className="font-mono">message</code> columns. Optionally prefix a pasted message with{" "}
        <code className="font-mono">TYPE: MT103</code> to force its type; otherwise it&apos;s auto-detected.
      </p>

      <div className="lift bg-white/50 border border-rule rounded-sm p-6 mb-8">
        <div className="flex justify-between items-center mb-2">
          <label className="tag-label text-sm text-wire">BATCH INPUT</label>
          <div className="flex gap-4 items-center">
            <button onClick={() => setInput(PLACEHOLDER)} className="link-sweep text-sm text-copper transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 rounded-sm">
              Load sample batch
            </button>
            <button onClick={() => fileRef.current?.click()} className="link-sweep text-sm text-copper transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 rounded-sm">
              Upload .txt or .csv
            </button>
            <button onClick={downloadTemplate} className="link-sweep text-sm text-ink/50 hover:text-copper transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 rounded-sm">
              Download CSV template
            </button>
            <input ref={fileRef} type="file" accept=".txt,.csv" onChange={handleFileUpload} className="hidden" />
          </div>
        </div>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={PLACEHOLDER}
          className="w-full h-72 border border-rule bg-ink text-paper font-mono text-sm p-4 resize-none rounded-sm focus:outline-none focus:ring-2 focus:ring-copper/50 transition-shadow duration-200"
        />
        <Button onClick={handleValidateAll} disabled={loading || !input.trim()} className="mt-4">
          {loading && <span className="h-3.5 w-3.5 rounded-full border-2 border-paper/40 border-t-paper animate-spin" />}
          {loading
            ? progress && progress.totalChunks > 1
              ? `Validating… ${progress.done}/${progress.total} (batch ${progress.chunk} of ${progress.totalChunks})`
              : "Validating batch…"
            : "Validate all"}
        </Button>
        {progress && progress.totalChunks > 1 && (
          <div className="mt-2 h-1 bg-rule rounded-full overflow-hidden">
            <div
              className="h-full bg-copper transition-all duration-300"
              style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
            />
          </div>
        )}
        {input.trim() && parsedCount > MAX_BATCH_SIZE && !loading && (
          <p className="mt-2 text-xs text-ink/40">
            {parsedCount} messages detected — will be sent in {Math.ceil(parsedCount / MAX_BATCH_SIZE)} batches of up to {MAX_BATCH_SIZE} automatically.
          </p>
        )}
        {error && <p className="field-row mt-3 text-brick text-sm border-l-2 border-brick pl-3">{error}</p>}
      </div>

      {results && (
        <div className="field-row lift bg-white/50 border border-rule rounded-sm p-6">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
            <div className="flex items-center gap-1 bg-ink/5 rounded-sm p-1">
              {([
                ["all", `All (${results.length})`],
                ["invalid", `Errors (${invalidCount})`],
                ["valid", `Valid (${validCount})`],
              ] as const).map(([key, text]) => (
                <button
                  key={key}
                  onClick={() => changeFilter(key)}
                  className={`text-xs px-3 py-1.5 rounded-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 ${
                    filter === key ? "bg-ink text-paper" : "text-ink/50 hover:text-ink"
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={downloadCSV} className={buttonClass("outline", "md", "bg-white")}>
                Export CSV
              </button>
              <button onClick={downloadExcel} className={buttonClass("accent", "md")}>
                Export Excel
              </button>
            </div>
          </div>

          {filteredResults.length === 0 && (
            <p className="text-center text-sm text-ink/40 py-8">No results match this filter.</p>
          )}

          <div className="divide-y divide-rule">
            {pageResults.map((r) => {
              const firstIssue = r.fields.find((f) => !f.valid);
              return (
                <div key={r.index} className="field-row py-3">
                  <button
                    onClick={() => setExpanded(expanded === r.index ? null : r.index)}
                    className="w-full flex justify-between items-start text-left gap-4"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-sm">
                        {r.label} <span className="text-wire">— {r.messageType}</span>
                      </span>
                      {!r.isValid && firstIssue && expanded !== r.index && (
                        <div className="text-xs text-brick mt-1 truncate">
                          :{firstIssue.tag}: {firstIssue.message || "Invalid"}
                          {r.summary.errors > 1 && <span className="text-ink/40"> · +{r.summary.errors - 1} more</span>}
                        </div>
                      )}
                    </div>
                    <span className={`shrink-0 text-sm font-medium ${r.isValid ? "text-verdigris" : "text-brick"}`}>
                      {r.isValid ? "VALID" : `${r.summary.errors} error${r.summary.errors !== 1 ? "s" : ""}`}
                    </span>
                  </button>
                  {expanded === r.index && (
                    <div className="mt-3 pl-4 border-l-2 border-rule space-y-3">
                      {r.fields.filter((f) => !f.valid).length > 0 && (
                        <div>
                          <p className="tag-label text-[11px] text-brick mb-1.5">ISSUES</p>
                          <div className="space-y-2">
                            {r.fields.filter((f) => !f.valid).map((f, i) => (
                              <div key={i} className="text-sm bg-brick/5 border-l-2 border-brick pl-2.5 py-1.5">
                                <div className="flex justify-between">
                                  <span className="font-mono text-wire">:{f.tag}: {f.label}</span>
                                  <span style={{ color: f.severity === "warning" ? "var(--copper)" : "var(--brick)" }}>
                                    {f.severity === "warning" ? "WARN" : "FAIL"}
                                  </span>
                                </div>
                                {f.message && <div className="text-xs mt-0.5" style={{ color: f.severity === "warning" ? "var(--copper)" : "var(--brick)" }}>{f.message}</div>}
                                {f.value && <div className="font-mono text-xs text-ink/50 mt-0.5 truncate">{f.value}</div>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {r.fields.filter((f) => f.valid).length > 0 && (
                        <details className="text-sm">
                          <summary className="tag-label text-[11px] text-verdigris cursor-pointer">
                            {r.fields.filter((f) => f.valid).length} passing field{r.fields.filter((f) => f.valid).length !== 1 ? "s" : ""}
                          </summary>
                          <div className="mt-2 space-y-1">
                            {r.fields.filter((f) => f.valid).map((f, i) => (
                              <div key={i} className="flex justify-between text-xs">
                                <span className="font-mono text-wire">:{f.tag}: {f.label}</span>
                                <span className="text-verdigris">PASS</span>
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-6 pt-4 border-t border-rule">
              <span className="text-xs text-ink/40">
                Page {currentPage} of {totalPages} · {filteredResults.length} result{filteredResults.length !== 1 ? "s" : ""}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="text-xs px-3 py-1.5 border border-rule rounded-sm disabled:opacity-30 hover:border-copper/50 transition-colors duration-150"
                >
                  ← Prev
                </button>
                <span className="text-xs font-mono text-ink/60 min-w-[3rem] text-center">{currentPage}/{totalPages}</span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="text-xs px-3 py-1.5 border border-rule rounded-sm disabled:opacity-30 hover:border-copper/50 transition-colors duration-150"
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-ink/40 mt-8">
        Need single-message validation instead? <a href="/validate" className="link-sweep text-copper">Go to the standard validator</a>.
      </p>
    </main>
  );
}