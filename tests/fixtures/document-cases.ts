// Cases derived from the uploaded SWIFT MT / ISO 20022 sample document.
// MT_CASES: precise pass/fail predictions against our validator's own rules (hard-asserted).
// ISO_SAMPLES: run + report actual outcome — several of these are minimal excerpts from the
// document that don't include every field our stricter mandatory-field rules require, so we
// log the real result instead of assuming the document's implied "valid"/"invalid" label holds.

const baseMT103 = (overrideLine: string, targetTag: string) => {
  const lines: Record<string, string> = {
    "20": ":20:REF123456789",
    "23B": ":23B:CRED",
    "32A": ":32A:260713USD1000,00",
    "50K": ":50K:/123456789\nJOHN SMITH\nNEW YORK US",
    "59": ":59:/987654321\nJANE DOE\nLONDON GB",
    "70": ":70:PAYMENT",
    "71A": ":71A:SHA",
  };
  if (targetTag === "REMOVE_20") delete lines["20"];
  else lines[targetTag] = overrideLine;
  return `{1:F01BOFAUS3NAXXX0000000000}\n{2:I103CHASUS33XXXXN}\n{4:\n${Object.values(lines).join("\n")}\n-}`;
};

export const MT_CASES: { label: string; type: string; message: string; expectedValid: boolean }[] = [
  { label: "Valid MT103", type: "MT103", message: baseMT103("", ""), expectedValid: true },
  { label: "Invalid MT103 — missing :20:", type: "MT103", message: baseMT103("", "REMOVE_20"), expectedValid: false },
  { label: "Invalid MT103 — invalid currency (ABC)", type: "MT103", message: baseMT103(":32A:260713ABC1000,00", "32A"), expectedValid: false },
  { label: "Invalid MT103 — negative amount", type: "MT103", message: baseMT103(":32A:260713USD-1000,00", "32A"), expectedValid: false },
  { label: "Invalid MT103 — invalid date (month 13)", type: "MT103", message: baseMT103(":32A:991332USD1000,00", "32A"), expectedValid: false },
  { label: "Invalid MT103 — invalid BIC in :57A:", type: "MT103", message: baseMT103(":57A:INVALID123", "57A") + "", expectedValid: false },

  {
    label: "Valid MT202",
    type: "MT202",
    message: "{1:F01BOFAUS3NAXXX0000000000}\n{2:I202CHASUS33XXXXN}\n{4:\n:20:REF202001\n:21:RELATED001\n:32A:260713USD50000,00\n:52A:BOFAUS3NXXX\n:58A:CHASUS33XXX\n-}",
    expectedValid: true,
  },
  {
    label: "Valid MT202 COV (with intermediary)",
    type: "MT202",
    message: "{1:F01BOFAUS3NAXXX0000000000}\n{2:I202CHASUS33XXXXN}\n{4:\n:20:COV001\n:21:MT103001\n:32A:260713USD10000,00\n:52A:BOFAUS3NXXX\n:56A:CITIUS33XXX\n:58A:CHASUS33XXX\n-}",
    expectedValid: true,
  },
  {
    label: "Valid MT199 (free format)",
    type: "MT199",
    message: "{1:F01BOFAUS3NAXXX0000000000}\n{2:I199CHASUS33XXXXN}\n{4:\n:20:FREE001\n:79:PLEASE CONFIRM PAYMENT\n-}",
    expectedValid: true,
  },
  {
    label: "Valid MT192 (cancellation request)",
    type: "MT192",
    message: "{1:F01BOFAUS3NAXXX0000000000}\n{2:I192CHASUS33XXXXN}\n{4:\n:20:CANCEL001\n:21:REF123456\n:11S:103\n260713\n:79:PLEASE CANCEL\n-}",
    expectedValid: true,
  },
  {
    label: "Valid MT900 (debit confirmation)",
    type: "MT900",
    message: "{1:F01BOFAUS3NAXXX0000000000}\n{2:I900CHASUS33XXXXN}\n{4:\n:20:DEBIT001\n:21:REF123456\n:25:123456789\n:32A:260713USD1000,00\n-}",
    expectedValid: true,
  },
  {
    label: "Valid MT910 (credit confirmation)",
    type: "MT910",
    message: "{1:F01BOFAUS3NAXXX0000000000}\n{2:I910CHASUS33XXXXN}\n{4:\n:20:CREDIT001\n:21:REF123456\n:25:123456789\n:32A:260713USD1000,00\n-}",
    expectedValid: true,
  },
  {
    label: "Valid MT940 (customer statement)",
    type: "MT940",
    message: "{1:F01BOFAUS3NAXXX0000000000}\n{2:I940CHASUS33XXXXN}\n{4:\n:20:STATEMENT001\n:25:123456789\n:28C:00001/001\n:60F:C260712USD10000,00\n:61:260713D500,00NTRFREF001\n:62F:C260713USD9500,00\n-}",
    expectedValid: true,
  },
];

export const ISO_SAMPLES: { label: string; type: string; message: string }[] = [
  {
    label: "pacs.008 (document sample, no Dbtr/Cdtr parties)",
    type: "PACS008",
    message: `<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.14"><FIToFICstmrCdtTrf><GrpHdr><MsgId>MSG001</MsgId><CreDtTm>2026-07-13T10:00:00Z</CreDtTm><NbOfTxs>1</NbOfTxs><CtrlSum>1000.00</CtrlSum></GrpHdr><CdtTrfTxInf><PmtId><InstrId>INST001</InstrId><TxId>TX001</TxId><UETR>123e4567-e89b-12d3-a456-426614174000</UETR></PmtId><IntrBkSttlmAmt Ccy="USD">1000.00</IntrBkSttlmAmt></CdtTrfTxInf></FIToFICstmrCdtTrf></Document>`,
  },
  {
    label: "pacs.009 (document sample, minimal)",
    type: "PACS009",
    message: `<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.009.001.10"><FICdtTrf><GrpHdr><MsgId>MSG009</MsgId><CreDtTm>2026-07-13T10:00:00Z</CreDtTm></GrpHdr></FICdtTrf></Document>`,
  },
  {
    label: "pacs.002 (payment status report)",
    type: "PACS002",
    message: `<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.002.001.12"><FIToFIPmtStsRpt><GrpHdr><MsgId>STS001</MsgId></GrpHdr></FIToFIPmtStsRpt></Document>`,
  },
  {
    label: "camt.056 (cancellation request)",
    type: "CAMT056",
    message: `<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.056.001.11"><FIToFIPmtCxlReq><GrpHdr><MsgId>CXL001</MsgId></GrpHdr></FIToFIPmtCxlReq></Document>`,
  },
  {
    label: "camt.029 (resolution of investigation)",
    type: "CAMT029",
    message: `<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.029.001.11"><RsltnOfInvstgtn><Assgnmt><Id>RES001</Id></Assgnmt></RsltnOfInvstgtn></Document>`,
  },
  { label: "Negative — missing namespace / incomplete Document", type: "AUTO", message: `<Document>` },
  { label: "Negative — wrong namespace only", type: "AUTO", message: `<Document xmlns="wrongnamespace">` },
  { label: "Negative — bare duplicate MsgId, no envelope", type: "AUTO", message: `<MsgId>ABC</MsgId>\n<MsgId>XYZ</MsgId>` },
  { label: "Negative — missing closing tag fragment", type: "AUTO", message: `<GrpHdr>` },
  { label: "Negative — bare invalid currency fragment", type: "AUTO", message: `<IntrBkSttlmAmt Ccy="AAA">100</IntrBkSttlmAmt>` },
  { label: "Negative — bare invalid UUID fragment", type: "AUTO", message: `<UETR>12345</UETR>` },
  { label: "Negative — bare negative amount fragment", type: "AUTO", message: `<IntrBkSttlmAmt Ccy="USD">-100</IntrBkSttlmAmt>` },
  { label: "Negative — bare invalid date fragment", type: "AUTO", message: `<CreDtTm>2026-99-99T25:99:99</CreDtTm>` },
  { label: "Negative — empty mandatory field fragment", type: "AUTO", message: `<MsgId></MsgId>` },
  { label: "Negative — missing transaction fragment", type: "AUTO", message: `<CdtTrfTxInf/>` },
];
