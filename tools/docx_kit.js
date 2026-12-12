// Shared docx building blocks for the generated document set.
//
// EVERY DOCUMENT IN docs/ IS GENERATED - edit the build script and rebuild; never
// hand-edit a docx. If one is hand-edited in Word anyway: diff that text against the
// generated version, fold the edits INTO the script (marked as the author's), rebuild.
//
//   cd tools && npm install && node build_docs.js        # all four
//
// This module exists because there are now four generators. It was extracted from
// build_tech_manual.js verbatim, and that manual's output is byte-identical across the
// extraction - which is the only reason the refactor was safe to make.
//
// BRAND-FREE BY RULE. This console is the generic, vendor-neutral sibling: the onboard
// controller is a VCU, and no vendor or model name appears in the console core or in any
// generated document. Vessel FILES may name real vessels - that is data, not branding -
// so a vessel table quoting a real hull is fine and a "the X console" framing is not.
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType,
  Table, TableRow, TableCell, WidthType, ShadingType,
  LevelFormat, ImageRun,
} = require("docx");
const fs = require("fs");
const path = require("path");

const MONO = "Consolas";
const INK = "1a1a1a", ACCENT = "1f4e79";

// P("text with `code` spans") -> Paragraph with Consolas runs for backticked parts
// ... and **bold** for a paragraph's lead-in (2026-12-11, the manuals' readability review): "**A buoy outranks it.** It
// may leave ..." reads as a heading run in bold sentence case, where the lead-ins were written in capitals. Bold carries
// across a code span inside it, and `**` inside a code span is text. tests/manual_form.js holds both.
function runs(text, opts = {}) {
  const out = [];
  let code = false, bold = false;
  for (const seg of String(text).split(/(`|\*\*)/)) {
    if (seg === "`") { code = !code; continue; }
    if (seg === "**" && !code) { bold = !bold; continue; }
    if (!seg) continue;
    if (code) out.push(new TextRun({ text: seg, font: MONO, size: opts.size || 20, color: opts.color || INK, ...(bold ? { bold: true } : {}) }));
    else out.push(new TextRun({ text: seg, size: opts.size || 21, color: opts.color || INK, bold: bold ? true : opts.bold, italics: opts.italics }));
  }
  return out;
}
function P(text, opts = {}) {
  return new Paragraph({ children: runs(text, opts), spacing: { after: opts.after ?? 120 }, alignment: opts.align });
}
function H1(text) { return new Paragraph({ text, heading: HeadingLevel.HEADING_1, spacing: { before: 340, after: 170 } }); }
function H2(text) { return new Paragraph({ text, heading: HeadingLevel.HEADING_2, spacing: { before: 260, after: 130 } }); }
function H3(text) { return new Paragraph({ text, heading: HeadingLevel.HEADING_3, spacing: { before: 200, after: 100 } }); }
function H4(text) { return new Paragraph({ text, heading: HeadingLevel.HEADING_4, spacing: { before: 160, after: 80 } }); }
function B(text) {
  return new Paragraph({ children: runs(text), numbering: { reference: "bullets", level: 0 }, spacing: { after: 70 } });
}
function B2(text) {
  return new Paragraph({ children: runs(text), numbering: { reference: "bullets", level: 1 }, spacing: { after: 60 } });
}
// A PROCEDURE: numbered steps, 1, 2, 3 ..., starting again at 1 on every call. Put one under a
// heading that names the task ("Sending the boat to a point on the chart") and keep it ONE list:
// the question box (docs/ask_manuals.py) quotes a passage holding a list whole, as a procedure,
// and a paragraph or a callout between two steps would cut the list in two.
//   STEPS(["Do this.", "Then this.", ["a detail of that step", "another"], "Then the last."])
// A string is a step; an array straight after a step is that step's bullets.
let stepsInstance = 0;
function STEPS(items) {
  const inst = ++stepsInstance;
  const out = [];
  for (const it of items) {
    if (Array.isArray(it)) {
      for (const s of it) out.push(new Paragraph({ children: runs(s), numbering: { reference: "steps", level: 1, instance: inst }, spacing: { after: 50 } }));
    } else {
      out.push(new Paragraph({ children: runs(it), numbering: { reference: "steps", level: 0, instance: inst }, spacing: { after: 70 } }));
    }
  }
  return out;
}
function CODE(lines) {
  return lines.map(l => new Paragraph({
    children: [new TextRun({ text: l === "" ? " " : l, font: MONO, size: 18 })],
    shading: { type: ShadingType.CLEAR, fill: "F2F4F7" },
    spacing: { after: 0 }, indent: { left: 240, right: 240 },
  }));
}
const TOTAL = 9360; // usable table width (12240 - 2x1440 margins)
function TBL(headers, rows, widths) {
  const w = widths || headers.map(() => Math.floor(TOTAL / headers.length));
  const mk = (t, head) => new TableCell({
    width: { size: w[t.i], type: WidthType.DXA },
    shading: head ? { type: ShadingType.CLEAR, fill: "DDE5EF" } : undefined,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    // A blank line ("\n\n") in a cell starts a new paragraph in it, so a long cell can be broken up.
    children: String(t.s).split(/\n\s*\n/).map((s, k, all) => new Paragraph({
      children: runs(s.trim(), { size: 19, bold: head }), spacing: { after: k < all.length - 1 ? 80 : 0 } })),
  });
  return new Table({
    width: { size: TOTAL, type: WidthType.DXA }, columnWidths: w,
    rows: [
      new TableRow({ children: headers.map((s, i) => mk({ s, i }, true)), tableHeader: true }),
      ...rows.map(r => new TableRow({ children: r.map((s, i) => mk({ s: String(s), i }, false)) })),
    ],
  });
}
const SP = () => new Paragraph({ text: "", spacing: { after: 60 } });

// A FIGURE: a picture of the console from tools/figures/, then its caption. The figures are
// screenshots of the simulator taken at 1.5 device pixels per CSS pixel, so a picture is shown at
// its on-screen size (pixels / 1.5) where that fits, and scaled down to the page width (6.5 in) or
// to maxIn inches tall otherwise. Numbered Figure 1, 2, ... in each document: write() resets it.
// No vendor names in a picture: the vessel picker and the session card are masked before capture.
let figureNo = 0;
function imageSize(buf) {
  if (buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: "png" };
  let i = 2;                                       // JPEG: walk the markers to a start-of-frame
  while (i < buf.length) {
    const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5), type: "jpg" };
    i += 2 + len;
  }
  throw new Error("not a PNG or JPEG");
}
function FIG(file, caption, opts = {}) {
  const buf = fs.readFileSync(path.join(__dirname, "figures", file));
  const { w, h, type } = imageSize(buf);
  const maxW = 96 * (opts.widthIn || 6.5), maxH = 96 * (opts.maxIn || 7.5);
  let cw = w / 1.5, ch = h / 1.5;                  // CSS pixels = 1/96 in
  const k = Math.min(1, maxW / cw, maxH / ch);
  cw = Math.round(cw * k); ch = Math.round(ch * k);
  figureNo++;
  return [
    new Paragraph({
      children: [new ImageRun({ type, data: buf, transformation: { width: cw, height: ch },
        altText: { title: "Figure " + figureNo, description: caption, name: file } })],
      alignment: AlignmentType.CENTER, spacing: { before: 120, after: 60 }, keepNext: true,
    }),
    new Paragraph({ children: runs("Figure " + figureNo + ". " + caption, { size: 18, italics: true, color: "4a4a4a" }),
      alignment: AlignmentType.CENTER, spacing: { after: 160 } }),
  ];
}

// A CAUTION / NOTE callout: shaded, so a safety-critical line cannot be skimmed past.
// The operations manual leans on this; nothing else should use it decoratively.
function NOTE(label, text, fill) {
  return new Paragraph({
    children: [new TextRun({ text: label + "  ", bold: true, size: 20, color: "8a3a1f" }), ...runs(text, { size: 20 })],
    shading: { type: ShadingType.CLEAR, fill: fill || "FBF0E4" },
    spacing: { before: 100, after: 140 }, indent: { left: 160, right: 160 },
    border: {
      top: { style: "single", size: 2, color: "E0C09A" }, bottom: { style: "single", size: 2, color: "E0C09A" },
      left: { style: "single", size: 12, color: "C87A3A" }, right: { style: "single", size: 2, color: "E0C09A" },
    },
  });
}
const TITLE = (t) => new Paragraph({ text: t, heading: HeadingLevel.TITLE, spacing: { after: 80 } });

// Assemble + write. `name` is the docx basename; the path is script-relative so the
// generators can be run from anywhere. `opts.margin` is the page margin in twips (an inch,
// 1440, unless a builder asks: the one-page Quick Start has half an inch).
function write(name, children, opts = {}) {
  const margin = opts.margin ?? 1440;
  // FLATTEN FIRST. CODE() returns an ARRAY of paragraphs (one per line) while every other
  // helper returns a single object, so `c.push(CODE([...]))` pushed the array itself as ONE
  // child. The docx serializer emitted it as the literal element `<0/>` - an element name
  // cannot begin with a digit, so word/document.xml was NOT WELL-FORMED and Word refused to
  // open the file at all. Worse than the validity error: the array's CONTENTS were dropped,
  // so every code block in every document was missing - including the Quick Start's "how to
  // run it" commands, which are most of the reason that document exists.
  //
  // EVERY GENERATED DOCUMENT CARRIED THIS FROM THE DAY THE FIRST ONE WAS BUILT (2a28a59,
  // 2026-08-01) until 2026-08-04, across eighteen commits. Nobody opened one until Andy
  // tried to. Flattening HERE rather than spreading at the six call sites fixes them all at
  // once and makes the next helper that returns a list safe by construction.
  children = children.flat(Infinity).filter(x => x != null);
  figureNo = 0;                       // the next document numbers its figures from 1
  const doc = new Document({
    numbering: {
      config: [{
        reference: "bullets",
        levels: [
          { level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 460, hanging: 230 } } } },
          { level: 1, format: LevelFormat.BULLET, text: "◦", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 860, hanging: 230 } } } },
        ],
      }, {
        reference: "steps",                 // STEPS(): 1. 2. 3., a step's details bulleted under it
        levels: [
          { level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 460, hanging: 300 } } } },
          { level: 1, format: LevelFormat.BULLET, text: "◦", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 860, hanging: 230 } } } },
        ],
      }],
    },
    styles: {
      default: { document: { run: { size: 21, font: "Calibri", color: INK } } },
      paragraphStyles: [
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { size: 32, bold: true, color: ACCENT }, paragraph: { spacing: { before: 340, after: 170 } } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { size: 26, bold: true, color: "2e5f8a" }, paragraph: { spacing: { before: 260, after: 130 } } },
        { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { size: 22, bold: true, color: "3a3a3a" }, paragraph: { spacing: { before: 200, after: 100 } } },
        { id: "Heading4", name: "Heading 4", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { size: 21, bold: true, italics: true, color: "3a3a3a" }, paragraph: { spacing: { before: 160, after: 80 } } },
      ],
    },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: margin, bottom: margin, left: margin, right: margin } } },
      children,
    }],
  });
  return Packer.toBuffer(doc).then(buf => {
    const out = path.join(__dirname, "..", "docs");
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, name), buf);
    console.log("written:", name, buf.length, "bytes");
    return buf.length;
  });
}

module.exports = { runs, P, H1, H2, H3, H4, B, B2, STEPS, CODE, TBL, SP, NOTE, FIG, TITLE, write, MONO, INK, ACCENT };
