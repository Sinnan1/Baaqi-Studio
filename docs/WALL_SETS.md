# Wall Sets handoff

Implementation through commit `5baa3c8` on `feature/yarrow-catalog`. The implementation is on GitHub. Live deployment and production checkout verification remain open.

**Next milestone:** make the hanging guide available after purchase. The current PDF is a browser-generated preview. Customers can already order grouped sets.

## Completed

| Area | What works |
| --- | --- |
| Room Wall | `/sets` shows a calibrated 16:9 scene, six WebP sample photos, five curated editions and Auto. Layouts account for frame faces, gaps and plant clearance. Four-inch mouldings are excluded from Wall Sets. |
| Curator Brain | Customers select 2–6 photos. Local analysis informs orientation, placement, crop, colour, contrast, moulding and border choices. Shuffle, Undo, Lock layout and individual edits are available. |
| Save and share | Saved looks belong to the current workspace and can disappear when the photo collection or edition changes. Share links reopen a sample arrangement with the base finish and border. Fitted links encode the arrangement footprint. Customer photos, private wall dimensions and individual crop edits stay out of the URL. |
| Purchase | Live pricing, size breakdown, print approval, sequential production uploads on Add to Bag, grouped Bag and checkout. Confirmation, tracking and Admin use numbered slot labels. |
| Mobile | Below 768 px the wall sticks below the header, set sizes and finishes swipe horizontally, and the bottom bar keeps the total and action visible. Auto stays pinned across viewports. |
| Performance | Static prerendering, preloaded active textures, lossless WebP wall previews, lazy corner swatches and a shared texture cache. New catalog versions can use the media service when no bundled preview matches. |

## Wall fitting and guides

**Phase 1 complete.** Open **Fit my wall** below the preview. Enter clear width and optional height in cm, inches or feet. The fitter considers smaller in-stock prints and checks the outer arrangement against both the entered limits and the calibrated scene. The room photograph keeps its scale. If nothing fits, change the dimensions, reduce the frame count or reset. The last applied measurements can be reused on the same browser through local storage.

**Phase 2 complete.** The same dialog shows a live numbered diagram, centred clearances, an expandable measurement table and an A4 PDF download. The PDF can describe a proposed layout before Apply. Download it again after changing the final design.

**Coordinate convention:** stored slot coordinates are in room millimetres. The guide subtracts the minimum frame X and Y, then reports offsets in centimetres from the arrangement's top-left corner to each frame's outer top-left corner. Side clearance is half the unused width. Vertical clearance requires a supplied height. The diagram is proportional. It provides frame edges only and cannot be used as a drilling template.

## Remaining work

### Phase 3 — Purchased guides

- [ ] Audit the existing per-item print snapshots and reuse the set ID, slot, position, print dimensions and face width. Decide how to persist the optional available wall dimensions, guide version and any missing geometry once per purchased set.
- [ ] Generate the guide from the validated purchase snapshot. Confirm a later catalog or layout change cannot alter a historical guide.
- [ ] Add authorized downloads to confirmation, order tracking and Admin. Keep separate sets in the same order distinct. Handle older orders with incomplete geometry without inventing measurements.
- [ ] Test a mixed Bag with a standalone frame and two sets through sandbox checkout. Reconcile totals, frame numbering, print files and PDF measurements after reopening the order.

### Phase 4 — Workshop mounting and labels

- [ ] Ask the workshop which sizes and orientations use a single hanger, paired rings or wire. Record actual offsets from the outer edges, spacing, tolerances and wire position under load where relevant.
- [ ] Confirm hardware on each manufactured frame before adding mounting points. Keep the edge-only guide when measurements are missing.
- [ ] Produce matching back labels with order reference, set ID, slot number, total count and top direction. Validate one physical installation against the PDF before releasing drilling coordinates.

### Release checks

- [ ] Repeat the network capture on the deployed URL with a cold cache. Check HTML response time, rail transfer sizes, duplicate requests and time until the complete wall appears.
- [ ] Check real-device touch scrolling, safe-area spacing, PDF download and sharing on iOS and Android.
- [ ] Confirm the deployed branch and run the sandbox order checks above with isolated services. See [Setup](SETUP.md) and [Safepay](SAFEPAY.md).

## Verification recorded on the implementation branch

TypeScript, targeted ESLint, production build and 15 Bag, crop and wall-fit tests passed. Chromium checks covered 360×740, 390×844, 1366×768 and 1440×900, 2–6 photos, constrained shuffles, a shared fitted layout, no-fit handling and opening the downloaded PDF.

At 5 Mbps and 100 ms simulated latency the local development wall render improved from 18.8 s to 4.2 s. The optimized local production build measured 1.77 s with about 108 KB of initial rail requests. These measurements do not establish live Vercel performance.

Run from the repository root with the project's isolated test settings.

```powershell
node --import tsx --test scripts/bag.test.ts scripts/crop.test.ts scripts/wall-fit.test.ts
npm run typecheck
npx eslint src/app/sets src/lib/sets scripts/wall-fit.test.ts
npm run build
```

## Where to resume

- [Configurator](../src/app/sets/WallSets.tsx), [fit dialog](../src/app/sets/WallFit.tsx) and [purchase controls](../src/app/sets/SetShop.tsx)
- [Layouts](../src/lib/sets/layout.ts), [curation](../src/lib/sets/curator.ts), [geometry](../src/lib/sets/dimensions.ts) and [PDF](../src/lib/sets/hanging-pdf.ts)
- [Bag line creation](../src/lib/sets/shop.ts), [composition validation](../src/lib/sets/line.ts) and [orders](../src/lib/orders.ts)
- [Regression tests](../scripts/wall-fit.test.ts)
