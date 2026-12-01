import { test } from "node:test";
import assert from "node:assert/strict";
import {
  offerResponseOptions,
  isValidResponseOption,
  optionForStatus,
  isValidSignature,
  OFFER_STATUS_FOR_OPTION,
  formatNzd,
} from "./offers";

test("domestic students get four options, international three", () => {
  assert.deepEqual(
    offerResponseOptions("DOMESTIC", 2027).map((o) => o.value),
    ["ACCEPT", "DECLINE", "RECONSIDER", "REAPPLY"]
  );
  assert.deepEqual(offerResponseOptions("INTERNATIONAL", 2027).map((o) => o.value), ["ACCEPT", "DECLINE", "REAPPLY"]);
});

test("option text uses the academic year and the year after", () => {
  const [accept, , reconsider, reapply] = offerResponseOptions("DOMESTIC", 2027);
  assert.match(accept.label, /2027 academic year/);
  assert.match(reconsider.label, /re-considered for 2027 enrolment/);
  assert.match(reapply.label, /re-apply for the 2028 academic year/);
});

test("international students can't pick the reconsider option", () => {
  assert.equal(isValidResponseOption("INTERNATIONAL", "RECONSIDER"), false);
  assert.equal(isValidResponseOption("DOMESTIC", "RECONSIDER"), true);
  assert.equal(isValidResponseOption("DOMESTIC", "BOGUS"), false);
});

test("each option maps to the status shown on the Offer tab", () => {
  assert.equal(OFFER_STATUS_FOR_OPTION.ACCEPT, "ACCEPTED");
  assert.equal(OFFER_STATUS_FOR_OPTION.DECLINE, "DECLINED");
  assert.equal(OFFER_STATUS_FOR_OPTION.RECONSIDER, "DEFERRED");
  assert.equal(OFFER_STATUS_FOR_OPTION.REAPPLY, "SOFT_DECLINED");
  assert.equal(optionForStatus("DEFERRED"), "RECONSIDER");
  assert.equal(optionForStatus("PENDING"), null);
});

test("signature must be a PNG data URL within the size cap", () => {
  assert.equal(isValidSignature("data:image/png;base64,iVBORw0KGgo="), true);
  assert.equal(isValidSignature("data:image/svg+xml;base64,PHN2Zz4="), false);
  assert.equal(isValidSignature("javascript:alert(1)"), false);
  assert.equal(isValidSignature("data:image/png;base64," + "A".repeat(600_000)), false);
  assert.equal(isValidSignature(null), false);
});

test("deposit amounts format as NZD", () => {
  assert.equal(formatNzd(1000), "NZD $1,000");
  assert.equal(formatNzd(500), "NZD $500");
});

test("payment link must be https; blank clears it", async () => {
  const { parsePaymentLink } = await import("./offers");
  assert.equal(parsePaymentLink("https://pay.example.com/nzcc"), "https://pay.example.com/nzcc");
  assert.equal(parsePaymentLink("  "), null);
  assert.equal(parsePaymentLink("http://pay.example.com"), undefined);
  assert.equal(parsePaymentLink("javascript:alert(1)"), undefined);
  assert.equal(parsePaymentLink(42), undefined);
});

test("wire reference is the student's first and last name", async () => {
  const { wireReference } = await import("./offers");
  assert.equal(wireReference("Aroha", "Ngata"), "Aroha Ngata");
  assert.equal(wireReference(" Mei ", " Lin  Chen "), "Mei Lin Chen");
});
