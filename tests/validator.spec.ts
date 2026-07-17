import { test, expect } from "@playwright/test";
import { ValidatorPage } from "./pages/ValidatorPage";
import { CASES } from "./fixtures/messages";

for (const { type, valid, invalid } of CASES) {
  test(`${type} — valid message passes`, async ({ page }) => {
    const v = new ValidatorPage(page);
    await v.run(type, valid);
    expect(await v.isValid()).toBe(true);
  });

  test(`${type} — invalid message fails`, async ({ page }) => {
    const v = new ValidatorPage(page);
    await v.run(type, invalid);
    expect(await v.isValid()).toBe(false);
  });
}
