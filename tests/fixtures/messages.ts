export const CASES: { type: string; valid: string; invalid: string }[] = [
  {
    type: "MT103",
    valid: ":20:FT26011300472\n:23B:CRED\n:32A:260113USD10000,00\n:50K:/GB29NWBK60161331926819\nJ PATEL\n:59:/DE89370400440532013000\nA MUELLER\n:71A:SHA",
    invalid: ":20:FT26011300472\n:23B:CRED\n:32A:BADDATE\n:50K:/GB29NWBK60161331926819\nJ PATEL\n:59:/DE89370400440532013000\nA MUELLER\n:71A:XXX",
  },
  {
    type: "MT101",
    valid: ":20:REQ0001\n:28D:1/1\n:30:260113\n:50H:/GB29NWBK60161331926819\nJ PATEL\n:21:TX0001\n:32B:USD5000,00\n:59:/DE89370400440532013000\nBENEF",
    invalid: ":20:REQ0001\n:28D:1/1\n:30:BADDATE\n:21:TX0001\n:32B:USD5000,00",
  },
  {
    type: "MT202",
    valid: ":20:TRN0001\n:21:REL0001\n:32A:260113USD25000,00\n:58A:DEUTDEFFXXX",
    invalid: ":20:TRN0001\n:32A:260113USD25000,00",
  },
  {
    type: "MT210",
    valid: ":20:NRC0001\n:30:260113\n:21:REL0001\n:32B:USD1000,00",
    invalid: ":20:NRC0001\n:21:REL0001",
  },
  {
    type: "MT900",
    valid: ":20:CNF0001\n:21:REL0001\n:25:1234567890\n:32A:260113USD500,00",
    invalid: ":20:CNF0001\n:21:REL0001\n:32A:BADDATE",
  },
  {
    type: "MT910",
    valid: ":20:CNF0002\n:21:REL0002\n:25:1234567890\n:32A:260113USD750,00",
    invalid: ":20:CNF0002\n:25:1234567890",
  },
  {
    type: "MT192",
    valid: ":20:CAN0001\n:21:REL0001\n:11S:103\n260113\n:79:PLEASE CANCEL PAYMENT",
    invalid: ":20:CAN0001\n:79:PLEASE CANCEL PAYMENT",
  },
  {
    type: "MT196",
    valid: ":20:ANS0001\n:21:REL0001\n:76:CONFIRMED AS REQUESTED",
    invalid: ":20:ANS0001\n:21:REL0001",
  },
  {
    type: "MT199",
    valid: ":20:FREE0001\n:79:GENERAL QUERY REGARDING PAYMENT STATUS",
    invalid: ":20:FREE0001",
  },
  {
    type: "MT940",
    valid: ":20:STMT0001\n:25:1234567890\n:28C:1/1\n:60F:C260113USD10000,00\n:61:2601130113D500,00NTRF\n:62F:C260113USD9500,00",
    invalid: ":20:STMT0001\n:25:1234567890\n:28C:1/1",
  },
  {
    type: "MT950",
    valid: ":20:STMT0002\n:25:1234567890\n:28C:1/1\n:60F:C260113USD10000,00\n:62F:C260113USD9500,00",
    invalid: ":20:STMT0002\n:25:1234567890",
  },
  {
    type: "ISO20022",
    valid: `<?xml version="1.0"?><Document><GrpHdr><MsgId>MSG1</MsgId><CreDtTm>2026-01-13T10:00:00</CreDtTm><NbOfTxs>1</NbOfTxs></GrpHdr><PmtInf><PmtInfId>PMT1</PmtInfId><ReqdExctnDt>2026-01-13</ReqdExctnDt><Dbtr>J PATEL</Dbtr><DbtrAcct>GB29NWBK60161331926819</DbtrAcct><DbtrAgt>NWBKGB2L</DbtrAgt><CdtTrfTxInf><Cdtr>A MUELLER</Cdtr><CdtrAcct>DE89370400440532013000</CdtrAcct></CdtTrfTxInf></PmtInf></Document>`,
    invalid: `<?xml version="1.0"?><Document><GrpHdr><MsgId>MSG1</MsgId></GrpHdr></Document>`,
  },
  {
    type: "PACS008",
    valid: `<?xml version="1.0"?><Document><FIToFICstmrCdtTrf><GrpHdr><MsgId>MSG2</MsgId></GrpHdr><CdtTrfTxInf><IntrBkSttlmAmt>1000</IntrBkSttlmAmt><Dbtr>A</Dbtr><DbtrAgt>B</DbtrAgt><CdtrAgt>C</CdtrAgt><Cdtr>D</Cdtr></CdtTrfTxInf></FIToFICstmrCdtTrf></Document>`,
    invalid: `<?xml version="1.0"?><Document><FIToFICstmrCdtTrf><GrpHdr><MsgId>MSG2</MsgId></GrpHdr></FIToFICstmrCdtTrf></Document>`,
  },
  {
    type: "PACS009",
    valid: `<?xml version="1.0"?><Document><FinancialInstitutionCreditTransfer><GrpHdr><MsgId>MSG3</MsgId></GrpHdr><CdtTrfTxInf><IntrBkSttlmAmt>2000</IntrBkSttlmAmt><Dbtr>A</Dbtr><Cdtr>B</Cdtr></CdtTrfTxInf></FinancialInstitutionCreditTransfer></Document>`,
    invalid: `<?xml version="1.0"?><Document><FinancialInstitutionCreditTransfer><GrpHdr><MsgId>MSG3</MsgId></GrpHdr></FinancialInstitutionCreditTransfer></Document>`,
  },
  {
    type: "CAMT053",
    valid: `<?xml version="1.0"?><Document><BkToCstmrStmt><GrpHdr><MsgId>MSG4</MsgId></GrpHdr><Stmt><Acct>ACC1</Acct><Bal>1000</Bal><Ntry>ENTRY1</Ntry></Stmt></BkToCstmrStmt></Document>`,
    invalid: `<?xml version="1.0"?><Document><BkToCstmrStmt><GrpHdr><MsgId>MSG4</MsgId></GrpHdr></BkToCstmrStmt></Document>`,
  },
  {
    type: "PAIN002",
    valid: `<?xml version="1.0"?><Document><CstmrPmtStsRpt><GrpHdr><MsgId>MSG5</MsgId></GrpHdr><OrgnlMsgId>ORIG1</OrgnlMsgId><GrpSts>ACCP</GrpSts></CstmrPmtStsRpt></Document>`,
    invalid: `<?xml version="1.0"?><Document><CstmrPmtStsRpt><GrpHdr><MsgId>MSG5</MsgId></GrpHdr></CstmrPmtStsRpt></Document>`,
  },
];
