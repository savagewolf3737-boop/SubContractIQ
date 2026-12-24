import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript module shared with the page generator
import { termsHtml, privacyHtml } from "../../scripts/legal.mjs";

const op = { name: "Test Trader Ltd", address: "1 Test Street, Testville", email: "hello@example.test" };

describe("draft legal pages", () => {
  const terms: string = termsHtml(op);
  const privacy: string = privacyHtml(op);

  it("name the operator and leave no placeholders", () => {
    for (const html of [terms, privacy]) {
      expect(html).toContain("Test Trader Ltd");
      expect(html).toContain("1 Test Street, Testville");
      expect(html).not.toMatch(/\[[^\]]*\]|TODO|lorem|to be added/i);
    }
  });

  it("state the product limits and the price", () => {
    expect(terms).toContain("does not check, verify or validate");
    expect(terms).toContain("&pound;29");
    expect(terms).toContain("Cancelling and refunds");
  });

  it("make no certification, guarantee or UK-only claims", () => {
    const forbidden = /\b(ISO ?27001|SOC ?2|certified by|GDPR[- ]compliant|fully compliant|100% secure|bank-grade|military-grade|UK[- ]only)/i;
    expect(forbidden.test(terms + privacy)).toBe(false);
    expect(privacy).toContain("not yet had an independent security review");
  });

  it("escape the operator details", () => {
    const html: string = termsHtml({ ...op, name: "A <b>&</b> B" });
    expect(html).toContain("A &lt;b&gt;&amp;&lt;/b&gt; B");
  });
});
