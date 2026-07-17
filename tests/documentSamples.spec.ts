import { test, expect } from "@playwright/test";
import { ValidatorPage } from "./pages/ValidatorPage";
import { MT_CASES, ISO_SAMPLES } from "./fixtures/document-cases";

test.describe("Document MT cases (hard assertions)", () => {
  for (const { label, type, message, expectedValid } of MT_CASES) {
    test(label, async ({ page }) => {
      const v = new ValidatorPage(page);
      await v.run(type, message);
      expect(await v.isValid()).toBe(expectedValid);
    });
  }
});

test.describe("Document ISO 20022 samples (report actual outcome)", () => {
  for (const { label, type, message } of ISO_SAMPLES) {
    test(label, async ({ page }) => {
      const v = new ValidatorPage(page);
      await v.run(type, message);
      const valid = await v.isValid();
      await test.info().attach(label, { body: `Result: ${valid ? "VALID" : "INVALID"}`, contentType: "text/plain" });
      // No hard assertion — several of these are intentionally minimal/malformed excerpts
      // from the source document. This test exists to surface the *actual* outcome for review.
    });
  }
});
