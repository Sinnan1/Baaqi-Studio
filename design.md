# BAAQI · باقی

BAAQI prints photographs and makes custom frames in Lahore. The storefront should feel like browsing a print collection. In the Studio, the customer’s photograph takes centre stage. Keep the crop, frame finish and price easy to judge at every step.

This guide covers the customer-facing site. The values below come from the current styles. Use the linked components as references when extending a page.

## Colour and materials

Use the variables in [globals.css](src/app/globals.css). Keep large surfaces warm and quiet so the photograph supplies most of the colour.

| CSS variable | Value | Use |
| --- | --- | --- |
| `--paper` | `#F5F2EB` | Page background, mobile menu, light text on ink |
| `--stone` | `#E5E0D5` | Preview backing and quiet hover fills |
| `--stone-deep` | `#DAD3C5` | Fine rules and control borders |
| `--ink` | `#161412` | Headlines, primary text and dark footer |
| `--ink-soft` | `#5A5349` | Captions, supporting text and secondary navigation |
| `--accent` | `#6B1F26` | Burgundy actions, link emphasis and bag count |
| `--accent-soft` | `#853139` | Hover fill for burgundy actions |

Separate sections with space, a thin rule or a change of surface. Keep controls square-edged. Reserve dimensional shadows for objects that have physical depth, such as a frame against a wall.

## Typography and wordmark

[Root layout](src/app/layout.tsx) loads the three families. The body inherits Boska, so apply `.font-sans-ui` explicitly to functional text.

| Role | Treatment |
| --- | --- |
| Collection heading | Boska, `clamp(2.6rem, 5vw, 5rem)`, line height 1, tight tracking |
| Editorial statement | Boska, `clamp(2.2rem, 3.7vw, 4.5rem)`, line height 1.16, balanced lines |
| Wall set title | Boska 500, `clamp(52px, 5vw, 96px)`, line height 1, tracking −0.035em |
| Controls and instructions | Satoshi, 14px/1.5 in the wall set workspace, 13px for captions |
| Navigation and legends | Satoshi, 11–12px, uppercase, tracking 0.14–0.16em |
| Urdu text | Noto Nastaliq Urdu via `.font-urdu`, line height 2.05 |

Reuse [SiteHeader](src/components/SiteHeader.tsx). Its Latin wordmark uses 0.18em tracking and changes to the Urdu artwork on hover or keyboard focus. Keep both marks in the same footprint. For Urdu prose, set the language and right-to-left direction and leave room above and below the script.

## Layout by task

### Browse

The [homepage](src/app/page.tsx) opens with a full-height hero, a route into the Studio and a quieter link to the collection. Follow with the brand story, frame finishes and an ink footer. Use the collection’s 7vw side margins and 6rem vertical padding as a starting point for editorial sections. At desktop widths the vertical padding grows to `clamp(7rem, 10vw, 13rem)`.

Show the finish close enough to read the grain and edge profile. Link a chosen finish directly into the Studio with that moulding selected. Keep names and actions visible without hovering.

### Compose

In the [Studio](src/app/studio/page.tsx), give the preview the largest uninterrupted area. Group related options into labelled rows. Keep the active size and orientation obvious while the customer adjusts the image. Show the same crop in the editor, bag and checkout.

For [wall sets](src/app/sets/sets.module.css), use the 16∶9 room scene alongside a `clamp(300px, 25vw, 420px)` panel. The grid has a 4vw gap, 4vw side padding and a 2000px maximum width. Preserve the room’s proportions and the relative scale of each frame.

At 920px and below, stack the preview above the controls. The preview stays below the header while scrolling where height permits. Use `--nav-height` for offsets. It changes from 3.5rem to 5rem at 48rem. Check short landscape screens so the preview leaves room to operate the controls.

### Review and pay

Use the [bag drawer](src/components/BagDrawer.tsx) and [checkout](src/app/checkout/page.tsx) as references. Keep the thumbnail, finish, dimensions, quantity and price together. Align amounts for easy comparison. Show transfer progress beside the affected photo and explain what the customer can do if it fails.

## Interaction and motion

| Element | Behaviour |
| --- | --- |
| Navigation | Shift links to burgundy on hover. Underline the current page and set `aria-current="page"`. |
| Studio segments and sizes | Use a dark fill with white text for the pressed option. Keep `aria-pressed` in sync. |
| Photo editor | Use stone for secondary hover states. The final action uses white on burgundy and lightens on hover. |
| Wall set rows | Use 44px-high buttons inside a 1px stone-deep border. Dim disabled buttons and suppress hover feedback. |

The homepage rise moves 18px over 850ms with `cubic-bezier(0.22, 1, 0.36, 1)`. The delayed variant starts 140ms later. Keep this pacing for editorial entrances. Use the wall set panel’s 200ms colour transition for routine controls. Under reduced motion, skip travel and reveal the final state immediately.

## Copy and review

Use the customer’s words for the object and the next action. Keep **Bag**, **Studio** and **Wall Sets** consistent across navigation and purchase screens. Save expressive language for the story. In an editor, explain the visible result of a choice. For example, “Fit keeps the whole photo visible. Fill crops the edges to cover the opening.”

Before shipping a new screen, check that a keyboard user can see focus and reach every action, a touch user can identify the selected option, and a customer with a portrait or landscape photo can verify the final crop. Test long labels, a slow upload, a failed transfer and reduced motion.
