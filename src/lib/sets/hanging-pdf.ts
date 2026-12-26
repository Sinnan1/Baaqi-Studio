import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { cm, dimensions, type Plan } from "./dimensions";

export async function guidePdf(plan: Plan) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("BAAQI | " + plan.name + " hanging guide");
  const page = pdf.addPage([595, 842]);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const ink = rgb(.14, .12, .11), wine = rgb(.42, .12, .15);
  const text = (value: string, x: number, top: number, size = 10, font = sans, color = ink) =>
    page.drawText(value, { x, y: 842 - top, size, font, color });
  const rule = (top: number) => page.drawLine({ start: { x: 40, y: 842 - top }, end: { x: 555, y: 842 - top },
    thickness: .6, color: rgb(.8, .77, .72) });
  text("B A A Q I", 40, 48, 19, serif, wine);
  text("H A N G I N G   G U I D E    /    P R E V I E W", 368, 47, 8);
  rule(64);
  text(plan.name, 40, 108, 32, serif);
  text(dimensions(plan) + " overall   /   " + plan.frames.length + " framed prints", 40, 132, 11);
  const scale = Math.min(490 / plan.width, 218 / plan.height);
  const start = (595 - plan.width * scale) / 2;
  for (const f of plan.frames) {
    const width = f.w * scale, height = f.h * scale;
    const x = start + f.x * scale;
    const y = 842 - 265 + (plan.height / 2 - f.y - f.h) * scale;
    page.drawRectangle({ x, y, width, height, color: rgb(.97,.96,.93), borderWidth: 1.4, borderColor: wine });
    text(f.number, x + (width - serif.widthOfTextAtSize(f.number, 16)) / 2, 847 - y - height / 2, 16, serif, wine);
  }
  const clearance = plan.side == null ? "Choose the top-left corner of the full arrangement as your starting point."
    : "Centre the set with " + cm(plan.side) + " cm on each side" +
      (plan.above == null ? "." : " and " + cm(plan.above) + " cm above and below.");
  text(clearance, 40, 408, 11);
  rule(424);
  text("Frame positions", 40, 455, 21, serif);
  text("All measurements in cm, from the top-left corner of the arrangement to each frame’s outer edges.", 40, 476);
  const columns = [40, 98, 280, 418, 500];
  ["SLOT", "PRINT", "OUTER W × H", "LEFT", "TOP"].forEach((v,i) => text(v,columns[i],507,9,sans,wine));
  plan.frames.forEach((f,i) => {
    rule(516 + 26*i);
    [f.number, f.print, cm(f.w) + " × " + cm(f.h), String(cm(f.x)), String(cm(f.y))].forEach((v,j) => {
      const label = v.replace(/[^ -~×]/g, " ");
      text(label, columns[j], 534 + i*26, Math.min(10, 170 / sans.widthOfTextAtSize(label, 1)));
    });
  });
  rule(678);
  text("Before hanging", 40, 713, 21, serif);
  text("1. Mark a level top edge and a vertical left edge for the entire arrangement.", 40, 737);
  text("2. Measure right and down from that same origin for every numbered frame.", 40, 756);
  text("3. Check the outlines against the actual frames and measure each hanger separately.", 40, 775);
  text("Frame edges only. No drill points. Diagram is proportional, not a full-size template.", 40, 809, 10, sans, wine);
  return pdf.save();
}
