# Known issues

Open problems found in the review of 19 October 2026, when the alignment with the other hub dashboards began. Each item says what is wrong, why it matters and where it is planned (see `ROADMAP.md`). Resolved items are moved to `DECISIONS.md` (K02 → D12, D14; K06 → D15; K12 → D17; K01 → D20; K05 → D21; K04 → D22; K07 → D26; K11 → D33; K08, K09, K10, K13, K14 → D57). Issues that concern **every hub page** are listed separately at the end, so they can be fixed in all repositories at once.

| # | Issue | Why it matters | Plan |
|---|---|---|---|
| K03 | ~~All data live in one file, `historical_flows.json`, downloaded whole on every first visit~~ — **resolved 15 Nov 2026 (D46, D48):** monthly files; a first visit downloads ≈41 KB gzip (manifest, core, current month) instead of ≈233 KB, and this no longer grows with the history except the core (≈43 KB a year) | — | Measured in every run by `scripts/data_size.py` |

## Hub-wide issues

Same structure in every hub page, so a fix here alone would make this page differ from the others. To be fixed in one pass across all repositories (the same IDs should be used in every repository's docs). IDs and wording follow the hub playbook (21 Dec 2026: the clock item, earlier H07 here, is H12; H07 is the desktop tabs, as in the playbook).

| # | Issue | Seen in | Proposal |
|---|---|---|---|
| H01 | Mobile: divider lines between the header and the tabs | live-greekpower; **Flows: none on mobile (D29, which supersedes D25)**; BESS done (its D71) | Covered by H06 |
| H02 | Header labels on mobile: Flows uses short labels ("Updated:" / "Next:", "Ενημέρωση:" / "Επόμενη:"); live-greekpower shortens only "Next" | Flows, live-greekpower | Use Flows' short labels everywhere |
| H05 | Mobile height: the status pill (complete data / live status) sits on its own line under Last / Next update; it could live inside the picker box, next to the date, saving one more line | Flows, live-greekpower (same header) | Owner's idea (20 Oct 2026), kept for the hub-wide pass because it changes the header of every page |
| H06 | **Mobile secondary box** (playbook): day / month with the completeness pill inside, Methodology + GR \| EN in one row, dark wells on a lighter panel, tabs as the main filled buttons (two-line labels), no divider, 12 px gaps, up-arrow button, Methodology opening at the tab's section. Includes H05 (pill inside the picker box) | **Flows ✓ (D29, D30; tabs 3 + 3, D37; Methodology button 40 px, D59; Short methodology opening at the tab's section, D60; checked against the playbook 22 Dec 2026)**; BESS ✓ (D71–D75); live-greekpower: to do | Same structure on every page |
| H07 | **Desktop tabs**: tabs that start from the left at the width of their text | **Flows ✓ (since batch 35, D52: six equal columns over the full width, text centred, the active tab's underline as wide as its column; checked 21 Dec 2026)**; BigHydro ✓ (pilot) | Tabs share the full width equally, text centred, the active underline as wide as its share (owner, 14 Nov 2026) |
| H08 | **Home link to the hub**: differs in every page (size, icon, position); small for a finger; in the installed app (PWA) on iPhone it is the only way back to the hub | Flows: text "Greek Energy Hub" ✓ (D45); same icon, size and position as the other pages, 40 px touch area on mobile, hover in the accent: to do | Same icon, size and position everywhere, top left, not sticky; "Greek Energy Hub"; 40 px touch area on mobile without a larger visible button; hover / focus in the page's accent (owner, 14 Nov 2026). Before the hub's install prompt is switched on |
| H09 | **Stale page on return**: a page left open in the background (above all as an installed app, without a reload button) shows old data when the visitor comes back | Flows: to do (no reload on return) | When the page comes back to the foreground after the next scheduled update (`next_update`), the data reload by themselves (owner, 14 Nov 2026). Before the hub's install prompt is switched on |
| H10 | **Reference documentation**: the knowledge of each repository is spread over dozens of decisions, code comments and the page methodology | all hub pages | `docs/ARCHITECTURE.md`, `docs/DATA_DICTIONARY.md`, `docs/METHODS.md`, written from the code and the real files (owner, 3 Dec 2026). **Flows ✓ (batch 39, D56)**; live-greekpower ✓ (pilot), Gas-Power ✓ |
| H11 | **Tailwind from the play CDN** (`cdn.tailwindcss.com`): the CSS was built in the visitor's browser on every visit (slower opening, especially on phones, one more site the page depends on, a console warning; Tailwind itself says the play CDN is not for production) | all hub pages | Prebuilt `css/tailwind.css` in each repository, rebuilt by the batch that changes classes, no workflow (owner, 8 Dec 2026). **Flows ✓ (batch 38, D55)**; live-greekpower ✓ (pilot), BESS ✓, Gas-Power ✓ |
| H12 | **Market clock vs SCADA clock**: prices and ISP are published per market day in CET, SCADA in Greek time (one hour ahead). Pairing them at the same array position shifts one by an hour | **Flows ✓ (D33: measured, everything in Greek time)**; BESS: offers a switch (its D10), to re-measure with the same test; live-greekpower: to check | Measure as Flows D33 (correlation of hour-to-hour changes at lags −2…+2); if the one-hour lag is as clear, store everything in Greek time |

## Hub conventions

Rules that every hub page should follow; checked in each repository during the hub-wide pass.

| # | Convention | Status |
|---|---|---|
| C01 | **Main title** is the dashboard's name: a capital on every word except articles and conjunctions ("Ανάλυση Ροών Ελληνικού Συστήματος", "Ελληνικά Υδροηλεκτρικά και Ταμιευτήρες", "Ανάλυση Ελληνικής Αγοράς Φυσικού Αερίου"); an English brand name may stay untranslated ("Greek Power Live"). **Everything else** in Greek has a capital on the first word only | Flows, Gas-Power, BigHydro titles follow it; live-greekpower uses a brand name; in BESS only the English title was found in the code — to check in its own thread. Labels beyond the title: to check in Gas-Power, BigHydro, BESS |
| C02 | **No all-caps labels.** Captions are written normally, small and grey; numbers carry the colour and weight. If capitals are ever kept somewhere, Greek capitals must lose their accents in every browser (Flows batch 6, D19, had a helper for this) and units must not be uppercased (`MWh`, not `MWH`). Replaces H03 / H04 | Flows done (D24); live-greekpower: one small caption; BigHydro: 2 uses; BESS ≈40 and Gas-Power ≈42 uses to convert |
| C03 | **Hub link and visit counting** (owner, 15 Nov 2026): the home link above the title reads "Greek Energy Hub", no trailing "/", same in GR and EN; the GoatCounter line (`konpappas.goatcounter.com`) just before `</body>`, nothing else (no cookies, no banner) | **Flows ✓ (D45)**; BESS, Gas-Power, BigHydro, live-greekpower: in their own threads |

