import { Page, expect } from "@playwright/test";

export class ValidatorPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto("/validate");
  }

  async selectType(type: string) {
    await this.page.selectOption("select", type);
  }

  async enterMessage(text: string) {
    await this.page.fill("textarea", text);
  }

  async validate() {
    await this.page.getByRole("button", { name: /Validate message/i }).click();
    await expect(this.page.getByText(/PASS|FAIL|error/i).first()).toBeVisible({ timeout: 10_000 });
  }

  async run(type: string, message: string) {
    await this.goto();
    await this.selectType(type);
    await this.enterMessage(message);
    await this.validate();
  }

  statusBadge() {
    return this.page.getByText(/^VALID$|error(s)?$/i).first();
  }

  async isValid(): Promise<boolean> {
    return (await this.statusBadge().textContent())?.trim().toUpperCase() === "VALID";
  }

  failedFields() {
    return this.page.getByText("FAIL");
  }
}
