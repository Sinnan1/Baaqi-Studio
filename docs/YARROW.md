# Yarrow Weddings integration plan

[README](../README.md) · [Current application](ARCHITECTURE.md) · [Project handoff](HANDOFF.md)

**Historical proposal.** See [pilot progress and Phase 7 TODO](YARROW_PROGRESS.md) for the implementation through Phase 6. The walkthrough below is illustrative. Live rollout remains pending.

## Yarrow first pilot

Open the [local lightbox walkthrough](yarrow-preview.html) in a browser. Try Like or Star, frame the photo, add it to the bag and move to another photo. The walkthrough uses local samples and illustrative prices. It stops at bag review. Refresh to reset.

The supplied gallery redirected to photographer sign-in. The layout reference is the local Yarrow component `frontend/components/photo/photo-lightbox.tsx`. Verify against the signed-in desktop and mobile portal before shipping.

1. **Start with the lightbox.** Place Frame this photo beside PhotoActions below the filmstrip. Keep it independent of the proofing lock and check ordering eligibility separately. Preserve each studio's labels and shortcuts. Never open a sales prompt on Like or Star. Show Framing by BAAQI inside the configurator. On narrow screens keep the actions visible and put the bag in the header.
2. **Test one complete selection.** Behind a gallery flag, open a native panel with the current preview and photo ID. Pause gallery gestures and shortcuts while open. Close or add to return to that exact image. Verify this with two photos, different crops, a locked proofing session and a guest. If framing fails, browsing must still work.
3. **Connect the server SDK.** Use the private transfer rules below. Recheck photo access and price at submission. Test revoked access, expired grants and duplicate retries before enabling checkout.
4. **Pilot checkout in sandbox.** Verify one payment for two prints, cancellation and return, print review, attribution and one order in BAAQI admin. Confirm the payment domain and run a physical test order before rollout.

## Customer experience

A viewer can buy a framed print from the current photo without losing their place in the gallery. Anyone who can view that photo can order, including shared-link guests with downloads disabled. Existing download permissions remain unchanged.

1. **Frame this Photo** opens a native Yarrow modal over the current image. Show a live preview with BAAQI's available frames.
2. **Configure the print.** Choose size, orientation and quantity. Fill allows drag and zoom to cover the opening. Fit preserves the whole image with white borders where needed. Reconfirm the composition after size or orientation changes.
3. **Buy Now** checks out the current item. **Add to Cart** lets the viewer continue browsing and combine different photos into one payment and delivery. The proposed Buy Now behavior preserves the saved cart.
4. **Confirm delivery and pay.** Collect contact and delivery details, show the final crops, shipping and total, then offer Safepay Raast and cards. Keep the lightbox open while the buyer approves a bank request.
5. **Return to the gallery.** Show the order code and tracking link after verified payment. BAAQI sends a confirmation email. Closing the wizard restores the same photo and keyboard focus.

## Ownership and boundaries

| Owner | Responsibility |
| --- | --- |
| Yarrow browser | Native lightbox action, wizard, preview, cart and provider-hosted payment fields |
| Yarrow backend | Recheck gallery access, authorize each photo and call BAAQI through a small server-side TypeScript SDK |
| BAAQI | Own catalog, pricing, availability, private imports, print files, orders, payments, tracking, emails and staff review |
| Safepay | Process payment and report verifiable results to BAAQI |

The integration serves Yarrow only. Keep merchant credentials, object grants and API secrets off the client. Scope guest carts to a private session and gallery. A gallery link must never reveal another person's cart.

## Photo and review rules

- Start a private background transfer on Add to Cart. For Buy Now, begin while the buyer enters delivery details. Yarrow authorizes the exact object. BAAQI imports the original through a short-lived, restricted grant. A failed transfer must be retryable or removable before payment.
- Save placement relative to the oriented photo and frame opening. Apply the crop before downsizing. Use the actual printed image dimensions to calculate effective resolution. White borders do not add image pixels.
- **Below 150 DPI**, allow payment and flag the item. One flagged item holds the entire paid order until staff clear every flag. Block print export and production transitions on the server. Exactly 150 DPI passes.
- Show the review notice before payment and in the confirmation. Keep payment status separate from the review hold. Obtain buyer approval for composition changes.
- Delete abandoned temporary artwork after **24 hours of cart inactivity**. Recheck references and pending payments before deletion. Protect paid orders and Yarrow originals. The paid-file retention period remains undecided.
- Remove wedding previews and personal information from public code-only tracking responses before launch. Give buyers a private tracking link.

## Proposed build sequence

The API names and infrastructure choices below still need implementation tests. The current [standalone routes](ARCHITECTURE.md) remain separate.

1. **Test Safepay.** Verify merchant approval for the Yarrow domain. Exercise QR, mobile Request to Pay, card challenges, cancellation and return on mobile and desktop. A forced checkout redirect conflicts with the intended flow. Revisit the provider or launch scope if that occurs.
2. **Define the contract.** Under a proposed `/api/yarrow/v1` prefix, cover catalog reads, artwork creation and status, quotes, orders, payment attempts and tracking. Test authorization and duplicate requests with shared fixtures. Use checkout keys to prevent duplicate orders.
3. **Prepare BAAQI.** Reuse `partnerSource`, `YARROW_IMPORT`, `sourcePhotoKey`, `cropJson` and `printFileKey`. Add import state, expiry, quality decisions, unique payment references and a durable email queue. Keep the standalone manual payment workflow intact.
4. **Build the wizard.** Use the shared Yarrow lightbox in `frontend/components/photo/photo-lightbox.tsx` and enable the action from `frontend/src/app/gallery/[id]/page.tsx`. Suspend gallery shortcuts while the modal is open. Test touch, keyboard navigation and focus restoration.
5. **Reconcile checkout.** Recheck prices, availability, permissions and artwork before charging. Verify the provider, amount, currency, order and capture state on BAAQI. Reconcile delayed notifications before retrying. A closed browser must not prevent confirmation.
6. **Complete fulfilment.** Show flagged items to staff, send one confirmation per paid order, retry failed email delivery and verify tracking privacy. Do not treat an email failure as a payment failure.
7. **Pilot and roll back.** Enable one internal gallery first. Compare a physical proof to the preview. If the pilot fails, disable new orders while keeping reconciliation, tracking, fulfilment and paid artwork available.

## Pilot acceptance test

Use a guest link with downloads disabled. Buy two different photos in one cart, with one crop below 150 DPI. Verify a single charge, one email, a hold on both prints and a return to the same photo. Approve the flagged print and confirm the whole order becomes eligible for production.

Repeat with Buy Now, revoked access, expired artwork, duplicate payment notifications and a decline followed by retry. Confirm abandoned artwork expires while paid files remain available.

The original [product brief](https://chatgpt.com/space/page_dd715af623948191982187b3ecfddea5) and [implementation plan](https://chatgpt.com/space/page_f966ac839b988191a9508bc99fbf4afe) contain the planning history. They require access to the original workspace.
