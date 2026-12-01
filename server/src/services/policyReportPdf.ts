import { existsSync } from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

type PdfDoc = InstanceType<typeof PDFDocument>;

const navy = '#0b2545';
const gold = '#FFB900';
const mist = '#f4f7fb';
const ink = '#334155';
const pageWidth = 1190.55;
const pageHeight = 841.89;

export type PolicyReportPdfGroup = {
  title: string;
  columns: string[];
  rows: string[][];
};

export type PolicyReportPdfInput = {
  companyName: string;
  telephone: string;
  email: string;
  address: string;
  topic: string;
  subtitle: string;
  groups: PolicyReportPdfGroup[];
};

function assetPath(...parts: string[]) {
  const relative = path.join(...parts);
  const candidates = [
    path.resolve(process.cwd(), 'client', 'public', relative),
    path.resolve(process.cwd(), '..', 'client', 'public', relative),
  ];
  return candidates.find((candidate) => existsSync(candidate));
}

function paintWatermark(doc: PdfDoc) {
  const mark = assetPath('logo.png');
  if (!mark) return;
  const size = 280;
  doc.save();
  doc.opacity(0.08);
  doc.image(mark, (pageWidth - size) / 2, (pageHeight - size) / 2, { fit: [size, size] });
  doc.restore();
}

function headerArt(doc: PdfDoc, file: string | undefined, x: number, y: number, size: number) {
  doc.roundedRect(x, y, size, size, 8).fill('#ffffff');
  if (!file) return;
  doc.image(file, x + 4, y + 4, { fit: [size - 8, size - 8], align: 'center', valign: 'center' });
}

function headerPhoto(doc: PdfDoc, file: string | undefined, x: number, y: number, photoWidth: number, photoHeight: number) {
  doc.save();
  doc.roundedRect(x, y, photoWidth, photoHeight, 8).clip();
  if (file) doc.image(file, x, y, { cover: [photoWidth, photoHeight], align: 'center', valign: 'center' });
  else doc.rect(x, y, photoWidth, photoHeight).fill('#ffffff');
  doc.restore();
}

export function renderPolicyReportPdf(input: PolicyReportPdfInput) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: [pageWidth, pageHeight], margin: 16 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = 16;
    const usable = pageWidth - 32;
    const headerHeight = 78;
    const logo = assetPath('logo.png');
    const photo = assetPath('covers', 'header-bmw.jpg');
    let pageNumber = 1;

    const paintBanner = (continued: boolean) => {
      paintWatermark(doc);
      doc.rect(0, 0, pageWidth, headerHeight).fill(navy);
      doc.rect(0, headerHeight, pageWidth, 4).fill(gold);
      headerArt(doc, logo, 14, 12, 54);
      headerPhoto(doc, photo, pageWidth - 132, 12, 118, 54);
      const titleX = 78;
      const titleWidth = pageWidth - 132 - 10 - titleX;
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(continued ? 12 : 15).text(input.companyName || 'UN Insurance Brokers', titleX, continued ? 16 : 12, {
        width: titleWidth,
        align: 'center',
        lineBreak: false,
      });
      doc.fillColor(gold).font('Helvetica-Bold').fontSize(continued ? 10 : 12).text(input.topic.toUpperCase(), titleX, continued ? 34 : 32, {
        width: titleWidth,
        align: 'center',
        lineBreak: false,
      });
      if (!continued && input.subtitle) {
        doc.fillColor('#ffffff').font('Helvetica').fontSize(8).text(input.subtitle, titleX, 52, { width: titleWidth, align: 'center', lineBreak: false });
      }
    };

    const paintFooter = () => {
      const footer = [input.companyName, input.telephone, input.email, input.address, `Page ${pageNumber}`].filter(Boolean).join('   ·   ');
      doc.fillColor('#64748b').font('Helvetica').fontSize(7).text(footer, left, pageHeight - 22, { width: usable, align: 'center', lineBreak: false });
    };

    const drawColumns = (titles: string[], y: number) => {
      const width = usable / titles.length;
      const height = titles.length > 16 ? 26 : 18;
      doc.rect(left, y, usable, height).fill(navy);
      titles.forEach((title, index) => {
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(titles.length > 16 ? 5.5 : 7).text(title, left + index * width + 2, y + 3, {
          width: width - 4,
          height: height - 4,
          ellipsis: true,
        });
      });
      return { y: y + height, width, headerHeight: height };
    };

    paintBanner(false);
    let y = headerHeight + 16;

    input.groups.forEach((group, groupIndex) => {
      const rows = group.rows.length > 0 ? group.rows : [['No policies match these filters.']];
      if (groupIndex > 0) y += 16;
      if (y > pageHeight - 80) {
        paintFooter();
        pageNumber += 1;
        doc.addPage({ size: [pageWidth, pageHeight], margin: 16 });
        paintBanner(true);
        y = headerHeight + 16;
      }
      doc.fillColor(navy).font('Helvetica-Bold').fontSize(11).text(group.title, left, y, { width: usable, lineBreak: false });
      y += 16;
      let table = drawColumns(group.columns, y);
      y = table.y;
      rows.forEach((row, rowIndex) => {
        const values = group.columns.map((_, index) => (row[index] || '').trim() || '—');
        const fontSize = group.columns.length > 16 ? 5.5 : 7;
        doc.font('Helvetica').fontSize(fontSize);
        const textHeight = Math.max(...values.map((value) => doc.heightOfString(value, { width: table.width - 4 })));
        const rowHeight = Math.min(28, Math.max(12, textHeight + 3));
        if (y + rowHeight > pageHeight - 32) {
          paintFooter();
          pageNumber += 1;
          doc.addPage({ size: [pageWidth, pageHeight], margin: 16 });
          paintBanner(true);
          y = headerHeight + 16;
          table = drawColumns(group.columns, y);
          y = table.y;
        }
        const total = values[0] === 'Total';
        if (total) doc.rect(left, y, usable, rowHeight).fill('#e8eef6');
        else if (rowIndex % 2 === 0) doc.rect(left, y, usable, rowHeight).fill(mist);
        doc.rect(left, y, usable, rowHeight).strokeColor('#d6e0ec').lineWidth(0.3).stroke();
        values.forEach((value, index) => {
          doc.fillColor(total || index === 0 ? navy : ink).font(total || index === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(fontSize).text(value, left + index * table.width + 2, y + 2, {
            width: table.width - 4,
            height: rowHeight - 3,
            ellipsis: true,
          });
        });
        y += rowHeight;
      });
    });

    paintFooter();
    doc.end();
  });
}
