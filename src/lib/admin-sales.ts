type Sale = {
  paymentVerifiedAt: Date | null;
  totalPkr: number;
  items: { mouldingName:string|null; finishTag:string|null; sizeCode:string|null; quantity:number }[];
};

export function summarizeSales(orders: Sale[], days:number, end:number) {
  const day = 86400000;
  const start = end-days*day;
  const revenue = Array<number>(days).fill(0);
  const units = { mouldingName:new Map<string,number>(), finishTag:new Map<string,number>(), sizeCode:new Map<string,number>() };
  let previous = 0;
  let count = 0;
  for (const order of orders) {
    const time = order.paymentVerifiedAt?.getTime();
    if (time == null || time>=end || time<start-days*day) continue;
    if (time<start) {
      previous += order.totalPkr;
      continue;
    }
    count++;
    revenue[Math.floor((time-start)/day)] += order.totalPkr;
    for (const item of order.items) {
      for (const key of ["mouldingName","finishTag","sizeCode"] as const) {
        const name = item[key] || "Unspecified";
        units[key].set(name,(units[key].get(name) || 0)+item.quantity);
      }
    }
  }
  const rank = (map:Map<string,number>)=>Array.from(map).sort((a,b)=>b[1]-a[1]).slice(0,5);
  return { start, revenue, previous, count, frames:rank(units.mouldingName), finishes:rank(units.finishTag), sizes:rank(units.sizeCode) };
}

export type SalesReport = ReturnType<typeof summarizeSales>;
