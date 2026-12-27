import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { cm, dimensions, type Plan } from "./dimensions";

import { validMounts, type Mounts } from "./purchased";

type Reference = { code: string; id: string; mounts?: Mounts };
const reference = (r: Reference) => r.code + "   /   SET " + r.id.slice(0,8).toUpperCase();

export async function guidePdf(plan: Plan, order?: Reference) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("BAAQI | " + plan.name + " hanging guide");
  let page = pdf.addPage([595, 842]);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const ink = rgb(.14, .12, .11), wine = rgb(.42, .12, .15);
  const text = (value: string, x: number, top: number, size = 10, font = sans, color = ink) =>
    page.drawText(value.replace(/[^ -~×·’]/g, " "), { x, y: 842 - top, size, font, color });
  const rule = (top: number) => page.drawLine({ start: { x: 40, y: 842 - top }, end: { x: 555, y: 842 - top },
    thickness: .6, color: rgb(.8, .77, .72) });
  text("B A A Q I", 40, 48, 19, serif, wine);
  text(order ? reference(order) : "H A N G I N G   G U I D E    /    P R E V I E W", 348, 47, 8);
  rule(64);
  text(plan.name, 40, 108, Math.min(32, 510 / serif.widthOfTextAtSize(plan.name.replace(/[^ -~]/g," "),1)), serif);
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
  if (order?.mounts && validMounts(plan, order.mounts)) {
    page = pdf.addPage([595,842]);
    text("B A A Q I",40,48,19,serif,wine);
    text(reference(order),348,47,8);
    rule(64);
    text("Verified hanging points",40,109,28,serif);
    text("Measure from the same top-left arrangement origin as page one. All distances below are in mm.",40,142);
    text("For paired mounts, points run left to right as viewed from the front. Wire is measured under load.",40,163);
    ["FRAME", "HARDWARE", "RIGHT FROM ORIGIN", "DOWN FROM ORIGIN"].forEach((v,i) =>
      text(v,[40,120,260,418][i],210,9,sans,wine));
    let top = 222;
    for (const mount of order.mounts) {
      const f = plan.frames[mount.slot-1];
      rule(top);
      for (const point of mount.points) {
        [f.number, mount.kind, String(f.x+point.x), String(f.y+point.y)].forEach((v,i) =>
          text(v,[40,120,260,418][i],top+21,11));
        top += 35;
      }
    }
    text("Match each numbered label to the diagram. Check physical hardware before marking the wall.",40,735);
    text("Reference points only. This page is not a full-size drilling template.",40,765,10,sans,wine);
  }
  return pdf.save();
}

export async function labelPdf(plan: Plan, order: Reference) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595,842]);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const wine = rgb(.42,.12,.15);
  plan.frames.forEach((f,i) => {
    const x = 32 + (i%2)*270, y = 590 - Math.floor(i/2)*253;
    page.drawRectangle({x,y,width:260,height:228,borderWidth:.5,borderColor:rgb(.65,.62,.58)});
    const line = (value: string, dy: number, size: number) =>
      page.drawText(value.replace(/[^ -~×]/g," "), {x:x+18,y:y+dy,font,size,color:wine});
    line("B A A Q I",196,14);
    line("TOP",164,10);
    page.drawLine({start:{x:x+130,y:y+151},end:{x:x+130,y:y+182},thickness:2,color:wine});
    for (const side of [-1,1]) page.drawLine({start:{x:x+130,y:y+182},end:{x:x+130+side*8,y:y+173},thickness:2,color:wine});
    line("Frame " + f.number + " of " + plan.frames.length,112,24);
    line(reference(order),85,10);
    line(f.print.slice(0,34),61,10);
    line("Outer " + f.w + " × " + f.h + " mm",40,10);
    line(order.id,16,8);
  });
  return pdf.save();
}
