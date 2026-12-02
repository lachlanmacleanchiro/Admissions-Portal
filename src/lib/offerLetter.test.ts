import { test } from "node:test";
import assert from "node:assert/strict";
import { renderMarkdown } from "./markdown";
import { DEFAULT_OFFER_LETTER, OFFER_LETTER_SAMPLE_VALUES, fillOfferLetter, offerConditionsMarkdown } from "./offerLetter";

test("markdown renders uploaded and https images, with optional width", () => {
  const html = renderMarkdown("![Logo|200](/api/template-images/abc-123.png)\n\n![Remote](https://example.com/a.png)");
  assert.match(html, /<img src="\/api\/template-images\/abc-123\.png" alt="Logo" width="200"/);
  assert.match(html, /<img src="https:\/\/example\.com\/a\.png" alt="Remote"/);
});

test("markdown makes uploaded image paths absolute for emails", () => {
  const html = renderMarkdown("![Logo](/api/template-images/abc.png)", { absoluteBase: "https://portal.example.com/" });
  assert.match(html, /src="https:\/\/portal\.example\.com\/api\/template-images\/abc\.png"/);
});

test("markdown refuses unsafe image sources", () => {
  for (const src of ["javascript:alert(1)", "http://example.com/a.png", "/api/files/secret.pdf", "/api/template-images/../x"]) {
    assert.doesNotMatch(renderMarkdown(`![x](${src})`), /<img/, src);
  }
});

test("offer letter fills every variable and blanks unknown ones", () => {
  const out = fillOfferLetter(DEFAULT_OFFER_LETTER.bodyMarkdown + "\n{{madeUp}}", { ...OFFER_LETTER_SAMPLE_VALUES, conditions: "" });
  assert.doesNotMatch(out, /\{\{/);
  assert.match(out, /Dear Emma,/);
  assert.match(out, /2027 academic year/);
  assert.doesNotMatch(out, /\n{3,}/);
});

test("conditions block lists conditions and notes; empty for unconditional", () => {
  assert.equal(offerConditionsMarkdown("UNCONDITIONAL", [], null), "");
  const md = offerConditionsMarkdown("CONDITIONAL", ["Final NCEA results"], "Upload by 15 Jan.");
  assert.match(md, /conditional on the following/);
  assert.match(md, /- Final NCEA results/);
  assert.match(md, /Upload by 15 Jan\./);
});
