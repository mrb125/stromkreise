const fs = require('fs');
const { Resvg } = require('@resvg/resvg-js');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  Header, Footer, AlignmentType, HeadingLevel, BorderStyle, WidthType,
  ShadingType, PageNumber, PageBreak, LevelFormat
} = require('docx');

// ══════════════════════════════════════════════════════
//  SVG CIRCUIT DRAWING LIBRARY
// ══════════════════════════════════════════════════════
class Circuit {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.els = [];
    // Styling
    this.stroke = '#222';
    this.sw = 2;
    this.font = '13px Arial';
    this.fill = '#222';
  }

  // ── Primitives ──
  line(x1, y1, x2, y2, opts = {}) {
    const col = opts.color || this.stroke;
    const sw = opts.sw || this.sw;
    const dash = opts.dash ? ` stroke-dasharray="${opts.dash}"` : '';
    this.els.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${sw}"${dash}/>`);
  }

  circle(cx, cy, r, fill = this.stroke) {
    this.els.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${this.stroke}" stroke-width="1.5"/>`);
  }

  text(x, y, txt, opts = {}) {
    const anchor = opts.anchor || 'middle';
    const size = opts.size || 13;
    const weight = opts.bold ? 'bold' : 'normal';
    const col = opts.color || '#222';
    const dy = opts.dy || 0;
    this.els.push(`<text x="${x}" y="${y + dy}" text-anchor="${anchor}" font-family="Arial" font-size="${size}" font-weight="${weight}" fill="${col}">${this.esc(txt)}</text>`);
  }

  // ── Circuit Components ──
  // Resistor (zigzag): from (x1,y1) to (x2,y2), label
  resistor(x1, y1, x2, y2, label, labelSide = 'above') {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const ux = dx / len, uy = dy / len; // unit vector along wire
    const nx = -uy, ny = ux;            // normal vector

    const zigLen = Math.min(len * 0.5, 40); // zigzag section length
    const pad = (len - zigLen) / 2;
    const teeth = 6;
    const amp = 6; // amplitude

    // Lead-in wire
    const sx = x1 + ux * pad, sy = y1 + uy * pad;
    this.line(x1, y1, sx, sy);

    // Zigzag
    let pts = `${sx},${sy} `;
    for (let i = 0; i <= teeth; i++) {
      const t = i / teeth;
      const px = sx + ux * zigLen * t;
      const py = sy + uy * zigLen * t;
      const side = (i % 2 === 0) ? 1 : -1;
      if (i === 0 || i === teeth) {
        pts += `${px},${py} `;
      } else {
        pts += `${px + nx * amp * side},${py + ny * amp * side} `;
      }
    }
    this.els.push(`<polyline points="${pts.trim()}" fill="none" stroke="${this.stroke}" stroke-width="${this.sw}" stroke-linejoin="round"/>`);

    // Lead-out wire
    const ex = x1 + ux * (pad + zigLen), ey = y1 + uy * (pad + zigLen);
    this.line(ex, ey, x2, y2);

    // Label
    if (label) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const offset = labelSide === 'above' ? -14 : 16;
      this.text(mx + nx * offset, my + ny * offset, label, { size: 12 });
    }
  }

  // Battery: from (x1,y1) to (x2,y2), label
  battery(x1, y1, x2, y2, label) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;

    const gap = 6;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;

    // Wires to center
    this.line(x1, y1, mx - ux * gap, my - uy * gap);
    this.line(mx + ux * gap, my + uy * gap, x2, y2);

    // Long plate (positive)
    const pLen = 10;
    const px = mx - ux * gap, py = my - uy * gap;
    this.line(px + nx * pLen, py + ny * pLen, px - nx * pLen, py - ny * pLen, { sw: 2.5 });

    // Short plate (negative)
    const sLen = 6;
    const sx = mx + ux * gap, sy = my + uy * gap;
    this.line(sx + nx * sLen, sy + ny * sLen, sx - nx * sLen, sy - ny * sLen, { sw: 2.5 });

    // + and - signs
    this.text(px + nx * (pLen + 6), py + ny * (pLen + 6), '+', { size: 11, bold: true });
    this.text(sx + nx * (sLen + 6), sy + ny * (sLen + 6), '−', { size: 11, bold: true });

    // Label
    if (label) {
      this.text(mx + nx * -18, my + ny * -18, label, { size: 12 });
    }
  }

  // Node (junction dot)
  node(x, y) {
    this.circle(x, y, 4, this.stroke);
  }

  // Current arrow along a path
  currentArrow(x1, y1, x2, y2, label, labelSide = 'above') {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;

    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const aLen = 7;

    // Arrow head
    const tipX = mx + ux * 8, tipY = my + uy * 8;
    const b1x = tipX - ux * aLen + nx * 3, b1y = tipY - uy * aLen + ny * 3;
    const b2x = tipX - ux * aLen - nx * 3, b2y = tipY - uy * aLen - ny * 3;
    this.els.push(`<polygon points="${tipX},${tipY} ${b1x},${b1y} ${b2x},${b2y}" fill="#c22" stroke="none"/>`);

    // Label
    if (label) {
      const offset = labelSide === 'above' ? -10 : 14;
      this.text(mx + nx * offset, my + ny * offset, label, { size: 11, color: '#c22' });
    }
  }

  // Voltage arrow (curved or straight with U label)
  voltageLabel(x, y, label) {
    this.text(x, y, label, { size: 11, color: '#06a' });
  }

  // LED symbol
  led(x1, y1, x2, y2, label) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;

    const pad = (len - 16) / 2;
    const sx = x1 + ux * pad, sy = y1 + uy * pad;

    // Wires
    this.line(x1, y1, sx, sy);
    this.line(sx + ux * 16, sy + uy * 16, x2, y2);

    // Triangle (diode)
    const tx = sx + ux * 8, ty = sy + uy * 8;
    const p1x = sx, p1y = sy;
    const p2x = sx + nx * 7, p2y = sy + ny * 7;
    const p3x = sx - nx * 7, p3y = sy - ny * 7;
    this.els.push(`<polygon points="${p2x},${p2y} ${p3x},${p3y} ${sx+ux*16},${sy+uy*16}" fill="none" stroke="${this.stroke}" stroke-width="${this.sw}"/>`);
    // Bar
    this.line(sx + ux * 16 + nx * 7, sy + uy * 16 + ny * 7,
              sx + ux * 16 - nx * 7, sy + uy * 16 - ny * 7, { sw: 2.5 });

    // Arrows (light emission)
    const ax = sx + ux * 10 + nx * 10, ay = sy + uy * 10 + ny * 10;
    this.els.push(`<line x1="${ax}" y1="${ay}" x2="${ax+ux*5+nx*5}" y2="${ay+uy*5+ny*5}" stroke="#c22" stroke-width="1.2" marker-end="url(#arrowRed)"/>`);
    this.els.push(`<line x1="${ax+ux*3}" y1="${ay+uy*3}" x2="${ax+ux*8+nx*5}" y2="${ay+uy*8+ny*5}" stroke="#c22" stroke-width="1.2" marker-end="url(#arrowRed)"/>`);

    if (label) {
      this.text((x1+x2)/2 + nx * -14, (y1+y2)/2 + ny * -14, label, { size: 12 });
    }
  }

  // ── Output ──
  esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  toSVG() {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}">
  <defs>
    <marker id="arrowRed" markerWidth="6" markerHeight="4" refX="5" refY="2" orient="auto"><path d="M0,0 L6,2 L0,4" fill="#c22"/></marker>
  </defs>
  <rect width="${this.w}" height="${this.h}" fill="#fafaf5" rx="6"/>
  ${this.els.join('\n  ')}
</svg>`;
  }

  toPNG(scale = 2) {
    const svg = this.toSVG();
    const resvg = new Resvg(svg, {
      fitTo: { mode: 'zoom', value: scale },
    });
    return resvg.render().asPng();
  }
}

// ══════════════════════════════════════════════════════
//  GENERATE ALL CIRCUIT DIAGRAMS
// ══════════════════════════════════════════════════════

function makeCircuit1() { // Knotenregel: 3 Leiter
  const c = new Circuit(300, 160);
  const kx = 150, ky = 55;
  // Incoming I1
  c.line(40, 30, kx, ky);
  c.currentArrow(40, 30, kx, ky, 'I₁ = 3 A', 'above');
  // Incoming I2
  c.line(260, 30, kx, ky);
  c.currentArrow(260, 30, kx, ky, 'I₂ = 5 A', 'above');
  // Outgoing I3
  c.line(kx, ky, kx, 145);
  c.currentArrow(kx, ky, kx, 145, 'I₃ = ?');
  // Node
  c.node(kx, ky);
  c.text(kx + 20, ky + 4, 'K', { size: 12, bold: true });
  return c.toPNG();
}

function makeCircuit2() { // Knotenregel: 4 Leiter
  const c = new Circuit(300, 170);
  const kx = 150, ky = 80;
  c.line(30, 80, kx, ky); c.currentArrow(30, 80, kx, ky, 'I₁ = 2,5 A');
  c.line(270, 80, kx, ky); c.currentArrow(270, 80, kx, ky, 'I₃ = 3,2 A');
  c.line(kx, ky, 90, 155); c.currentArrow(kx, ky, 90, 155, 'I₂ = 1,8 A');
  c.line(kx, ky, 210, 155); c.currentArrow(kx, ky, 210, 155, 'I₄ = ?');
  c.node(kx, ky);
  c.text(kx, ky - 14, 'K', { size: 12, bold: true });
  return c.toPNG();
}

function makeCircuit3() { // Parallelschaltung R1, R2
  const c = new Circuit(360, 160);
  const x1 = 60, x2 = 300, y1 = 40, y2 = 120, ym = 80;
  // Left node
  c.node(x1, ym);
  // Right node
  c.node(x2, ym);
  // Upper branch: R1
  c.line(x1, ym, x1, y1); c.line(x2, ym, x2, y1);
  c.resistor(x1, y1, x2, y1, 'R₁ = 100 Ω');
  // Lower branch: R2
  c.line(x1, ym, x1, y2); c.line(x2, ym, x2, y2);
  c.resistor(x1, y2, x2, y2, 'R₂ = 200 Ω', 'below');
  // Current arrow
  c.currentArrow(20, ym, x1, ym, 'I = 6 A', 'above');
  c.line(20, ym, x1, ym);
  // Voltage labels
  c.voltageLabel(180, 62, 'I₁');
  c.voltageLabel(180, 140, 'I₂');
  return c.toPNG();
}

function makeCircuit4() { // Reihenschaltung 2 R + Batterie
  const c = new Circuit(340, 170);
  // Loop: battery left, R1 top-left, R2 top-right
  const bx = 40, ty = 35, by = 135;
  const rx = 310;
  // Top wire
  c.line(bx, ty, rx, ty);
  // R1
  c.resistor(bx, ty, 160, ty, 'R₁');
  c.voltageLabel(110, 22, 'U₁ = 3,5 V');
  // R2
  c.resistor(160, ty, rx, ty, 'R₂');
  c.voltageLabel(240, 22, 'U₂ = ?');
  // Right wire down
  c.line(rx, ty, rx, by);
  // Bottom wire
  c.line(bx, by, rx, by);
  // Left wire up
  c.line(bx, by, bx, ty);
  // Battery on left
  c.battery(bx, by, bx, ty, 'U = 9 V');
  // Current arrow
  c.currentArrow(120, by, 220, by, 'I', 'below');
  return c.toPNG();
}

function makeCircuit5() { // 3 R in Reihe
  const c = new Circuit(420, 170);
  const bx = 30, ty = 35, by = 135, rx = 390;
  c.line(bx, ty, rx, ty);
  c.resistor(bx, ty, 140, ty, 'R₁ = 20 Ω');
  c.resistor(140, ty, 270, ty, 'R₂ = 30 Ω');
  c.resistor(270, ty, rx, ty, 'R₃ = 10 Ω');
  c.line(rx, ty, rx, by);
  c.line(bx, by, rx, by);
  c.line(bx, by, bx, ty);
  c.battery(bx, by, bx, ty, 'U = 12 V');
  c.currentArrow(150, by, 260, by, 'I', 'below');
  return c.toPNG();
}

function makeCircuit6() { // Spannungsteiler
  const c = new Circuit(340, 170);
  const bx = 40, ty = 35, by = 135, rx = 300;
  c.line(bx, ty, rx, ty);
  c.resistor(bx, ty, 160, ty, 'R₁ = 470 Ω');
  c.resistor(160, ty, rx, ty, 'R₂ = 330 Ω');
  c.voltageLabel(240, 22, 'U₂ = ?');
  c.line(rx, ty, rx, by);
  c.line(bx, by, rx, by);
  c.line(bx, by, bx, ty);
  c.battery(bx, by, bx, ty, 'U = 5 V');
  c.currentArrow(120, by, 220, by, 'I', 'below');
  return c.toPNG();
}

function makeCircuit7() { // R1 in Reihe mit R2||R3
  const c = new Circuit(400, 190);
  const bx = 30, by = 165, ty = 35, rx = 370;
  // Battery left
  c.line(bx, by, bx, ty);
  c.battery(bx, by, bx, ty, 'U = 12 V');
  // R1 on top wire
  c.line(bx, ty, rx, ty);
  c.resistor(bx, ty, 160, ty, 'R₁ = 100 Ω');
  // Node after R1
  const nx1 = 200;
  c.node(nx1, ty);
  // Parallel: R2 upper path
  const py1 = 65, py2 = 125;
  c.line(nx1, ty, nx1, py1);
  c.line(rx, ty, rx, py1);
  c.resistor(nx1, py1, rx, py1, 'R₂ = 200 Ω');
  // Parallel: R3 lower path
  c.line(nx1, ty, nx1, py2);
  c.line(rx, ty, rx, py2);
  c.resistor(nx1, py2, rx, py2, 'R₃ = 200 Ω', 'below');
  // Right node
  c.node(rx, ty);
  // Right wire down + bottom wire
  c.line(rx, ty, rx, by);
  c.line(bx, by, rx, by);
  // Current
  c.currentArrow(100, by, 220, by, 'I', 'below');
  return c.toPNG();
}

function makeCircuit8() { // Wheatstone bridge
  const c = new Circuit(380, 200);
  const lx = 40, rx = 340, ty = 35, by = 165, my = 100;
  // Left node
  c.node(lx, my);
  // Right node
  c.node(rx, my);
  // Upper branch: R1 + R2
  c.line(lx, my, lx, ty); c.line(rx, my, rx, ty);
  c.resistor(lx, ty, 180, ty, 'R₁ = 50 Ω');
  c.node(180, ty); c.text(180, ty - 12, 'A', { size: 11, bold: true, color: '#06a' });
  c.resistor(180, ty, rx, ty, 'R₂ = 150 Ω');
  // Lower branch: R3 + R4
  c.line(lx, my, lx, by); c.line(rx, my, rx, by);
  c.resistor(lx, by, 180, by, 'R₃ = 100 Ω', 'below');
  c.node(180, by); c.text(180, by + 16, 'B', { size: 11, bold: true, color: '#06a' });
  c.resistor(180, by, rx, by, 'R₄ = 100 Ω', 'below');
  // U_AB dashed
  c.line(180, ty, 180, by, { dash: '4,3', color: '#06a', sw: 1.5 });
  c.voltageLabel(200, my + 4, 'U_AB = ?');
  // Battery on left
  c.battery(lx, by + 0, lx, ty + 0, 'U = 10 V');
  return c.toPNG();
}

function makeCircuit9() { // LED + Vorwiderstand
  const c = new Circuit(340, 170);
  const bx = 40, ty = 40, by = 135, rx = 300;
  c.line(bx, ty, rx, ty);
  c.resistor(bx, ty, 150, ty, 'R_V = ?');
  c.voltageLabel(95, 22, 'U_R');
  c.led(150, ty, rx, ty, 'LED');
  c.voltageLabel(240, 22, '2,1 V');
  c.line(rx, ty, rx, by);
  c.line(bx, by, rx, by);
  c.line(bx, by, bx, ty);
  c.battery(bx, by, bx, ty, '9 V');
  c.currentArrow(120, by, 220, by, 'I = 20 mA', 'below');
  return c.toPNG();
}

// ══════════════════════════════════════════════════════
//  DOCUMENT HELPERS
// ══════════════════════════════════════════════════════

const PW = 9026;

function p(text, opts = {}) {
  const runs = Array.isArray(text) ? text : [new TextRun({ text, ...opts })];
  return new Paragraph({
    spacing: { after: opts.after ?? 120, before: opts.before ?? 0, line: opts.line ?? 276 },
    alignment: opts.align, indent: opts.indent, children: runs,
  });
}
function bold(t) { return new TextRun({ text: t, bold: true }); }
function normal(t) { return new TextRun({ text: t }); }
function sub(t) { return new TextRun({ text: t, subScript: true }); }

function aufgabeHeader(nr, title, punkte) {
  return new Paragraph({
    spacing: { before: 300, after: 100 },
    children: [
      new TextRun({ text: `Aufgabe ${nr}: `, bold: true, size: 24, font: "Arial" }),
      new TextRun({ text: title, bold: true, size: 24, font: "Arial" }),
      new TextRun({ text: `  (${punkte} P.)`, size: 20, italics: true, font: "Arial", color: "666666" }),
    ],
  });
}

function mcOption(label, text) {
  return new Paragraph({
    spacing: { after: 60 }, indent: { left: 360 },
    children: [
      new TextRun({ text: `\u25A1  ${label})  `, font: "Arial", size: 22 }),
      new TextRun({ text, font: "Arial", size: 22 }),
    ],
  });
}

function antwortZeile(label = "Antwort:") {
  return new Paragraph({
    spacing: { before: 100, after: 80 }, indent: { left: 360 },
    children: [
      new TextRun({ text: `${label} `, bold: true, font: "Arial", size: 22 }),
      new TextRun({ text: "_______________", font: "Arial", size: 22, color: "999999" }),
    ],
  });
}

function hinweis(text) {
  return new Paragraph({
    spacing: { before: 60, after: 60 }, indent: { left: 360 },
    children: [
      new TextRun({ text: "Hinweis: ", bold: true, italics: true, size: 20, color: "555555" }),
      new TextRun({ text, italics: true, size: 20, color: "555555" }),
    ],
  });
}

function imgParagraph(pngBuffer, w, h) {
  return new Paragraph({
    spacing: { before: 80, after: 80 },
    alignment: AlignmentType.CENTER,
    children: [new ImageRun({
      type: 'png', data: pngBuffer,
      transformation: { width: w, height: h },
      altText: { title: 'Schaltbild', description: 'Schaltskizze', name: 'circuit' },
    })],
  });
}

function heading(text, level = HeadingLevel.HEADING_1) {
  return new Paragraph({ heading: level, children: [new TextRun({ text })], spacing: { before: 240, after: 160 } });
}

function mkMesh() {} // unused, just prevent errors

// ══════════════════════════════════════════════════════
//  GENERATE IMAGES
// ══════════════════════════════════════════════════════
console.log('Generating circuit diagrams...');
const img1 = makeCircuit1();
const img2 = makeCircuit2();
const img3 = makeCircuit3();
const img4 = makeCircuit4();
const img5 = makeCircuit5();
const img6 = makeCircuit6();
const img7 = makeCircuit7();
const img8 = makeCircuit8();
const img9 = makeCircuit9();
console.log('All diagrams generated.');

// ══════════════════════════════════════════════════════
//  DOCUMENT
// ══════════════════════════════════════════════════════
const doc = new Document({
  styles: {
    default: { document: { run: { font: "Arial", size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 36, bold: true, font: "Arial", color: "1a1a2e" },
        paragraph: { spacing: { before: 0, after: 200 }, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 26, bold: true, font: "Arial", color: "333333" },
        paragraph: { spacing: { before: 300, after: 120 }, outlineLevel: 1 } },
    ],
  },
  sections: [{
    properties: {
      page: {
        size: { width: 11906, height: 16838 },
        margin: { top: 1100, right: 1440, bottom: 1100, left: 1440 },
      },
    },
    headers: {
      default: new Header({
        children: [new Paragraph({
          border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC", space: 4 } },
          children: [
            new TextRun({ text: "Kirchhoffsche Gesetze", font: "Arial", size: 18, color: "888888" }),
            new TextRun({ text: "\tKlasse 10 \u2014 Physik", font: "Arial", size: 18, color: "888888" }),
          ],
          tabStops: [{ type: "right", position: 9026 }],
        })],
      }),
    },
    footers: {
      default: new Footer({
        children: [new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({ text: "Seite ", size: 18, color: "999999" }),
            new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "999999" }),
          ],
        })],
      }),
    },
    children: [
      // ── TITEL ──
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 },
        children: [new TextRun({ text: "Kirchhoffsche Gesetze", bold: true, size: 40, font: "Arial" })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 },
        children: [new TextRun({ text: "Arbeitsblatt \u2014 Klasse 10 Gymnasium NRW", size: 24, color: "555555" })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
        children: [new TextRun({ text: "Name: ________________________  Datum: ____________", size: 22, color: "888888" })] }),

      // ── INFO-BOX ──
      new Table({
        width: { size: PW, type: WidthType.DXA }, columnWidths: [PW],
        rows: [new TableRow({ children: [new TableCell({
          borders: { top: { style: BorderStyle.SINGLE, size: 1, color: "999999" }, bottom: { style: BorderStyle.SINGLE, size: 1, color: "999999" }, left: { style: BorderStyle.SINGLE, size: 1, color: "999999" }, right: { style: BorderStyle.SINGLE, size: 1, color: "999999" } },
          width: { size: PW, type: WidthType.DXA },
          shading: { fill: "E8F0FE", type: ShadingType.CLEAR },
          margins: { top: 100, bottom: 100, left: 200, right: 200 },
          children: [
            p([bold("1. Kirchhoffsches Gesetz (Knotenregel): "), normal("Die Summe der zuflie\u00dfenden Str\u00f6me ist gleich der Summe der abflie\u00dfenden Str\u00f6me.")], { after: 60 }),
            p([bold("\u03A3 I"), sub("zu"), bold(" = \u03A3 I"), sub("ab")], { after: 100, align: AlignmentType.CENTER }),
            p([bold("2. Kirchhoffsches Gesetz (Maschenregel): "), normal("In jeder geschlossenen Masche ist die Summe aller Spannungen gleich null.")], { after: 60 }),
            p([bold("\u03A3 U = 0   bzw.   U"), sub("ges"), bold(" = U"), sub("1"), bold(" + U"), sub("2"), bold(" + \u2026")], { after: 0, align: AlignmentType.CENTER }),
          ],
        })] })],
      }),

      // ════════════════════════════════════════
      heading("Teil A: Knotenregel (1. Kirchhoff)", HeadingLevel.HEADING_2),

      aufgabeHeader(1, "Verst\u00e4ndnis Knotenregel", 2),
      p("An einem Knotenpunkt K treffen drei Leiter zusammen:"),
      p([normal("I"), sub("1"), normal(" = 3 A (zuflie\u00dfend),   I"), sub("2"), normal(" = 5 A (zuflie\u00dfend),   I"), sub("3"), normal(" = ? (abflie\u00dfend)")]),
      imgParagraph(img1, 300, 160),
      p([bold("Wie gro\u00df ist I"), sub("3"), bold("?")], { before: 80 }),
      mcOption("A", "2 A"), mcOption("B", "8 A"), mcOption("C", "15 A"), mcOption("D", "\u22122 A"),

      aufgabeHeader(2, "Knotenregel mit vier Leitern", 3),
      p("An einem Knoten K treffen vier Leiter zusammen:"),
      p([normal("I"), sub("1"), normal(" = 2,5 A (zu),  I"), sub("2"), normal(" = 1,8 A (ab),  I"), sub("3"), normal(" = 3,2 A (zu),  I"), sub("4"), normal(" = ? (ab)")]),
      imgParagraph(img2, 300, 170),
      p([bold("Berechne I"), sub("4"), bold(".")], { before: 80 }),
      antwortZeile("I\u2084 ="),

      aufgabeHeader(3, "Parallelschaltung \u2014 Teilstr\u00f6me", 4),
      p("Zwei Widerst\u00e4nde sind parallel geschaltet. Der Gesamtstrom betr\u00e4gt I = 6 A."),
      imgParagraph(img3, 340, 150),
      p([bold("a) Berechne die Teilstr\u00f6me I"), sub("1"), bold(" und I"), sub("2"), bold(".")], { before: 80 }),
      hinweis("In der Parallelschaltung gilt: U\u2081 = U\u2082. Nutze I = U/R und die Knotenregel."),
      antwortZeile("I\u2081 ="), antwortZeile("I\u2082 ="),
      p([bold("b) \u00dcberpr\u00fcfe dein Ergebnis mit der Knotenregel.")]),
      antwortZeile("I\u2081 + I\u2082 ="),

      // ════════════════════════════════════════
      heading("Teil B: Maschenregel (2. Kirchhoff)", HeadingLevel.HEADING_2),

      aufgabeHeader(4, "Verst\u00e4ndnis Maschenregel", 2),
      p("Eine Batterie mit U = 9 V versorgt zwei Widerst\u00e4nde in Reihe."),
      p([normal("Am ersten Widerstand f\u00e4llt U"), sub("1"), normal(" = 3,5 V ab.")]),
      imgParagraph(img4, 320, 155),
      p([bold("Wie gro\u00df ist U"), sub("2"), bold("?")], { before: 80 }),
      mcOption("A", "12,5 V"), mcOption("B", "5,5 V"), mcOption("C", "3,5 V"), mcOption("D", "9,0 V"),

      aufgabeHeader(5, "Reihenschaltung dreier Widerst\u00e4nde", 4),
      p([normal("U"), sub("ges"), normal(" = 12 V versorgt drei Widerst\u00e4nde in Reihe:")]),
      imgParagraph(img5, 380, 155),
      p([bold("a) Berechne den Strom I.")], { before: 80 }), antwortZeile("I ="),
      p([bold("b) Berechne U"), sub("1"), bold(", U"), sub("2"), bold(", U"), sub("3"), bold(".")]),
      antwortZeile("U\u2081 ="), antwortZeile("U\u2082 ="), antwortZeile("U\u2083 ="),
      p([bold("c) \u00dcberpr\u00fcfe: U"), sub("1"), bold(" + U"), sub("2"), bold(" + U"), sub("3"), bold(" = U"), sub("ges"), bold("?")]),
      antwortZeile("Summe ="),

      aufgabeHeader(6, "Spannungsteiler", 3),
      p("Ein Spannungsteiler mit R\u2081 = 470 \u03A9 und R\u2082 = 330 \u03A9 in Reihe an U = 5 V."),
      imgParagraph(img6, 320, 155),
      p([bold("Berechne die Spannung U"), sub("2"), bold(" \u00fcber R"), sub("2"), bold(".")], { before: 80 }),
      hinweis("Spannungsteiler: U\u2082 = U \u00b7 R\u2082 / (R\u2081 + R\u2082)"),
      antwortZeile("U\u2082 ="),

      // ════════════════════════════════════════
      heading("Teil C: Gemischte Schaltungen", HeadingLevel.HEADING_2),

      aufgabeHeader(7, "Reihen-Parallel-Kombination", 5),
      p("R\u2081 = 100 \u03A9 in Reihe mit R\u2082 \u2016 R\u2083 (je 200 \u03A9). U = 12 V."),
      imgParagraph(img7, 370, 175),
      p([bold("a) Ersatzwiderstand R"), sub("23"), bold(" der Parallelschaltung?")], { before: 80 }), antwortZeile("R\u2082\u2083 ="),
      p([bold("b) Gesamtwiderstand R"), sub("ges"), bold("?")]), antwortZeile("R_ges ="),
      p([bold("c) Gesamtstrom I"), sub("ges"), bold("?")]), antwortZeile("I_ges ="),
      p([bold("d) Teilstr\u00f6me I"), sub("2"), bold(" und I"), sub("3"), bold("?")]),
      antwortZeile("I\u2082 ="), antwortZeile("I\u2083 ="),

      aufgabeHeader(8, "Wheatstone-Br\u00fcckenschaltung", 5),
      p("Zwei Spannungsteiler parallel an U = 10 V:"),
      imgParagraph(img8, 350, 185),
      p([bold("a) Strom I"), sub("oben"), bold(" im oberen Zweig?")], { before: 80 }), antwortZeile("I_oben ="),
      p([bold("b) Strom I"), sub("unten"), bold(" im unteren Zweig?")]), antwortZeile("I_unten ="),
      p([bold("c) Spannung U"), sub("AB"), bold(" zwischen A und B?")]),
      hinweis("U_AB = U_R\u2081 \u2212 U_R\u2083"), antwortZeile("U_AB ="),
      p([bold("d) Ist die Br\u00fccke abgeglichen?")]),
      mcOption("A", "Ja (U_AB = 0 V)"), mcOption("B", "Nein (U_AB \u2260 0 V)"),

      aufgabeHeader(9, "LED-Vorwiderstand", 4),
      p("Eine LED (U_LED = 2,1 V, I = 20 mA) an 9-V-Batterie:"),
      imgParagraph(img9, 320, 155),
      p([bold("a) Spannung U"), sub("R"), bold(" am Vorwiderstand?")], { before: 80 }), antwortZeile("U_R ="),
      p([bold("b) N\u00f6tiger Vorwiderstand R"), sub("V"), bold("?")]), antwortZeile("R_V ="),
      p([bold("c) N\u00e4chstgr\u00f6\u00dferer E12-Normwert?")]),
      mcOption("A", "330 \u03A9"), mcOption("B", "390 \u03A9"), mcOption("C", "470 \u03A9"), mcOption("D", "220 \u03A9"),

      // ════════════════════════════════════════
      //  LÖSUNGEN
      // ════════════════════════════════════════
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
        children: [new TextRun({ text: "L\u00f6sungen", bold: true, size: 36, font: "Arial" })] }),

      aufgabeHeader(1, "Knotenregel", 2),
      p([bold("B) 8 A"), normal(" \u2014 I\u2083 = I\u2081 + I\u2082 = 3 + 5 = 8 A")]),

      aufgabeHeader(2, "Vier Leiter", 3),
      p([normal("I\u2081 + I\u2083 = I\u2082 + I\u2084  \u21d2  2,5 + 3,2 = 1,8 + I\u2084  \u21d2  "), bold("I\u2084 = 3,9 A")]),

      aufgabeHeader(3, "Parallelschaltung", 4),
      p([normal("R_ges = 100\u00b7200/300 \u2248 66,7 \u03A9  |  U = 6\u00b766,7 = 400 V")]),
      p([bold("I\u2081 = 400/100 = 4 A  |  I\u2082 = 400/200 = 2 A")]),
      p([normal("Probe: 4 + 2 = 6 A \u2713")]),

      aufgabeHeader(4, "Maschenregel", 2),
      p([bold("B) 5,5 V"), normal("  \u2014  U\u2082 = 9 \u2212 3,5 = 5,5 V")]),

      aufgabeHeader(5, "Drei R in Reihe", 4),
      p([normal("R_ges = 60 \u03A9  |  "), bold("I = 0,2 A")]),
      p([bold("U\u2081 = 4 V, U\u2082 = 6 V, U\u2083 = 2 V"), normal("  |  Summe = 12 V \u2713")]),

      aufgabeHeader(6, "Spannungsteiler", 3),
      p([bold("U\u2082 = 5 \u00b7 330/800 \u2248 2,06 V")]),

      aufgabeHeader(7, "Gemischte Schaltung", 5),
      p([bold("a) R\u2082\u2083 = 100 \u03A9  |  b) R_ges = 200 \u03A9  |  c) I = 60 mA")]),
      p([bold("d) I\u2082 = I\u2083 = 30 mA"), normal(" (da R\u2082 = R\u2083)")]),

      aufgabeHeader(8, "Wheatstone", 5),
      p([bold("a) I_oben = 50 mA  |  b) I_unten = 50 mA")]),
      p([normal("U_R\u2081 = 2,5 V, U_R\u2083 = 5 V  \u21d2  "), bold("c) U_AB = \u22122,5 V")]),
      p([bold("d) B) Nein"), normal(", Br\u00fccke nicht abgeglichen")]),

      aufgabeHeader(9, "LED-Vorwiderstand", 4),
      p([bold("a) U_R = 6,9 V  |  b) R_V = 345 \u03A9  |  c) B) 390 \u03A9")]),
    ],
  }],
});

Packer.toBuffer(doc).then(buffer => {
  const path = "C:/Users/simon/OneDrive/Desktop/Claude/kirchhoff-klasse10-v2.docx";
  fs.writeFileSync(path, buffer);
  console.log(`Written: ${path} (${buffer.length} bytes)`);
});
