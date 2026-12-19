# BAAQI (باقی) — Impeccable Critique Snapshot

- **Date:** 2026-12-19
- **Targets:** `/` (Landing Page) & `/studio` (Framing Studio)
- **Method:** Dual-agent (`research` Design Review + `browser` Live Desktop/Mobile Audit)
- **Design Health Score:** **16 / 40** (strong `/` direction; `/studio`, upload lifecycle, and prepaid trust need hardening)

---

## Nielsen's 10 Heuristics

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2 | `Added to Bag` flashes 1.8s, but photo uploads lack progress, filename, DPI, or dimension feedback. |
| 2 | Match System / Real World | 2 | Wholesale SKUs (`ZZ 26A-GL`, `ZZ 26A-CO`, `ZZ 88-BR`), `"Placeholder PKR pricing"`, and `"Depth Relief"` leak into buyer UI. |
| 3 | User Control & Freedom | 2 | No clear/remove button for uploaded photos, no undo on bag removal, no `Escape` close on `BagDrawer`. |
| 4 | Consistency & Standards | 2 | `/` uses CSS tokens & Boska; `/studio` & `BagDrawer` hardcode `#f6f5f1`/`#141413` and `font-serif`. |
| 5 | Error Prevention | 1 | Zero upload validation (MIME/size/DPI/aspect ratio); `URL.createObjectURL` blobs break on reload in `localStorage`. |
| 6 | Recognition Rather Than Recall | 2 | Studio moulding tiles lack visible names on mobile; size buttons hide prices; empty frames in `BagDrawer` render 9px text instead of a swatch. |
| 7 | Flexibility & Efficiency | 1 | Deep links work, but no finish memory across family switches or bundle/set flows. |
| 8 | Aesthetic & Minimalist Design | 3 | `/` is disciplined and dramatic; `/studio` slips into cramped `10–11px` micro-type and mixes renderer toggles with checkout controls. |
| 9 | Error Recovery | 0 | Zero inline validation, error messages, or recovery paths for corrupt, low-res, or expired-blob uploads. |
| 10 | Help & Documentation | 1 | No FAQ, delivery SLA, glass-breakage guarantee, atelier address, or WhatsApp concierge. |

---

## Priority Issues Backlog

### P0 — Prepaid Trust & Production-Readiness Leaks
- Remove `"Placeholder PKR pricing"` under `/studio` CTA.
- Move wholesale supplier SKU codes (`ZZ 26A-GL`, `ZZ 26A-CO`, `ZZ 88-BR`) into an internal `sku` field. *(Fixed in this pass)*
- Remove `"Epson L18050"` from `layout.tsx` meta description. *(Fixed in this pass)*
- Add reassurance strip (breakage replacement, Lahore/Nationwide dispatch ETA, WhatsApp concierge).
- Replace recycled `#craft` imagery with real workshop/packaging photography when ready.

### P1 — Upload Validation & Ephemeral `blob:` Lifecycle
- Validate MIME type, file size, pixel dimensions vs. target print size (warn if low DPI or aggressive crop).
- Show filename, resolution status, and `Replace / Remove`.
- Persist uploads via IndexedDB/DataURL (until Backblaze B2 / Cloudflare R2 is wired).

### P1 — Bidi Footer Flip & Hero Watermark Overflow
- Isolate `باقی` inside `<bdi dir="rtl">باقی</bdi>` with LRM so `© 2026 BAAQI (باقی).` never flips the closing parenthesis. *(Fixed in this pass)*
- Constrain/compose the hero `باقی` calligraphy so it frames `BAAQI` intentionally with zero overlap on copy/CTAs. *(Fixed in this pass)*

### P1 — Design-Token Disconnect (`/studio` & `BagDrawer`)
- Refactor `/studio` & `BagDrawer` onto `globals.css` tokens (`--paper`, `--stone`, `--ink`, `--ink-soft`, `--brass`).
- Add subtle `activeFamily.urduName` pairing inside `/studio`.
- Lift micro-labels to `>=12px`, render `FrameSwatch` for empty frames in `BagDrawer`, add `Escape` close + `role="dialog"`.

### P2 — Studio Cognitive Load, Inline Size Pricing & Mobile Touch Targets
- Add visible short names under the 4 moulding tiles.
- Show unit price directly inside size buttons (`5×7 · PKR 3,600`).
- Hide or move `Depth Relief` / `Glass Sheen` toggles off the purchase sidebar.
- Raise mobile tap targets (`>=44px` height/padding) across `/` and `/studio` (`12` controls on `/` and `18` on `/studio` currently `<44px`).

---

## Verified Browser Checks (2026-12-19)
- **Console Errors:** 0 on `/` and `/studio`.
- **Network:** `/` `35/35` HTTP 200; `/studio` `50/50` HTTP 200.
- **Webfonts:** `Boska`, `Satoshi`, and `Noto Nastaliq Urdu` all loaded cleanly.
- **Horizontal Overflow:** None at `1440×900` or `390×844`.
- **Moulding Library Urdu Mapping:** All 4 cards correctly paired (`Woven Tile / بُناوٹ`, `Rounded Wood / اخروٹ`, `Baroque Scroll / نقشِ کہن`, `Distressed Pewter / کہنہ چاندی`).
- **Focus Rings:** Visible amber/gold focus outlines verified.

## Pricing Reminder
- Re-check `PKR 2,400 / 3,600` (`5×7` empty/framed) placeholder prices against 4-layer 5-ply box, EPE corner guards, Safepay MDR, and courier cost so margins reflect a luxury Lahore atelier.
