import "server-only";
import path from "path";
import fs from "fs/promises";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { TEMPLATE_IMAGE_PATH } from "@/lib/markdown";

/**
 * Builds the offer PDF: the letter as sent, on NZCC letterhead, followed by the
 * student's signed response. Supports the same Markdown as document templates.
 */

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const MARGIN_X = 56;
const TOP = 150; // body starts below the letterhead
const BOTTOM = 70; // body stops above the footer
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const GREEN = rgb(0, 0x73 / 255, 0x3f / 255);
const DARK_GREEN = rgb(0x05 / 255, 0x4b / 255, 0x37 / 255);
const TEXT = rgb(0.13, 0.13, 0.13);
const MUTED = rgb(0.45, 0.45, 0.45);
const FOOTER = "New Zealand College of Chiropractic · nzcc.ac.nz";

export interface OfferPdfInput {
  title: string;
  letterMarkdown: string;
  response: {
    statusLabel: string;
    chosenOption: string | null;
    signedName: string | null;
    signedEmail: string | null;
    signedOn: string | null;
    partB: string | null;
    signatureImage: string | null; // PNG data URL
    conditions: { text: string; status: string }[];
  };
  generatedFor: string;
}

type Run = { text: string; bold: boolean; italic: boolean };
type Block =
  | { kind: "heading"; level: number; runs: Run[] }
  | { kind: "paragraph"; lines: Run[][] }
  | { kind: "list"; ordered: boolean; items: Run[][] }
  | { kind: "hr" }
  | { kind: "image"; src: string; width: number | null; alt: string };

const IMAGE_LINE = /^!\[([^\]|]*)(?:\|(\d{1,4}))?\]\(([^)\s]+)\)$/;

/** Inline Markdown → styled runs. Links keep their text; inline images are dropped. */
function parseInline(text: string): Run[] {
  const clean = text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1");
  const runs: Run[] = [];
  const re = /\*\*(.+?)\*\*|\*(?!\s)(.+?)\*|(?<![\w])_(?!\s)(.+?)_(?![\w])/g;
  let last = 0;
  for (const m of clean.matchAll(re)) {
    if (m.index! > last) runs.push({ text: clean.slice(last, m.index), bold: false, italic: false });
    if (m[1] != null) runs.push({ text: m[1], bold: true, italic: false });
    else runs.push({ text: m[2] ?? m[3], bold: false, italic: true });
    last = m.index! + m[0].length;
  }
  if (last < clean.length) runs.push({ text: clean.slice(last), bold: false, italic: false });
  return runs;
}

export function parseMarkdownBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: Run[][] = [];
  let list: { ordered: boolean; items: Run[][] } | null = null;
  const flushP = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", lines: paragraph });
    paragraph = [];
  };
  const flushL = () => {
    if (list) blocks.push({ kind: "list", ...list });
    list = null;
  };

  for (const raw of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flushP();
      flushL();
      continue;
    }
    const img = IMAGE_LINE.exec(line.trim());
    if (img) {
      flushP();
      flushL();
      blocks.push({ kind: "image", alt: img[1], width: img[2] ? Number(img[2]) : null, src: img[3] });
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flushP();
      flushL();
      blocks.push({ kind: "heading", level: heading[1].length, runs: parseInline(heading[2]) });
      continue;
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      flushP();
      flushL();
      blocks.push({ kind: "hr" });
      continue;
    }
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      flushP();
      const ordered = !!numbered;
      if (list && list.ordered !== ordered) flushL();
      if (!list) list = { ordered, items: [] };
      list.items.push(parseInline((bullet ?? numbered)![1]));
      continue;
    }
    flushL();
    paragraph.push(parseInline(line.trim()));
  }
  flushP();
  flushL();
  return blocks;
}

class Writer {
  page!: PDFPage;
  y = 0;
  private encodable = new Map<string, boolean>();

  constructor(
    private doc: PDFDocument,
    private fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont },
    private logo: PDFImage | null
  ) {
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    const p = this.page;
    if (this.logo) {
      const w = 150;
      const h = (this.logo.height / this.logo.width) * w;
      p.drawImage(this.logo, { x: MARGIN_X, y: PAGE_H - 50 - h, width: w, height: h });
    }
    const label = "ADMISSIONS";
    p.drawText(label, {
      x: PAGE_W - MARGIN_X - this.fonts.bold.widthOfTextAtSize(label, 8),
      y: PAGE_H - 98,
      size: 8,
      font: this.fonts.bold,
      color: GREEN,
    });
    p.drawRectangle({ x: MARGIN_X, y: PAGE_H - 112, width: CONTENT_W, height: 2.5, color: GREEN });
    p.drawLine({ start: { x: MARGIN_X, y: 48 }, end: { x: PAGE_W - MARGIN_X, y: 48 }, thickness: 0.5, color: rgb(0.88, 0.88, 0.88) });
    const footer = this.safe(FOOTER, this.fonts.regular);
    p.drawText(footer, {
      x: (PAGE_W - this.fonts.regular.widthOfTextAtSize(footer, 8)) / 2,
      y: 34,
      size: 8,
      font: this.fonts.regular,
      color: MUTED,
    });
    this.y = PAGE_H - TOP;
  }

  ensure(height: number) {
    if (this.y - height < BOTTOM) this.newPage();
  }

  /** Standard fonts only cover Windows-1252; fall back to the base letter (e.g. ā → a). */
  safe(text: string, font: PDFFont): string {
    let out = "";
    for (const ch of text) {
      const cacheKey = `${font.name}:${ch}`;
      let ok = this.encodable.get(cacheKey);
      if (ok === undefined) {
        try {
          font.encodeText(ch);
          ok = true;
        } catch {
          ok = false;
        }
        this.encodable.set(cacheKey, ok);
      }
      if (ok) out += ch;
      else {
        const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
        out += base && base !== ch ? this.safe(base, font) : ch === "‑" ? "-" : "";
      }
    }
    return out;
  }

  fontFor(run: Run) {
    return run.bold ? this.fonts.bold : run.italic ? this.fonts.italic : this.fonts.regular;
  }

  /** Lays out styled runs with word wrapping. Returns nothing; advances y. */
  runs(runs: Run[], opts: { size?: number; x?: number; width?: number; color?: ReturnType<typeof rgb>; lineGap?: number; forceBold?: boolean } = {}) {
    const size = opts.size ?? 10.5;
    const x0 = opts.x ?? MARGIN_X;
    const width = opts.width ?? CONTENT_W;
    const lineHeight = size * (opts.lineGap ?? 1.5);
    const words: { text: string; font: PDFFont; space: boolean }[] = [];
    for (const run of runs) {
      const font = opts.forceBold ? this.fonts.bold : this.fontFor(run);
      const safe = this.safe(run.text, font);
      for (const part of safe.split(/(\s+)/)) {
        if (!part) continue;
        words.push({ text: part, font, space: /^\s+$/.test(part) });
      }
    }
    let line: typeof words = [];
    let lineW = 0;
    const flush = () => {
      while (line.length && line[line.length - 1].space) line.pop();
      this.ensure(lineHeight);
      let x = x0;
      for (const w of line) {
        if (!w.space) this.page.drawText(w.text, { x, y: this.y - size, size, font: w.font, color: opts.color ?? TEXT });
        x += w.font.widthOfTextAtSize(w.space ? " " : w.text, size);
      }
      this.y -= lineHeight;
      line = [];
      lineW = 0;
    };
    for (const w of words) {
      const ww = w.font.widthOfTextAtSize(w.space ? " " : w.text, size);
      if (w.space && line.length === 0) continue;
      if (!w.space && lineW + ww > width && line.length) flush();
      line.push(w);
      lineW += ww;
    }
    if (line.length) flush();
  }

  gap(h: number) {
    this.y -= h;
  }

  image(img: PDFImage, width: number) {
    const w = Math.min(width, CONTENT_W);
    const h = (img.height / img.width) * w;
    this.ensure(h);
    this.page.drawImage(img, { x: MARGIN_X, y: this.y - h, width: w, height: h });
    this.y -= h;
  }

  hr() {
    this.ensure(16);
    this.page.drawLine({ start: { x: MARGIN_X, y: this.y - 8 }, end: { x: PAGE_W - MARGIN_X, y: this.y - 8 }, thickness: 0.6, color: rgb(0.85, 0.85, 0.85) });
    this.y -= 18;
  }
}

async function loadTemplateImage(doc: PDFDocument, src: string): Promise<PDFImage | null> {
  if (!src.startsWith(TEMPLATE_IMAGE_PATH)) return null;
  const key = src.slice(TEMPLATE_IMAGE_PATH.length);
  const uploadDir = path.join(process.cwd(), "uploads");
  const filePath = path.join(uploadDir, key);
  if (!filePath.startsWith(uploadDir + path.sep)) return null;
  try {
    const bytes = await fs.readFile(filePath);
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return await doc.embedPng(bytes);
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return await doc.embedJpg(bytes);
  } catch {
    // Missing or unreadable image: leave it out.
  }
  return null;
}

export async function buildOfferPdf(input: OfferPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(input.title);
  doc.setAuthor("New Zealand College of Chiropractic");
  doc.setSubject(`Offer and response: ${input.generatedFor}`);

  const fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  let logo: PDFImage | null = null;
  try {
    logo = await doc.embedPng(await fs.readFile(path.join(process.cwd(), "public", "nzcc-ws-logo-black.png")));
  } catch {
    logo = null;
  }

  const w = new Writer(doc, fonts, logo);

  // ── The letter ──
  for (const block of parseMarkdownBlocks(input.letterMarkdown)) {
    if (block.kind === "heading") {
      const size = block.level === 1 ? 17 : block.level === 2 ? 14 : 12;
      w.gap(block.level === 1 ? 0 : 8);
      w.runs(block.runs, { size, forceBold: true, color: block.level === 3 ? TEXT : DARK_GREEN, lineGap: 1.3 });
      w.gap(6);
    } else if (block.kind === "paragraph") {
      for (const line of block.lines) w.runs(line);
      w.gap(8);
    } else if (block.kind === "list") {
      block.items.forEach((item, i) => {
        const marker = block.ordered ? `${i + 1}.` : "•";
        w.ensure(16);
        w.page.drawText(marker, { x: MARGIN_X + 4, y: w.y - 10.5, size: 10.5, font: fonts.regular, color: TEXT });
        w.runs(item, { x: MARGIN_X + 20, width: CONTENT_W - 20 });
        w.gap(2);
      });
      w.gap(6);
    } else if (block.kind === "hr") {
      w.hr();
    } else if (block.kind === "image") {
      const img = await loadTemplateImage(doc, block.src);
      if (img) {
        w.image(img, block.width ? block.width * 0.75 : Math.min(img.width * 0.75, CONTENT_W));
        w.gap(8);
      }
    }
  }

  // ── The student's response ──
  const r = input.response;
  w.gap(10);
  w.ensure(120);
  w.hr();
  w.runs([{ text: "Student's response", bold: true, italic: false }], { size: 14, color: DARK_GREEN, lineGap: 1.3 });
  w.gap(6);

  const row = (label: string, value: string | null) => {
    if (!value) return;
    w.ensure(16);
    // Labels are short, so they sit on the first line; the value wraps in its own column.
    w.page.drawText(w.safe(label, fonts.bold), { x: MARGIN_X, y: w.y - 10.5, size: 9.5, font: fonts.bold, color: MUTED });
    w.runs([{ text: value, bold: false, italic: false }], { x: MARGIN_X + 130, width: CONTENT_W - 130, size: 10.5 });
    w.gap(3);
  };

  row("Status", r.statusLabel);
  row("Response", r.chosenOption);
  row("Part B", r.partB);
  row("Full name", r.signedName);
  row("Email", r.signedEmail);
  row("Date of signing", r.signedOn);

  if (r.conditions.length > 0) {
    w.gap(6);
    w.ensure(40);
    w.runs([{ text: "Conditions", bold: true, italic: false }], { size: 9.5, color: MUTED });
    for (const c of r.conditions) {
      w.runs([{ text: `${c.text}  (${c.status})`, bold: false, italic: false }], { x: MARGIN_X + 12, width: CONTENT_W - 12, size: 10 });
    }
  }

  if (r.signatureImage?.startsWith("data:image/png;base64,")) {
    try {
      const sig = await doc.embedPng(Buffer.from(r.signatureImage.slice("data:image/png;base64,".length), "base64"));
      w.gap(10);
      w.ensure(120);
      w.runs([{ text: "Signature", bold: true, italic: false }], { size: 9.5, color: MUTED });
      w.gap(2);
      // Fit within 220 × 90 pt, keeping the drawing's proportions.
      const scale = Math.min(220 / sig.width, 90 / sig.height);
      const width = sig.width * scale;
      const height = sig.height * scale;
      w.ensure(height + 8);
      w.page.drawRectangle({ x: MARGIN_X, y: w.y - height - 8, width: width + 8, height: height + 8, borderColor: rgb(0.85, 0.85, 0.85), borderWidth: 0.6 });
      w.page.drawImage(sig, { x: MARGIN_X + 4, y: w.y - height - 4, width, height });
      w.y -= height + 12;
    } catch {
      // An unreadable signature shouldn't stop the PDF.
    }
  }

  return doc.save();
}
