import test from "node:test";
import assert from "node:assert/strict";
import { summarizeSales } from "../src/lib/admin-sales";

test("verified sales use separate rolling periods and count units, not lines", () => {
  const day = 86400000;
  const end = Date.UTC(2026, 11, 25);
  const sale = (age:number, totalPkr:number) => ({
    paymentVerifiedAt: new Date(end-age*day),
    totalPkr,
    items: [{ mouldingName:"Oak", finishTag:"Gold", sizeCode:"A4", quantity:2 }],
  });
  const result = summarizeSales([
    sale(14,100), sale(7,200), sale(0.1,300), sale(0,400), sale(15,500),
    {...sale(1,600),paymentVerifiedAt:null},
  ],7,end);
  assert.equal(result.previous,100);
  assert.equal(result.count,2);
  assert.deepEqual(result.revenue,[200,0,0,0,0,0,300]);
  assert.deepEqual(result.frames,[["Oak",4]]);
  assert.deepEqual(result.finishes,[["Gold",4]]);
  assert.deepEqual(result.sizes,[["A4",4]]);
});
