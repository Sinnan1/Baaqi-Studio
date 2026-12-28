# The Frame audit — partial, 27 December 2026
P1: A removed Wall Set still appears added and can send a customer to checkout without it. See detailed reproduction and evidence below.

P2: Set bag preparation remained pending for 52 seconds in one run.

Auto: import six JPEGs, fit 150 cm, apply Salon, crop frame 1, approve and add. “Preparing print 1 of 6” persisted ~52 s; bag stayed 0.
No error, cancel or ETA was visible. Host CPU was 100% and memory 91%; a later retry on the same loaded host completed in about 160 seconds; retest on a healthy machine.

P2: Applying the 150 cm fit changed moulding and price from walnut PKR 31,200 to filigree PKR 32,200. A warning covered lost edits; show the material and price delta too.

P2: In tablet Studio, the bag thumbnail was a placeholder while previews loaded. Requests took ~19–25 s under load, then the photo appeared. Show progress or retry and retest on a clean host.

## Evidence and test conditions
Chrome on Windows, http://127.0.0.1:3047; 27 December 2026. DevTools responsive emulation at 768 x 1024 and 390 x 844, plus desktop window. No order or payment submitted. The host was heavily contended (100% CPU, about 91% memory) after the six-photo test; timings are observations, not clean benchmarks.
Screenshots: D:\ChromeDownloads\127.0.0.1_3047_studio.png (tablet bag loading); D:\ChromeDownloads\127.0.0.1_3047_sets.png (mobile pair preparing); D:\ChromeDownloads\127.0.0.1_3047_sets (1).png (mobile bag). The original six-photo snip was not found; retry screenshots are listed below. Evidence remains in those locations.

## Checks completed
Mobile Pair: import two JPEGs, approve and add. The set completed in about 37 seconds on the loaded host. Bag showed two A3s PKR 17,800 plus the Studio A3 PKR 8,900, subtotal PKR 26,700. Quantity plus/minus correctly changed the Studio line and total. Thumbnails eventually loaded. This does not prove the six-photo run would never finish.
Wall fit: six photos yielded The Rhythm, 207.7 x 33 cm. A 120 cm wall had no fit; the suggested minimum was 137.2 x 50.6 cm. At 150 cm, The Salon left 6.4 cm on each side. The guide table and downloaded PREVIEW PDF agreed in this sample, including 5 cm gaps. Verify final guides and other layouts.

P3: The mobile set group offers Remove set but no obvious edit-crop link, unlike the separate Studio item. To reproduce, add a pair then open the bag. Offer an edit route without rebuilding the set. See sets (1).png.
Checkout display: Studio A3 PKR 8,900 plus Lahore delivery PKR 450 totalled PKR 9,350. No details or payment were submitted.

## Coverage and premium assessment
This is partial, not a release sign-off. Retest on an uncongested host, including failures, retries, all layouts, final PDFs, bag refresh/removal, checkout validation, keyboard and other browsers. Clear measurements and the preview guide are strengths; opaque waits, surprising finish changes and limited bag editing undermine the confidence expected of a premium framing journey.


P1 - Removed set still shown as added (mobile 390 x 844). Add a two-photo Pair, open Bag, Remove set, close Bag. Bag changed from 3 to 1 and subtotal from PKR 26,700 to 8,900, but Wall Sets still said "Set added - Go to checkout". Clicking it reached /checkout with only the Studio item. Expected: reset CTA to Add set after removal. Impact: a customer may proceed believing the set is included. Sync CTA with current bag; allow re-add. Evidence: D:\ChromeDownloads\127.0.0.1_3047_sets (2).png and D:\ChromeDownloads\127.0.0.1_3047_checkout.png.

P3 - Empty-frame bag verification: In mobile Studio, choose Woven Copper Tile, A3, Empty Frame and Add to Bag. The bag shows a brown dot rather than the frame profile. The name, size and PKR 5,800 are present, but the dot cannot verify the shape or ornament. Show a frame or corner thumbnail. Evidence: D:ChromeDownloads\127.0.0.1_3047_studio_moulding=woven-copper-tile.png.

P2 - Tracking provides no pending feedback before navigation. On mobile 390 x 844 open /track, enter INVALID and submit. On the overloaded host the enabled form remained unchanged while the request was pending; later /track/INVALID showed a coherent not-found page. Expected: disable repeat submission and show loading immediately. Retest on a clean host; this is not a measured service benchmark. Evidence: D:ChromeDownloads\127.0.0.1_3047_track.png.

P2 - Photo trust gap: Footer > Privacy & Terms says photos are used to preview and print and not shared, but gives no retention period or deletion process. This leaves a key personal-photo concern unanswered. Publish accurate lifecycle details, and link them at upload. Evidence: SKYDIVE_policy_full.png (full-page capture; sticky header artifact) and D:\ChromeDownloads\127.0.0.1_3047_policies.png.

P3 - Mixed units: On desktop Wall Sets > Fit my wall select inches and enter 60. The input converts correctly to 152.4 cm when switched back, but while inches is selected the set size and centred margins remain in cm. Show results in the chosen unit too. Evidence: D:\ChromeDownloads\127.0.0.1_3047_sets (3).png.

## Additional checks and limitations
Desktop 1440 x 900: Triptych selected 3 A4 portraits, PKR 17,400, 95.8 x 37.3 cm. Shuffle changed photo order and Auto moulding; Undo restored the prior sample. The guide showed each frame 28.6 x 37.3 cm at left 0, 33.6 and 67.2 cm, top 0. D:\ChromeDownloads\BAAQI-The-Triptych-guide.pdf opened as a one-page PREVIEW with matching dimensions and 5 cm gaps. It is not a final order guide.

Environment limitation: On /policies a Next.js development overlay reported an unexpected Turbopack error on the contended host. Reload recovered. Evidence: SKYDIVE_turbopack_error.png in this folder. Check the development server logs and retest on a clean host; do not infer a production outage from this one occurrence.

Visited: Home, Collection, Studio, Wall Sets, Guide, Craft, FAQ, Contact, Policies, Track and checkout. Responsive exploration was selective, not every route at every size. No order or payment was submitted.

Evidence correction: the six-photo snip was not found in Pictures\Screenshots. Retest and capture it.

P3 - Lock layout scope is unclear: On desktop Quartet with Auto, lock layout then shuffle. The grid stayed 2x2, but the finish, border, photo order and overall dimensions changed from 74.4 x 57 to 82 x 64.6 cm. Clarify that lock preserves arrangement only; offer separate finish and size locks or warn on dimension changes. Evidence: SKYDIVE_quartet_locked_before.png and D:\ChromeDownloads\127.0.0.1_3047_sets (4).png.

## Six-frame retry
On the same contended host, reran Auto with the six 01–06 landscape JPEGs, fitted 150 cm, applied Salon, set frame 1 to Fit, approved and added. This retry completed in about 160 seconds, BAG 2 to 8. The Salon was PKR 32,200 and subtotal PKR 46,900 with the two prior Studio items. This does not prove the original 52-second attempt would never finish. Evidence: D:\ChromeDownloads\127.0.0.1_3047_sets (6).png and (7).png show stages 1 and 6.

## P2 - Set bag previews can fail without recovery feedback
Repro: On desktop, add a six-photo Auto set, then open the bag at 768px responsive width. Three of six images showed broken-image/Frame text; Network showed three preview requests returning HTTP 500 while three succeeded. The group price was PKR 32,200 and subtotal PKR 46,900 matched the two existing Studio items. Evidence: D:\ChromeDownloads\127.0.0.1_3047_sets (8).png. Closing and reopening the bag reissued the three requests; all returned 200 after roughly 31-41 seconds under heavy host load. This was transient, not proven persistent. Show a clear failure state and retry; investigate the 500s and retest on a clean host.

## Wall-fit price/style evidence
In a related 768px retest, Auto Rhythm with six 5x7 frames was PKR 21,600. Entering 140 cm suggested Salon and warned that frame edits would be replaced, but showed no finish or price delta before Apply. After Apply, the set was White & Gold Filigree 25 mm and PKR 32,200. The price delta includes size/layout changes, not just finish. Evidence in D:\ChromeDownloads: 127.0.0.1_3047_sets (9).png before, (10).png proposal, (11).png after (same prefix).

# P2 - Refresh loses the current wall configuration
Repro: On the heavily contended desktop host, configure the six-photo Salon set and refresh /sets. The unsaved wall configuration reset to the default Centrepiece without a warning. The shopping bag eventually rehydrated with eight items, including the six-frame Salon set, subtotal PKR 46,900. Preserve the in-progress configuration across reloads or warn before it is lost; retest on a clean host. Evidence: D:\ChromeDownloads\127.0.0.1_3047_sets (11).png (before refresh) and D:\ChromeDownloads\127.0.0.1_3047_sets (12).png (retained bag after refresh).