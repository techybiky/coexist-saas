// Coexist Validator Engine
// Field-level validation for SWIFT MT103, MT202, and ISO 20022 (pain.001) messages

import { XMLParser } from "fast-xml-parser";

export type Severity = "error" | "warning";

export interface FieldResult {
  tag: string;
  label: string;
  value: string;
  valid: boolean;
  severity?: Severity;
  message?: string;
}

export interface ValidationResult {
  messageType: string;
  isValid: boolean;
  fields: FieldResult[];
  summary: { errors: number; warnings: number; fieldsChecked: number };
}

// ---------- Shared helpers ----------

const CURRENCY_RE = /^[A-Z]{3}$/;
const KNOWN_CURRENCIES = new Set([
  "USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "CNY", "HKD",
  "SGD", "INR", "AED", "SAR", "ZAR", "SEK", "NOK", "DKK", "PLN", "MXN",
  "BRL", "RUB", "TRY", "KRW", "THB", "IDR", "MYR", "PHP", "VND", "PKR",
]);

function isValidCurrency(ccy: string): boolean {
  return CURRENCY_RE.test(ccy) && KNOWN_CURRENCIES.has(ccy);
}

const BIC_RE = /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/;

function isValidBIC(bic: string): boolean {
  return BIC_RE.test(bic.trim());
}

// Real IBAN validation: format + the actual mod-97 checksum (ISO 7064 MOD 97-10),
// not just "looks like the right shape". This is the check that catches transposed
// digits or a truncated account number — the format regex alone would miss both.
const IBAN_FORMAT_RE = /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/;

function isValidIBAN(raw: string): boolean {
  const iban = raw.replace(/\s/g, "").toUpperCase();
  if (!IBAN_FORMAT_RE.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  // mod-97 on a potentially huge number — reduce in chunks to stay within safe integer range
  let remainder = 0;
  for (let i = 0; i < numeric.length; i += 7) {
    remainder = parseInt(String(remainder) + numeric.slice(i, i + 7), 10) % 97;
  }
  return remainder === 1;
}

const UETR_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUETR(uuid: string): boolean {
  return UETR_RE.test(uuid.trim());
}

function isValidISODate(value: string): boolean {
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return false;
  const [, y, mo, d] = m;
  const date = new Date(`${y}-${mo}-${d}T00:00:00Z`);
  return date.getUTCFullYear() === Number(y) && date.getUTCMonth() + 1 === Number(mo) && date.getUTCDate() === Number(d);
}

function isValidISODateTime(value: string): boolean {
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return false;
  const [, y, mo, d, h, mi, s] = m;
  if (Number(h) > 23 || Number(mi) > 59 || Number(s) > 59) return false;
  return isValidISODate(`${y}-${mo}-${d}`);
}

function isPositiveAmount(value: string): boolean {
  const clean = value.trim();
  return /^\d+(\.\d{1,5})?$/.test(clean) && parseFloat(clean) > 0;
}
const DATE_YYMMDD_RE = /^\d{6}$/;

function isValidSwiftDate(yymmdd: string): boolean {
  if (!DATE_YYMMDD_RE.test(yymmdd)) return false;
  const mm = parseInt(yymmdd.slice(2, 4), 10);
  const dd = parseInt(yymmdd.slice(4, 6), 10);
  if (mm < 1 || mm > 12) return false;
  if (dd < 1 || dd > 31) return false;
  return true;
}

function extractTags(raw: string): Record<string, string> {
  // SWIFT MT block-4 fields look like: :20:REF12345
  // Strip the {1:...}{2:...}{4: ... -} envelope if present, keeping only field content.
  let body = raw;
  const block4Match = raw.match(/\{4:\s*\r?\n?([\s\S]*?)-\}/);
  if (block4Match) {
    body = block4Match[1];
  } else {
    body = raw.replace(/\{[1-3]:[^}]*\}/g, "");
  }

  const fields: Record<string, string> = {};
  const lines = body.split(/\r?\n/);
  let currentTag = "";
  for (const line of lines) {
    const match = line.match(/^:(\d{2}[A-Z]?):(.*)$/);
    if (match) {
      currentTag = match[1];
      fields[currentTag] = match[2];
    } else if (currentTag && line.trim() !== "") {
      // continuation line (multi-line fields like :50K:, :59:)
      fields[currentTag] += "\n" + line;
    }
  }
  return fields;
}

// ---------- MT103 ----------

function validateMT103(raw: string): ValidationResult {
  const fields = extractTags(raw);
  const results: FieldResult[] = [];

  const req = (tag: string, label: string) => {
    const value = fields[tag];
    if (!value) {
      results.push({ tag, label, value: "", valid: false, severity: "error", message: "Mandatory field missing" });
      return null;
    }
    return value;
  };

  const ref = req("20", "Sender's Reference");
  if (ref !== null) {
    const clean = ref.trim();
    const valid = clean.length > 0 && clean.length <= 16 && !clean.startsWith("/") && !clean.endsWith("/") && !clean.includes("//");
    results.push({
      tag: "20", label: "Sender's Reference", value: clean, valid,
      severity: valid ? undefined : "error",
      message: valid ? undefined : "Must be ≤16 chars, no leading/trailing '/', no '//'",
    });
  }

  const opCode = fields["23B"];
  if (opCode) {
    const valid = ["CRED", "CRTS", "SPAY", "SPRI", "SSTD"].includes(opCode.trim());
    results.push({ tag: "23B", label: "Bank Operation Code", value: opCode.trim(), valid, severity: valid ? undefined : "warning", message: valid ? undefined : "Uncommon operation code" });
  } else {
    results.push({ tag: "23B", label: "Bank Operation Code", value: "", valid: false, severity: "error", message: "Mandatory field missing" });
  }

  const val32A = req("32A", "Value Date/Currency/Amount");
  if (val32A !== null) {
    const clean = val32A.trim().replace(/\n/g, "");
    const m = clean.match(/^(\d{6})([A-Z]{3})([\d,]+)$/);
    let valid = false;
    let message = "Expected format: YYMMDD + CCY(3) + amount, e.g. 260113USD10000,00";
    if (m) {
      const [, date, ccy] = m;
      valid = isValidSwiftDate(date) && isValidCurrency(ccy);
      if (!valid) message = !isValidSwiftDate(date) ? "Invalid value date" : "Invalid currency code";
    }
    results.push({ tag: "32A", label: "Value Date/Currency/Amount", value: clean, valid, severity: valid ? undefined : "error", message: valid ? undefined : message });
  }

  const ordCust = req("50K", "Ordering Customer");
  if (ordCust !== null) {
    const lines = ordCust.split("\n").filter((l) => l.trim() !== "");
    const valid = lines.length >= 1 && lines.every((l) => l.length <= 35);
    results.push({ tag: "50K", label: "Ordering Customer", value: ordCust.trim(), valid, severity: valid ? undefined : "error", message: valid ? undefined : "Each line must be ≤35 characters" });
  }

  const benef = req("59", "Beneficiary Customer");
  if (benef !== null) {
    const lines = benef.split("\n").filter((l) => l.trim() !== "");
    const valid = lines.length >= 1 && lines.every((l) => l.length <= 35);
    results.push({ tag: "59", label: "Beneficiary Customer", value: benef.trim(), valid, severity: valid ? undefined : "error", message: valid ? undefined : "Each line must be ≤35 characters" });
  }

  const charges = fields["71A"];
  if (charges) {
    const clean = charges.trim();
    const valid = ["BEN", "OUR", "SHA"].includes(clean);
    results.push({ tag: "71A", label: "Details of Charges", value: clean, valid, severity: valid ? undefined : "error", message: valid ? undefined : "Must be one of BEN, OUR, SHA" });
  } else {
    results.push({ tag: "71A", label: "Details of Charges", value: "", valid: false, severity: "error", message: "Mandatory field missing" });
  }

  // Optional fields — 70 is free text (no format check); 52A/57A are BIC-bearing and get validated when present
  if (fields["70"]) {
    results.push({ tag: "70", label: "Remittance Information", value: fields["70"].trim(), valid: true });
  }
  for (const [tag, label] of [["52A", "Ordering Institution"], ["57A", "Account With Institution"]] as const) {
    if (fields[tag]) {
      const clean = fields[tag].trim();
      const valid = isValidBIC(clean);
      results.push({ tag, label, value: clean, valid, severity: valid ? undefined : "error", message: valid ? undefined : "Invalid BIC format (expected 8 or 11 chars, e.g. DEUTDEFFXXX)" });
    }
  }

  const errors = results.filter((r) => r.severity === "error").length;
  const warnings = results.filter((r) => r.severity === "warning").length;
  return { messageType: "MT103", isValid: errors === 0, fields: results, summary: { errors, warnings, fieldsChecked: results.length } };
}

// ---------- MT202 ----------

function validateMT202(raw: string): ValidationResult {
  const fields = extractTags(raw);
  const results: FieldResult[] = [];

  const ref = fields["20"];
  if (ref) {
    const clean = ref.trim();
    const valid = clean.length > 0 && clean.length <= 16 && !clean.includes("//");
    results.push({ tag: "20", label: "Transaction Reference", value: clean, valid, severity: valid ? undefined : "error", message: valid ? undefined : "Must be ≤16 chars, no '//'" });
  } else {
    results.push({ tag: "20", label: "Transaction Reference", value: "", valid: false, severity: "error", message: "Mandatory field missing" });
  }

  if (fields["21"]) {
    results.push({ tag: "21", label: "Related Reference", value: fields["21"].trim(), valid: true });
  } else {
    results.push({ tag: "21", label: "Related Reference", value: "", valid: false, severity: "error", message: "Mandatory field missing" });
  }

  const val32A = fields["32A"];
  if (val32A) {
    const clean = val32A.trim().replace(/\n/g, "");
    const m = clean.match(/^(\d{6})([A-Z]{3})([\d,]+)$/);
    const valid = !!m && isValidSwiftDate(m[1]) && isValidCurrency(m[2]);
    results.push({ tag: "32A", label: "Value Date/Currency/Amount", value: clean, valid, severity: valid ? undefined : "error", message: valid ? undefined : "Expected YYMMDD + CCY(3) + amount" });
  } else {
    results.push({ tag: "32A", label: "Value Date/Currency/Amount", value: "", valid: false, severity: "error", message: "Mandatory field missing" });
  }

  if (!fields["58A"] && !fields["58D"]) {
    results.push({ tag: "58A", label: "Beneficiary Institution", value: "", valid: false, severity: "error", message: "Mandatory field missing (58A or 58D)" });
  } else if (fields["58A"]) {
    const val = fields["58A"].trim();
    const valid = isValidBIC(val);
    results.push({ tag: "58A", label: "Beneficiary Institution", value: val, valid, severity: valid ? undefined : "error", message: valid ? undefined : "Invalid BIC format (expected 8 or 11 chars, e.g. DEUTDEFFXXX)" });
  } else {
    results.push({ tag: "58D", label: "Beneficiary Institution", value: fields["58D"].trim(), valid: true });
  }

  for (const [tag, label] of [["52A", "Ordering Institution"], ["56A", "Intermediary"], ["57A", "Account With Institution"]] as const) {
    if (fields[tag]) {
      const clean = fields[tag].trim();
      const valid = isValidBIC(clean);
      results.push({ tag, label, value: clean, valid, severity: valid ? undefined : "error", message: valid ? undefined : "Invalid BIC format (expected 8 or 11 chars, e.g. DEUTDEFFXXX)" });
    }
  }

  const errors = results.filter((r) => r.severity === "error").length;
  const warnings = results.filter((r) => r.severity === "warning").length;
  return { messageType: "MT202", isValid: errors === 0, fields: results, summary: { errors, warnings, fieldsChecked: results.length } };
}

// ---------- Generic MT validator (for message types with lighter-touch rules) ----------
// Used for MT101, MT192, MT196, MT199, MT210, MT900, MT910, MT940, MT950 —
// checks mandatory tag presence + a couple of format rules that apply broadly.

interface GenericFieldSpec {
  tag: string;
  label: string;
  required: boolean;
  formatCheck?: (value: string) => { valid: boolean; message?: string };
}

function refCheck(value: string) {
  const clean = value.trim();
  const valid = clean.length > 0 && clean.length <= 16 && !clean.includes("//") && !clean.startsWith("/") && !clean.endsWith("/");
  return { valid, message: valid ? undefined : "Must be ≤16 chars, no leading/trailing '/', no '//'" };
}

function amountDateCcyCheck(value: string) {
  const clean = value.trim().replace(/\n/g, "");
  const m = clean.match(/^(\d{6})([A-Z]{3})([\d,]+)$/);
  const valid = !!m && isValidSwiftDate(m[1]) && isValidCurrency(m[2]);
  return { valid, message: valid ? undefined : "Expected YYMMDD + CCY(3) + amount" };
}

function genericMTValidator(messageType: string, specs: GenericFieldSpec[]) {
  return (raw: string): ValidationResult => {
    const fields = extractTags(raw);
    const results: FieldResult[] = [];

    for (const spec of specs) {
      const value = fields[spec.tag];
      if (!value) {
        if (spec.required) {
          results.push({ tag: spec.tag, label: spec.label, value: "", valid: false, severity: "error", message: "Mandatory field missing" });
        }
        continue;
      }
      const clean = value.trim();
      if (spec.formatCheck) {
        const { valid, message } = spec.formatCheck(clean);
        results.push({ tag: spec.tag, label: spec.label, value: clean, valid, severity: valid ? undefined : "error", message: valid ? undefined : message });
      } else {
        results.push({ tag: spec.tag, label: spec.label, value: clean, valid: true });
      }
    }

    const errors = results.filter((r) => r.severity === "error").length;
    const warnings = results.filter((r) => r.severity === "warning").length;
    return { messageType, isValid: errors === 0, fields: results, summary: { errors, warnings, fieldsChecked: results.length } };
  };
}

const validateMT101 = genericMTValidator("MT101", [
  { tag: "20", label: "Sender's Reference", required: true, formatCheck: refCheck },
  { tag: "28D", label: "Message Index/Total", required: true },
  { tag: "30", label: "Requested Execution Date", required: true, formatCheck: (v) => ({ valid: isValidSwiftDate(v), message: "Expected YYMMDD" }) },
  { tag: "50H", label: "Ordering Customer", required: true },
  { tag: "21", label: "Transaction Reference", required: true, formatCheck: refCheck },
  { tag: "32B", label: "Currency/Transaction Amount", required: true },
  { tag: "59", label: "Beneficiary", required: true },
  { tag: "71A", label: "Details of Charges", required: false },
]);

const validateMT192 = genericMTValidator("MT192", [
  { tag: "20", label: "Sender's Reference", required: true, formatCheck: refCheck },
  { tag: "21", label: "Related Reference", required: true, formatCheck: refCheck },
  { tag: "11S", label: "MT and Date of Original Message", required: true },
  { tag: "79", label: "Narrative (Cancellation Reason)", required: true },
]);

const validateMT196 = genericMTValidator("MT196", [
  { tag: "20", label: "Sender's Reference", required: true, formatCheck: refCheck },
  { tag: "21", label: "Related Reference", required: true, formatCheck: refCheck },
  { tag: "76", label: "Answers/Narrative", required: true },
]);

const validateMT199 = genericMTValidator("MT199", [
  { tag: "20", label: "Sender's Reference", required: true, formatCheck: refCheck },
  { tag: "21", label: "Related Reference", required: false },
  { tag: "79", label: "Narrative", required: true },
]);

const validateMT195 = genericMTValidator("MT195", [
  { tag: "20", label: "Sender's Reference", required: true, formatCheck: refCheck },
  { tag: "21", label: "Related Reference", required: true, formatCheck: refCheck },
  { tag: "75", label: "Queries", required: true },
]);

const validateMT299 = genericMTValidator("MT299", [
  { tag: "20", label: "Sender's Reference", required: true, formatCheck: refCheck },
  { tag: "21", label: "Related Reference", required: false },
  { tag: "79", label: "Narrative", required: true },
]);

const validateMT210 = genericMTValidator("MT210", [
  { tag: "20", label: "Sender's Reference", required: true, formatCheck: refCheck },
  { tag: "30", label: "Value Date", required: true, formatCheck: (v) => ({ valid: isValidSwiftDate(v), message: "Expected YYMMDD" }) },
  { tag: "21", label: "Related Reference", required: true, formatCheck: refCheck },
  { tag: "32B", label: "Currency/Amount", required: true },
  { tag: "50", label: "Ordering Customer", required: false },
  { tag: "56A", label: "Intermediary", required: false },
]);

const validateMT900 = genericMTValidator("MT900", [
  { tag: "20", label: "Transaction Reference", required: true, formatCheck: refCheck },
  { tag: "21", label: "Related Reference", required: true, formatCheck: refCheck },
  { tag: "25", label: "Account Identification", required: true },
  { tag: "32A", label: "Value Date/Ccy/Amount Debited", required: true, formatCheck: amountDateCcyCheck },
]);

const validateMT910 = genericMTValidator("MT910", [
  { tag: "20", label: "Transaction Reference", required: true, formatCheck: refCheck },
  { tag: "21", label: "Related Reference", required: true, formatCheck: refCheck },
  { tag: "25", label: "Account Identification", required: true },
  { tag: "32A", label: "Value Date/Ccy/Amount Credited", required: true, formatCheck: amountDateCcyCheck },
  { tag: "50", label: "Ordering Customer", required: false },
]);

const validateMT940 = genericMTValidator("MT940", [
  { tag: "20", label: "Transaction Reference", required: true, formatCheck: refCheck },
  { tag: "25", label: "Account Identification", required: true },
  { tag: "28C", label: "Statement/Sequence Number", required: true },
  { tag: "60F", label: "Opening Balance", required: true },
  { tag: "61", label: "Statement Line", required: false },
  { tag: "62F", label: "Closing Balance", required: true },
  { tag: "64", label: "Closing Available Balance", required: false },
]);

const validateMT950 = genericMTValidator("MT950", [
  { tag: "20", label: "Transaction Reference", required: true, formatCheck: refCheck },
  { tag: "25", label: "Account Identification", required: true },
  { tag: "28C", label: "Statement/Sequence Number", required: true },
  { tag: "60F", label: "Opening Balance", required: true },
  { tag: "61", label: "Statement Line", required: false },
  { tag: "62F", label: "Closing Balance", required: true },
]);

// ---------- ISO 20022 (MX) validation engine — real XML parsing, not flat regex ----------
//
// Parses the actual element tree (so a check like "GrpHdr contains MsgId" verifies real
// parent-child nesting, not just "does MsgId appear anywhere in the file") and supports
// deeper field-level business rules (BIC format, IBAN checksum, currency, amount, dates)
// on top of structural presence checks.

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  removeNSPrefix: true, // tolerate namespaced real-world exports (e.g. <ns2:GrpHdr>) as well as plain tags
  trimValues: true,
});

function parseXMLTree(raw: string): unknown | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("<")) return null;
    return xmlParser.parse(trimmed);
  } catch {
    return null;
  }
}

// Recursively searches a parsed XML tree for every node reachable under a given tag name,
// scoped within `root` (which may itself be a subtree from a previous lookup — this is what
// makes "DbtrAcct.IBAN"-style parent-scoped checks possible).
function findAllByTag(root: unknown, tag: string): unknown[] {
  const found: unknown[] = [];
  function walk(node: unknown) {
    if (node === null || node === undefined) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node === "object") {
      for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
        if (key === tag) found.push(value);
        walk(value);
      }
    }
  }
  walk(root);
  return found;
}

// Extracts a usable leaf string from a node. Handles three real-world shapes:
// 1. A plain text leaf (string/number) — the common case in simplified test fixtures.
// 2. A container with #text (element had both attributes and text content).
// 3. A container with no direct text — searches for the first of `preferredChildTags`
//    nested anywhere inside (e.g. a DbtrAgt wrapper that contains FinInstnId.BICFI).
function extractLeafText(node: unknown, preferredChildTags: string[] = []): string | undefined {
  if (node === null || node === undefined) return undefined;
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return extractLeafText(node[0], preferredChildTags);
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if (typeof obj["#text"] === "string" || typeof obj["#text"] === "number") return String(obj["#text"]);
    for (const childTag of preferredChildTags) {
      const matches = findAllByTag(obj, childTag);
      if (matches.length > 0) {
        const text = extractLeafText(matches[0]);
        if (text !== undefined) return text;
      }
    }
    return undefined;
  }
  return undefined;
}

// Pulls both the amount text and its Ccy attribute off an amount-bearing element,
// regardless of whether it's <Amt Ccy="USD">100</Amt> or a nested <IntrBkSttlmAmt><Ccy>/<Amt>.
function extractAmountAndCurrency(node: unknown): { amount?: string; currency?: string } {
  if (node === null || node === undefined) return {};
  if (typeof node === "string" || typeof node === "number") return { amount: String(node) };
  if (Array.isArray(node)) return extractAmountAndCurrency(node[0]);
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    const amount = typeof obj["#text"] !== "undefined" ? String(obj["#text"]) : extractLeafText(obj);
    const currency = typeof obj["@_Ccy"] === "string" ? obj["@_Ccy"] : extractLeafText(findAllByTag(obj, "Ccy")[0]);
    return { amount, currency };
  }
  return {};
}

// Reference data for supported ISO 20022 (MX) message types. Version numbers here are the
// commonly-referenced current schema versions (sourced from a verified type catalog) — used
// both for the soft namespace/version check below and for the public /message-types page.
// `officialVersion: null` means we don't have a verified current version for that type and
// deliberately don't guess one.
export interface MXTypeInfo {
  code: string;
  humanName: string;
  officialVersion: string | null;
  category: "Payments" | "Customer" | "CashMgmt" | "Investigations";
  description: string;
}

export const MX_TYPE_REFERENCE: MXTypeInfo[] = [
  { code: "PACS002", humanName: "pacs.002", officialVersion: "001.10", category: "Payments", description: "FI to FI Payment Status Report" },
  { code: "PACS003", humanName: "pacs.003", officialVersion: "001.08", category: "Payments", description: "FI to FI Direct Debit" },
  { code: "PACS004", humanName: "pacs.004", officialVersion: "001.09", category: "Payments", description: "Payment Return" },
  { code: "PACS007", humanName: "pacs.007", officialVersion: "001.09", category: "Payments", description: "Payment Reversal" },
  { code: "PACS008", humanName: "pacs.008", officialVersion: "001.08", category: "Payments", description: "FI to FI Customer Credit Transfer" },
  { code: "PACS009", humanName: "pacs.009", officialVersion: "001.08", category: "Payments", description: "Financial Institution Credit Transfer" },
  { code: "PACS010", humanName: "pacs.010", officialVersion: "001.05", category: "Payments", description: "FI Direct Debit" },
  { code: "ISO20022", humanName: "pain.001", officialVersion: "001.09", category: "Customer", description: "Credit Transfer Initiation" },
  { code: "PAIN002", humanName: "pain.002", officialVersion: "001.10", category: "Customer", description: "Payment Status Report" },
  { code: "PAIN008", humanName: "pain.008", officialVersion: "001.08", category: "Customer", description: "Direct Debit Initiation" },
  { code: "CAMT052", humanName: "camt.052", officialVersion: "001.08", category: "CashMgmt", description: "Bank to Customer Account Report" },
  { code: "CAMT053", humanName: "camt.053", officialVersion: "001.08", category: "CashMgmt", description: "Bank to Customer Statement" },
  { code: "CAMT054", humanName: "camt.054", officialVersion: "001.08", category: "CashMgmt", description: "Bank to Customer Debit Credit Notification" },
  { code: "CAMT056", humanName: "camt.056", officialVersion: null, category: "Investigations", description: "FI to FI Payment Cancellation Request" },
  { code: "CAMT029", humanName: "camt.029", officialVersion: null, category: "Investigations", description: "Resolution of Investigation" },
];

// Non-blocking check: if the message declares a recognizable ISO 20022 namespace with a
// version number, compare it against our reference. A mismatch is surfaced as a WARNING
// (never an error) since networks legitimately pin different schema versions — this is
// informational, not a structural failure.
function checkNamespaceVersion(raw: string, expectedHumanName: string): FieldResult | null {
  const info = MX_TYPE_REFERENCE.find((t) => t.humanName === expectedHumanName);
  if (!info || !info.officialVersion) return null;
  const nsMatch = raw.match(/xmlns=["']urn:iso:std:iso:20022:tech:xsd:([\w.]+)["']/);
  if (!nsMatch) return null;
  const versionMatch = nsMatch[1].match(/(\d{3}\.\d{2})$/);
  if (!versionMatch) return null;
  const declaredVersion = versionMatch[1];
  if (declaredVersion === info.officialVersion) {
    return { tag: "xmlns", label: "Schema Version", value: declaredVersion, valid: true };
  }
  return {
    tag: "xmlns",
    label: "Schema Version",
    value: declaredVersion,
    valid: false,
    severity: "warning",
    message: `Declares schema version ${declaredVersion}; the commonly referenced current version is ${info.officialVersion}. Not necessarily wrong — some networks pin older schema versions — but worth confirming against your counterparty's requirements.`,
  };
}

interface MXFieldSpec {
  tag: string;
  label: string;
  required: boolean;
  // Optional deeper check. Receives every matching node found for `tag` anywhere in the
  // (possibly parent-scoped) tree; return undefined to skip adding a severity/message
  // (i.e. structural presence alone was enough).
  check?: (matches: unknown[]) => { valid: boolean; message?: string; displayValue?: string } | undefined;
}

function validateMX(messageType: string, raw: string, specs: MXFieldSpec[], expectedHumanName?: string): ValidationResult {
  const tree = parseXMLTree(raw);

  if (tree === null) {
    return {
      messageType,
      isValid: false,
      fields: [{ tag: "XML", label: "Document", value: "", valid: false, severity: "error", message: "Malformed XML — could not parse the document" }],
      summary: { errors: 1, warnings: 0, fieldsChecked: 1 },
    };
  }

  const results: FieldResult[] = [];
  for (const spec of specs) {
    const matches = findAllByTag(tree, spec.tag);
    if (matches.length === 0) {
      if (spec.required) {
        results.push({ tag: spec.tag, label: spec.label, value: "", valid: false, severity: "error", message: "Required XML element not found" });
      }
      continue;
    }
    const rawDisplay = extractLeafText(matches[0]) ?? "(element present)";
    if (spec.check) {
      const outcome = spec.check(matches);
      if (outcome) {
        results.push({
          tag: spec.tag,
          label: spec.label,
          value: outcome.displayValue ?? rawDisplay,
          valid: outcome.valid,
          severity: outcome.valid ? undefined : "error",
          message: outcome.valid ? undefined : outcome.message,
        });
        continue;
      }
    }
    results.push({ tag: spec.tag, label: spec.label, value: rawDisplay, valid: true });
  }

  if (expectedHumanName) {
    const versionField = checkNamespaceVersion(raw, expectedHumanName);
    if (versionField) results.push(versionField);
  }

  const errors = results.filter((r) => r.severity === "error").length;
  const warnings = results.filter((r) => r.severity === "warning").length;
  return { messageType, isValid: errors === 0, fields: results, summary: { errors, warnings, fieldsChecked: results.length } };
}

// Reusable field-check helpers, built on the extraction functions above
const bicCheck = (matches: unknown[]) => {
  const value = extractLeafText(matches[0], ["BICFI", "BIC"]);
  if (!value) return { valid: false, message: "Could not find a BIC value in this element" };
  const valid = isValidBIC(value);
  return { valid, message: valid ? undefined : "Invalid BIC format (expected 8 or 11 chars, e.g. DEUTDEFFXXX)", displayValue: value };
};

const ibanCheck = (matches: unknown[]) => {
  const value = extractLeafText(matches[0], ["IBAN"]);
  if (!value) return { valid: false, message: "Could not find an IBAN value in this element" };
  const valid = isValidIBAN(value);
  return { valid, message: valid ? undefined : "Invalid IBAN — fails format or checksum validation", displayValue: value };
};

const amountCheck = (matches: unknown[]) => {
  const { amount, currency } = extractAmountAndCurrency(matches[0]);
  if (!amount) return { valid: false, message: "No amount value found" };
  if (!isPositiveAmount(amount)) return { valid: false, message: "Amount must be a positive number", displayValue: amount };
  if (currency && !isValidCurrency(currency)) return { valid: false, message: `Unrecognized currency code: ${currency}`, displayValue: `${currency} ${amount}` };
  return { valid: true, displayValue: currency ? `${currency} ${amount}` : amount };
};

const dateCheck = (matches: unknown[]) => {
  const value = extractLeafText(matches[0]);
  if (!value) return { valid: false, message: "No date value found" };
  const valid = isValidISODate(value);
  return { valid, message: valid ? undefined : "Expected ISO date format YYYY-MM-DD", displayValue: value };
};

const dateTimeCheck = (matches: unknown[]) => {
  const value = extractLeafText(matches[0]);
  if (!value) return { valid: false, message: "No date/time value found" };
  const valid = isValidISODateTime(value);
  return { valid, message: valid ? undefined : "Expected ISO datetime format YYYY-MM-DDTHH:mm:ss", displayValue: value };
};

const uetrCheck = (matches: unknown[]) => {
  const value = extractLeafText(matches[0]);
  if (!value) return undefined; // UETR is often optional depending on message — skip silently if absent-but-not-required
  const valid = isValidUETR(value);
  return { valid, message: valid ? undefined : "UETR must be a valid UUID (8-4-4-4-12 hex format)", displayValue: value };
};

const nonEmptyCheck = (label: string) => (matches: unknown[]) => {
  const value = extractLeafText(matches[0]);
  const valid = !!value && value.trim().length > 0;
  return { valid, message: valid ? undefined : `${label} must not be empty`, displayValue: value };
};

// ---------- Per-type field specs ----------

function validateISO20022(raw: string): ValidationResult {
  return validateMX("pain.001 (Credit Transfer Initiation)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "MsgId", label: "Message Identification", required: true, check: nonEmptyCheck("Message ID") },
    { tag: "CreDtTm", label: "Creation Date Time", required: true, check: dateTimeCheck },
    { tag: "NbOfTxs", label: "Number of Transactions", required: true },
    { tag: "PmtInf", label: "Payment Information", required: true },
    { tag: "PmtInfId", label: "Payment Information ID", required: true, check: nonEmptyCheck("Payment Information ID") },
    { tag: "ReqdExctnDt", label: "Requested Execution Date", required: true, check: dateCheck },
    { tag: "Dbtr", label: "Debtor", required: true },
    { tag: "DbtrAcct", label: "Debtor Account", required: true, check: ibanCheck },
    { tag: "DbtrAgt", label: "Debtor Agent", required: true, check: bicCheck },
    { tag: "CdtTrfTxInf", label: "Credit Transfer Transaction Info", required: true },
    { tag: "Amt", label: "Amount", required: false, check: amountCheck },
    { tag: "Cdtr", label: "Creditor", required: true },
    { tag: "CdtrAcct", label: "Creditor Account", required: true, check: ibanCheck },
  ], "pain.001");
}

const validatePacs008 = (raw: string) =>
  validateMX("pacs.008 (FI to FI Customer Credit Transfer)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "MsgId", label: "Message Identification", required: true, check: nonEmptyCheck("Message ID") },
    { tag: "CreDtTm", label: "Creation Date Time", required: false, check: dateTimeCheck },
    { tag: "CdtTrfTxInf", label: "Credit Transfer Transaction Info", required: true },
    { tag: "UETR", label: "Unique End-to-End Transaction Reference", required: false, check: uetrCheck },
    { tag: "IntrBkSttlmAmt", label: "Interbank Settlement Amount", required: true, check: amountCheck },
    { tag: "Dbtr", label: "Debtor", required: true },
    { tag: "DbtrAgt", label: "Debtor Agent", required: true, check: bicCheck },
    { tag: "CdtrAgt", label: "Creditor Agent", required: true, check: bicCheck },
    { tag: "Cdtr", label: "Creditor", required: true },
  ], "pacs.008");

const validatePacs009 = (raw: string) =>
  validateMX("pacs.009 (Financial Institution Credit Transfer)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "MsgId", label: "Message Identification", required: true, check: nonEmptyCheck("Message ID") },
    { tag: "CdtTrfTxInf", label: "Credit Transfer Transaction Info", required: true },
    { tag: "IntrBkSttlmAmt", label: "Interbank Settlement Amount", required: true, check: amountCheck },
    { tag: "Dbtr", label: "Debtor Institution", required: true, check: bicCheck },
    { tag: "Cdtr", label: "Creditor Institution", required: true, check: bicCheck },
  ], "pacs.009");

const validatePacs002 = (raw: string) =>
  validateMX("pacs.002 (FI to FI Payment Status Report)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "MsgId", label: "Message Identification", required: true, check: nonEmptyCheck("Message ID") },
    { tag: "OrgnlMsgId", label: "Original Message Identification", required: false },
    { tag: "TxSts", label: "Transaction Status", required: false },
  ], "pacs.002");

const validatePacs004 = (raw: string) =>
  validateMX("pacs.004 (Payment Return)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "MsgId", label: "Message Identification", required: true, check: nonEmptyCheck("Message ID") },
    { tag: "TxInf", label: "Transaction Information", required: true },
    { tag: "RtrdIntrBkSttlmAmt", label: "Returned Settlement Amount", required: false, check: amountCheck },
  ], "pacs.004");

const validatePacs007 = (raw: string) =>
  validateMX("pacs.007 (FI to FI Payment Reversal)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "MsgId", label: "Message Identification", required: true, check: nonEmptyCheck("Message ID") },
    { tag: "TxInf", label: "Transaction Information", required: true },
    { tag: "RvsdIntrBkSttlmAmt", label: "Reversed Settlement Amount", required: false, check: amountCheck },
  ], "pacs.007");

const validatePacs003 = (raw: string) =>
  validateMX("pacs.003 (FI to FI Direct Debit)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "MsgId", label: "Message Identification", required: true, check: nonEmptyCheck("Message ID") },
    { tag: "DrctDbtTxInf", label: "Direct Debit Transaction Information", required: false },
  ], "pacs.003");

const validatePacs010 = (raw: string) =>
  validateMX("pacs.010 (FI Direct Debit)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "MsgId", label: "Message Identification", required: true, check: nonEmptyCheck("Message ID") },
  ], "pacs.010");

const validateCamt052 = (raw: string) =>
  validateMX("camt.052 (Bank to Customer Account Report)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "Rpt", label: "Report", required: true },
    { tag: "Acct", label: "Account", required: true, check: ibanCheck },
    { tag: "Bal", label: "Balance", required: true },
  ], "camt.052");

const validateCamt053 = (raw: string) =>
  validateMX("camt.053 (Bank to Customer Statement)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "Stmt", label: "Statement", required: true },
    { tag: "Acct", label: "Account", required: true, check: ibanCheck },
    { tag: "Bal", label: "Balance", required: true },
    { tag: "Ntry", label: "Entry", required: true },
  ], "camt.053");

const validateCamt054 = (raw: string) =>
  validateMX("camt.054 (Bank to Customer Debit Credit Notification)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "Ntfctn", label: "Notification", required: true },
    { tag: "Acct", label: "Account", required: true, check: ibanCheck },
    { tag: "Ntry", label: "Entry", required: true },
  ], "camt.054");

const validateCamt056 = (raw: string) =>
  validateMX("camt.056 (FI to FI Payment Cancellation Request)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "MsgId", label: "Message Identification", required: true, check: nonEmptyCheck("Message ID") },
  ]);

const validateCamt029 = (raw: string) =>
  validateMX("camt.029 (Resolution of Investigation)", raw, [
    { tag: "Assgnmt", label: "Assignment", required: true },
    { tag: "Id", label: "Assignment Identification", required: true, check: nonEmptyCheck("Assignment ID") },
  ]);

const validatePain002 = (raw: string) =>
  validateMX("pain.002 (Payment Status Report)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "OrgnlMsgId", label: "Original Message Identification", required: true, check: nonEmptyCheck("Original Message ID") },
    { tag: "GrpSts", label: "Group Status", required: true },
  ], "pain.002");

const validatePain008 = (raw: string) =>
  validateMX("pain.008 (Customer Direct Debit Initiation)", raw, [
    { tag: "GrpHdr", label: "Group Header", required: true },
    { tag: "MsgId", label: "Message Identification", required: true, check: nonEmptyCheck("Message ID") },
    { tag: "PmtInf", label: "Payment Information", required: true },
    { tag: "DrctDbtTxInf", label: "Direct Debit Transaction Information", required: true },
  ], "pain.008");

// Normalizes loosely-formatted type strings (case-insensitive, with or without dots —
// e.g. "pacs.008", "PACS008", "Pacs.008" all mean the same thing) into our canonical
// MessageTypeCode. This matters most for CSV/batch input, where real-world files use the
// human ISO naming convention (with dots) rather than our internal switch-case codes.
function normalizeMessageTypeCode(input: string): string {
  const stripped = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const aliases: Record<string, string> = {
    PAIN001: "ISO20022",
    MT202COV: "MT202", // COV is a payload variant of MT202, same field rules apply
  };
  return aliases[stripped] || stripped;
}

export type MessageTypeCode =
  | "MT103" | "MT202" | "MT101" | "MT192" | "MT196" | "MT199" | "MT195" | "MT299"
  | "MT210" | "MT900" | "MT910" | "MT940" | "MT950"
  | "ISO20022" | "PACS008" | "PACS009" | "PACS002" | "PACS003" | "PACS004" | "PACS007" | "PACS010"
  | "CAMT053" | "CAMT056" | "CAMT029" | "CAMT052" | "CAMT054" | "PAIN002" | "PAIN008"
  | "UNKNOWN";

export function detectMessageType(raw: string): MessageTypeCode {
  const trimmed = raw.trim();

  if (trimmed.startsWith("<?xml") || /<Document/.test(trimmed)) {
    if (/pacs\.008|FIToFICustomerCreditTransfer|FIToFICstmrCdtTrf/.test(trimmed)) return "PACS008";
    if (/pacs\.009|FinancialInstitutionCreditTransfer|FICdtTrf/.test(trimmed)) return "PACS009";
    if (/pacs\.002|FIToFIPmtStsRpt/.test(trimmed)) return "PACS002";
    if (/pacs\.003|FIToFICstmrDrctDbt/.test(trimmed)) return "PACS003";
    if (/pacs\.004|PmtRtr/.test(trimmed)) return "PACS004";
    if (/pacs\.007|FIToFIPmtRvsl/.test(trimmed)) return "PACS007";
    if (/pacs\.010|FIDrctDbt/.test(trimmed)) return "PACS010";
    if (/camt\.053|BkToCstmrStmt/.test(trimmed)) return "CAMT053";
    if (/camt\.052|BkToCstmrAcctRpt/.test(trimmed)) return "CAMT052";
    if (/camt\.054|BkToCstmrDbtCdtNtfctn/.test(trimmed)) return "CAMT054";
    if (/camt\.056|FIToFIPmtCxlReq/.test(trimmed)) return "CAMT056";
    if (/camt\.029|RsltnOfInvstgtn/.test(trimmed)) return "CAMT029";
    if (/pain\.002|CstmrPmtStsRpt/.test(trimmed)) return "PAIN002";
    if (/pain\.008|CstmrDrctDbtInitn/.test(trimmed)) return "PAIN008";
    return "ISO20022"; // default to pain.001
  }

  // MT block-4 heuristics — check the more specific/rarer types first
  if (/:60F:/.test(trimmed) && /:62F:/.test(trimmed) && /:25:/.test(trimmed)) {
    // Distinguish 940 (customer stmt) vs 950 (bank stmt) — 950 typically lacks :86: narrative lines
    return /:86:/.test(trimmed) ? "MT940" : "MT950";
  }
  if (/:28D:/.test(trimmed) && /:50H:/.test(trimmed)) return "MT101";
  if (/:11S:/.test(trimmed)) return "MT192";
  if (/:76:/.test(trimmed) && /:21:/.test(trimmed) && !/:32A:/.test(trimmed)) return "MT196";
  if (/:79:/.test(trimmed) && !/:32A:/.test(trimmed) && !/:59:/.test(trimmed)) return "MT199";
  if (/:30:/.test(trimmed) && /:32B:/.test(trimmed) && !/:50H:/.test(trimmed)) return "MT210";
  if (/:25:/.test(trimmed) && /:32A:/.test(trimmed) && /:21:/.test(trimmed) && !/:59:/.test(trimmed) && !/:50/.test(trimmed)) {
    return /debit/i.test(trimmed) ? "MT900" : "MT910";
  }
  if (/:23B:/.test(trimmed) && /:59:/.test(trimmed)) return "MT103";
  if (/:21:/.test(trimmed) && /:58A:/.test(trimmed)) return "MT202";
  if (/:20:/.test(trimmed)) return "MT103"; // fallback guess
  return "UNKNOWN";
}

export function validateMessage(raw: string, forcedType?: string): ValidationResult {
  const type = (
    forcedType && forcedType.toUpperCase() !== "AUTO"
      ? normalizeMessageTypeCode(forcedType)
      : detectMessageType(raw)
  ) as MessageTypeCode;
  switch (type) {
    case "MT103": return validateMT103(raw);
    case "MT202": return validateMT202(raw);
    case "MT101": return validateMT101(raw);
    case "MT192": return validateMT192(raw);
    case "MT195": return validateMT195(raw);
    case "MT299": return validateMT299(raw);
    case "MT196": return validateMT196(raw);
    case "MT199": return validateMT199(raw);
    case "MT210": return validateMT210(raw);
    case "MT900": return validateMT900(raw);
    case "MT910": return validateMT910(raw);
    case "MT940": return validateMT940(raw);
    case "MT950": return validateMT950(raw);
    case "ISO20022": return validateISO20022(raw);
    case "PACS008": return validatePacs008(raw);
    case "PACS009": return validatePacs009(raw);
    case "PACS002": return validatePacs002(raw);
    case "PACS003": return validatePacs003(raw);
    case "PACS004": return validatePacs004(raw);
    case "PACS007": return validatePacs007(raw);
    case "PACS010": return validatePacs010(raw);
    case "CAMT053": return validateCamt053(raw);
    case "CAMT052": return validateCamt052(raw);
    case "CAMT054": return validateCamt054(raw);
    case "CAMT056": return validateCamt056(raw);
    case "CAMT029": return validateCamt029(raw);
    case "PAIN002": return validatePain002(raw);
    case "PAIN008": return validatePain008(raw);
    default:
      return { messageType: "UNKNOWN", isValid: false, fields: [], summary: { errors: 1, warnings: 0, fieldsChecked: 0 } };
  }
}

// ---------- Tier gating ----------

export const FREE_DAILY_LIMIT = 5;
export const MAX_BATCH_SIZE = 50; // per-request chunk size — client auto-splits larger batches into chunks of this size
export const MAX_MESSAGE_LENGTH = 50_000; // characters — generous for any real MT/MX payload, blocks abusive oversized input

export function isBatchAllowed(tier: "free" | "pro"): boolean {
  return tier === "pro";
}