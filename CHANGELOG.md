# Changelog

All notable changes to Loomings are documented here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

### Added (native macOS app)

- A floating file sidebar: the Markdown and text files of a folder, on a card
  over the editor's left edge. A Files button in the title bar, View > Show
  Sidebar (Control-Command-S) and Escape show and hide it. Off by default.
- Settings (Command-comma) with the switches References and the file sidebar.
  With References off, the menu and tab are gone and `[@key]` stays as typed.
  The sidebar folder is one for each window (default) or one for all windows.
- A setting for the QR code on printed pages (Settings > Printing). On by
  default. Off: Print and Export > PDF end with the document, and no share
  link is built for the page, so the print does not wait for one. Show QR
  Code in the Share menu is not affected.

### Changed (native macOS app, sidebar)

- A new window always starts with the sidebar closed. A stored
  `sidebarVisible` value (a test run had left one in the preferences) opened
  it; that value is now only a command-line argument or a value in memory.
- The Files button is with the other tools, just before Outline.
- View > Hide Toolbar (Option-Command-T): a window with no icons, only the
  traffic lights and the title. The choice is kept for every window and the
  next launch. The modes stay on Command-1, Command-\\ and Shift-Command-P,
  and the other tools stay in the menus.

### Changed (native macOS app, title bar and keyboard)

- The title-bar controls dim while the window is not the main window, as the
  system's own title bar does.
- With Full Keyboard Access the Write/Split/Preview switch is one Tab stop
  and the left and right arrows move its selection (it had three stops).
- The sidebar fades in and out only if Reduce Motion is off.

### Changed (native macOS app, menus)

- File > Open Share Link… (there was no way to reach it) and File > Share
  (Copy Share Link, Show QR Code, Send with AirDrop).
- View > Go to Heading… (Shift-Command-O) opens the heading list. The key was
  on a submenu item and never ran; the submenu is now called Headings.
- View > Actual Size (Command-0). A Help menu (Markdown Cheatsheet, the
  website) with the system search field. A Services submenu.
- Bold, Italic, Code and Link are off while the preview or another field has
  the focus. Send with AirDrop is off when AirDrop is not available.
- Settings: Escape closes it, and it opens where it was left.
- Windows follow the tab setting of System Settings (they all opened as tabs
  before), the tab bar's + makes a new document, and a window with an unsaved
  document comes back after a restart.

### Changed (native macOS app, speed)

- A window that becomes key lists its sidebar folders again only if one of
  them changed (its modification date), not on every activation.
- A key press no longer rebuilds the Open Recent, Shelf, Go to Heading and
  Compare With menus; they are filled when they open.
- A preview render that waited behind a newer edit never starts.
- The writing-history copy of the text is made only for a recording document,
  and the "has a history" answer is kept until the history or the window
  changes.

### Changed (native macOS app, keyboard and context menus)

- View > Show Sidebar (and its key) gives the keys to the file list: the
  arrows move, Return opens a file or opens and closes a folder, Escape puts
  the sidebar away and the keys go back to the text. A click on the Files
  button leaves the caret in the text, as before.
- Secondary click in the sidebar: Open or Show This Folder, Reveal in Finder,
  Copy Path; below the rows, the folder's own menu with Choose Folder….
- Secondary click on a library row: Insert Citation and Copy Key. A key with
  no entry has Copy Key only.
- Secondary click in the text: Format (Bold, Italic, Inline Code, Link) above
  the system's items.
- Preview mode gives the keys to the page, so Space, Page Down and Copy work
  at once. Split gives them back to the text.
- The Write/Split/Preview switch shows a tint under the pointer. Go to
  Heading, Theme and Share say to VoiceOver that they open a menu.
- With Increase Contrast, the sidebar card has a full, 1 pt edge. Its colours
  follow a change of appearance.

### Fixed (native macOS app)

- The sidebar did not paint the mark on the row of the open file: AppKit does
  not call `drawSelection(in:)` when the highlight style is `.none`. The mark
  is now part of the row's background, and the self-test reads its pixel.

### Fixed (web)

- A file opened on Safari or Firefox is a copy. Autosave no longer downloads
  it, Save keeps it in this browser, and the status bar says it is not saved
  to disk.
- Share links use the native limits: a 4 MB payload, 8 MB decoded, and a
  streaming guard so a compressed link cannot expand without bound.
- Cancelling the fallback file picker resolves the open and removes the input.
- The hashed asset location keeps the CSP, `nosniff` and `Referrer-Policy`
  headers; nginx does not inherit them once a location sets its own header.
- The landing page imports the four parts of the shared Tryworks design one
  by one, each with a `?v=`, so the corrected colours of the design are a new
  URL at the edge cache. Before, `index.css` pulled them in without one.
- Download blob URLs are revoked after the click, not in the same turn.

### Changed (web and tooling)

- Node 22.12 or later, in CI, the Docker build and the package engines.
- Projector mode no longer writes the font size or column width preferences.
- A document's text and index entry are written in one IndexedDB transaction.
- The landing page footer version is checked against `package.json`.

## [2.6.5] — 2026-11-06

### Added

- Tryworks, the design of the author's sites, as an eleventh colour family
  (The sheet, Night plate), in the web app, the Mac app and the landing page.

### Changed

- The sidebar in the Mac app is a quick switcher: new windows start with it
  hidden, and it hides on a click in the text, on typing and after opening a
  file. Turning the feature on in Settings no longer opens it.
- The Mac icon is a dark squircle with a woven Markdown hash in a lit Tryworks blue gradient; the web icons and favicons use the same hash.

### Fixed

- A Wide column in a narrow window left only a small margin, so the text did
  not look centred. The column now takes at most 82% of the width (Mac app).

## [2.6.4] — 2026-11-06

### Changed

- The icons follow Tryworks: the pale sheet and the L in Tryworks blue. New
  `favicon.svg` for the app and the landing page; the PNG icons are redrawn
  (`scripts/build-web-icons.swift`). The Mac icon keeps the standard Dock size
  (830 of 1024 px) and gets the fine edge and keyline of a Tryworks plate.

## [2.6.3] — 2026-11-06

### Changed

- Landing page: the arrow under the source pane points up at the marks, and the
  Download for Mac button sits under Open Loomings.

## [2.6.2] — 2026-11-06

### Added

- The landing page has a Download for Mac button. A version tag now builds the
  macOS app and attaches `Loomings-mac-arm64.zip` to the GitHub release.

### Changed

- The CodeMirror theme builders moved to `src/cm-theme.js`.

## [2.6.1] — 2026-11-06

### Fixed

- Word export took the title of the reference list (`reference-section-title:`)
  as the document title. It now reads `title:`.
- Word export: all bullet lists share one list definition, and nested lists
  go nine levels deep.
- A diagram whose SVG already had a `style` attribute could fail to draw in the
  Word file.
- Dependencies: markdown-it 14.3.3 and linkify-it fix two quadratic-time
  problems in text from a share link. Vite, Vitest, docx and the CodeMirror
  packages are current. `npm audit` shows no vulnerability.

### Changed

- The HTML export page moved from `editor.js` to `src/export.js`, with tests.
  The page is byte for byte the same.
- The Word export has one contract fixture, read by the web and the Mac tests.

## [2.6.0] — 2026-11-05

This section also holds the changes of 2.5.0, which were never listed apart.

### Web app

- Export to Word. Export > Word file (.docx) writes the document with its
  citations and reference list. Paragraphs use the Word styles Title, Heading 1
  to 6, Quote, Bibliography, Source Code and Hyperlink, so a Word template
  restyles the file. Lists, tables, code, links, images and diagrams carry
  over. The converter (`src/docx.js`) loads on demand. PDF stays Print / PDF.
- Citations. A `bibliography:` or `references:` key in the frontmatter turns
  Pandoc citations into formatted citations and a reference list in the
  preview, in print and in the HTML export. `csl:` sets the style and `lang:`
  the language. In the editor, citations have the marker colour, an unknown
  key gets a note, and `@` completes keys.
- A References tab in the right column of Split lists the library, with a
  filter that ignores accents. Each entry says if the document cites it. A
  cited key with no entry goes at the top. A click inserts `[@key]`. On a
  narrow screen the list opens in a dialog.
- A References menu adds and removes `.bib` and `.csl` files and sets the
  bibliography, the style and the language in the frontmatter. Undo reverts a
  choice. Files stay in this browser. Nothing is uploaded.
- A share link carries the cited entries in one `references:` line, so the
  reader sees the same citations and the reference list with no file. The
  writer's document does not change. The QR code and the print QR code use the
  same text. A `.bib` of the same name at the reader wins, and an absent `.bib`
  gives no note when the link holds every cited entry. A bundled style travels
  by name. An uploaded style stays with the writer: the status says so, and the
  reader gets the default style with a note.
- A language in `lang:` applies to each style, also to a style with its own
  default locale, such as AMA.
- A share link does not keep a `references:` line with entries that the text
  does not cite.
- A long run of spaces in a citation or an entry no longer stops the citations.
  A print or a share link restarts a citation worker that gives no answer in
  10 s, so later reports work.
- A style that is not found no longer leaves the citations as keys. The default
  style formats them, and the note says so.
- About credits citeproc-js, citation-js and the CSL styles and locales.
  The citeproc-js and citation-js licences are in `public/licenses/`.
- On a narrow screen, toolbar menus open under their button. The scrolling
  toolbar clipped them.
- Mermaid diagrams appear in the preview, in print and in the HTML export.
  Print uses the light palette. A diagram that fails to render keeps its
  source.
- Find ignores accents: "ciencia" finds "ciência" and "saúde" finds "saude".
  Match case keeps the exact comparison.
- A URL pasted over selected words makes a link. The `url` placeholder of
  Insert Link, a URL, a selection of two lines and inline code keep the
  ordinary paste.
- Smart typography rests during a composition, so a dead key is not broken.
- A straight quote after a word closes. The opening quote's pattern matched
  every character, so every quote opened (the native editor was correct).

### Native macOS app (`macos/`)

- Word export. File > Export > Word (.docx) writes the document with its
  citations and reference list, with the Word styles of the web export. The
  File menu now also has Export > Markdown, HTML and PDF, and Print (Cmd+P):
  these actions existed but no menu item called them. Diagrams are not drawn
  in the Word file (the native app has no diagram renderer) and show as code.
- A References menu between Format and Theme. Choose Bibliography… adds a
  `.bib` file, and a second file gives a flow list. Citation Style has the
  five bundled styles and Choose File…. Language has the four bundled
  locales. Each choice is one undoable edit of the frontmatter, and it makes
  the frontmatter when there is none. A path is relative to the document's
  folder, `../refs.bib` included. An untitled or shelf document gets an
  absolute path. A dependent style with no parent gives a sheet that names the
  parent, and nothing is written.
- Show References goes to Split with the library in the right column. In
  Split, a control at the top of the column selects Preview or References. It
  shows when the document has citation keys or the writer asked for the
  library. Preview always shows the preview. Escape in the column gives the
  focus to the editor. A filter field ignores accents. Each row says if the document cites the entry, and a
  cited key with no entry goes first. Return or a double click inserts
  `[@key]` with the web's rule, as one Undo step, and the focus goes back to
  the editor.
- Share links carry the cited entries, as on the web: Copy Share Link, Show
  QR Code and the print QR code. The menu command waits up to 10 seconds, then
  gives the plain text and a status. A document from Open Share Link does not
  read an absolute or parent path in `bibliography:` or `csl:` until it is
  saved, and a note says so.
- About credits citeproc-js, citation-js and the CSL styles and locales.
  `LICENSE-citation-js` is next to the citation bundle.

- A URL pasted over selected words makes a link, with the web's rule and a
  shared fixture.
- An image dropped on the editor inserts a link at the drop point, with the
  alt text selected. The path is relative to the document's folder; an
  untitled or shelf document gets an absolute path.
- Smart typography rests while text is marked.
- The learner's checker agrees with the web on every shared case and on a
  636-document corpus: setext headings with text after them or in CRLF,
  marks and images after a tab or on a lazy line, lone CR line endings, an
  escaped backslash before marks, one note per leftover run, a fence inside
  the frontmatter. The outline reads indented and quoted ATX headings,
  keeps the # of "C#", and takes setext levels from the parser.
- Leaving Split for Write gives the editor column the whole window again,
  and dragging the divider lays both columns out.
- Exercise checks on a bundled lesson never count the lesson's own words
  after its last line is edited (as on the web from 2.4.0).
- Under version control, with its own CI job.
- The preview no longer fetches remote images. A document or share link with
  `![](https://…)` leaked the reader's IP address when previewed; it now shows
  a placeholder, as the web app's CSP does. Local images are size-capped,
  decoded at preview width, and refreshed when the file changes.
- The preview reuses unchanged blocks between edits. One edit renders in about
  27 ms at 100 KB instead of 195 ms (release build, test corpus).
- Save to Shelf is limited to untitled and shelf documents. For a document with
  its own file it used to move the document onto the shelf, so edits stopped
  reaching the file.
- The shelf finds a document by its identifier instead of reading every
  sidecar on each autosave, and ignores a sidecar that names a file outside the
  shelf.

## [2.4.1] — 2026-11-01

Fixes to the teaching features, found by comparing the web and native
checkers on a corpus of documents.

### Fixed

- Checker marks are found inside an image's alt text, and alt text made only
  of a non-breaking space counts as none. A setext heading note starts at its
  text.
- A heading inside a quotation or list item is titled without its markers,
  so a `limit:` line matches it; the heading palette shows indented and
  quoted headings by their titles.
- Escape in the Find panel closes the panel only. The notes list opened just
  after an edit checks the text again rather than offering stale fixes.
- A print replaces the last print's page style (some browsers never say a
  print has ended).

## [2.4.0] — 2026-11-01

Loomings becomes a teaching editor in the browser too: the features the
native app gained, with the same rules, words and fixtures.

### Added

- **Paired lines.** In Split view the pointer over a source line lights the
  preview block made from it, and the pointer over a block lights its lines.
- **The learner's checker.** Wavy marks under common Markdown mistakes, a
  status-bar list of notes with the reason, Go to line, and a one-click Fix
  where it is safe (one undoable change). Eight rules, shared with the
  native app through `lint-cases.json`.
- **Explain a marker.** Alt-click a marker, or press Mod-Alt-/ at the cursor,
  for what it does and the lesson that teaches it.
- **Exercises that check themselves.** `check:` lines in the frontmatter,
  and checks for every bundled lesson (`lessons/checks.json`) that look only
  at what follows the lesson's own text. The status bar shows
  "Exercise 2 of 4" or "Exercise done", with the checklist.
- **Section word limits.** `limit: Introduction 200` in the frontmatter; the
  status bar shows the caret's section against its limit and the heading
  palette shows every section's words.
- **Projector mode.** Ctrl-Cmd-P (Ctrl-Alt-P elsewhere) or Focus > Projector
  mode: large type, chrome out of the way, the current line marked, and a
  caption naming the markup just typed. It changes no stored preference.
- **Handout print and QR code.** Print adds the share link as a QR code, the
  family's light colours, A4 or Letter by region, and page numbers where the
  browser supports them (not Safari). Export > Show QR code shows it on
  screen. The encoder is the app's own; the native test suite decodes what
  it draws.

### Fixed

- The heading palette no longer lists the frontmatter as a heading.
- The masthead no longer prints on every page.

## [2.3.0] — 2026-10-22

The ten families become usable from the site, and the editor's selection
becomes visible in every one of them.

### Added

- **Theme deep links.** `/app/?theme=goney` (optionally `&mode=dark`) opens the
  editor in that family, stores it, and strips the parameters so the address
  bar goes back to the app. Unknown families and modes are ignored rather than
  guessed at. The ten cards on the landing page now link to their own family
  instead of being static swatches, and the section says what is true: the
  editor ships all ten.
- **Reference tests for the landing page.** Every local `href`/`src` it uses
  must exist, every stylesheet and script must carry a `?v=`, every
  `/app/fonts` face must exist in `public/fonts`, and the cards must offer
  exactly the families `FAMILY_ORDER` ships.

### Changed

- **Mode comes before Family in the Theme menu.** Ten families had pushed the
  common action below a 500px list.
- **Selection is deepened in five light families** (Jeroboam, Townho, Rosebud,
  Bachelor, Rachel): their Ensigns flags sit at ~1.05:1 against the page,
  which is fine as a browser highlight and invisible as a drawn editor block.
  Each is blended 10% toward the family's ink, keeping the hue, and the tests
  now hold a 1.2:1 floor.
- **Ensigns is credited in the app.** The About dialog and the README name the
  colour system, whose tokens are CC BY 4.0.
- **The README screenshot is current and no longer shipped.** It showed the
  pre-Ensigns palette and sat inside `docs/`, so every visitor downloaded it;
  it now lives in `assets/` and shows the current split view.
- The landing page's colour cards are links now, with the focus ring and the
  hover lift they already had.

## [2.2.0] — 2026-10-21

The editor's colours now come from Ensigns — the same system the site wears.

### Added

- **Ten Ensigns families** replace the four: Pequod, Goney, Townho,
  Jeroboam, Jungfrau, Rosebud, Enderby, Bachelor, Rachel, Delight, each with
  its named dark and light mode. Ensigns renames the old three (Glauca →
  Goney, Try-Works → Jungfrau, Ambergris → Rosebud) and adds six more.
- **Selection and on-accent are roles now.** The editor's selection no longer
  reuses the accent colour, and text on an accent (the pressed view switch,
  the search button) uses the family's `on-accent`, so both are legible in
  every family.

### Changed

- **Pequod re-valued to Ensigns Pequod**: parchment, navy and crimson.
  Headings, emphasis and code now take the family's ink rather than its
  link colour, so a heading is structure, not a second accent — and it stays
  legible inside any selection.
- **The Theme menu scrolls** when the ten families do not fit the viewport.
- `palettes.js` carries the mapping from Ensigns roles (bg, surface,
  surface-raised, text, text-muted, text-subtle, border, link, accent,
  on-accent, selection) to the editor's keys, with the fallbacks documented
  where Ensigns omits a role. The palette tests now also require readable
  text on the accent and a selection distinct from the page.

## [2.1.0] — 2026-10-21

The landing page rebuilt: one transparency on a classroom overhead projector.
The app is unchanged; this release is the site.

### Changed

- **Colour now comes from Ensigns** (`ensigns.tiagojacinto.eu`), family Pequod:
  the room and machine take its dark roles, the lit plate and the paper its
  light roles, and `ahab` is the only accent. The four-card palette row becomes
  **ten ensigns** — the whole Ensigns set, each sheet split between its light
  and dark side, with the source linked. No colour on the page is invented.
- **A new visual world at `/`.** The publisher's-cloth page is replaced by a lit
  acetate plate on a charcoal machine: the Markdown source of chapter 1 in the
  left half, what it becomes in the right, a grease-pencil annotation, and the
  lamp switch as the only action. Paper tickets, a perforated share-link strip,
  a lesson sheet, four palette bindings and three storage dockets follow it.
- **The page demonstrates rather than describes.** Pointing at a source line
  (or tapping it, on touch) lights its rendered counterpart and the reverse.
  The demonstration is the bundled Moby-Dick example; the lesson is lesson 1.
- **Barlow Condensed and Caveat join the self-hosted set** for the machine
  labels and the one hand-written note; the page now loads its faces from
  `/app/fonts/`, so the landing page finally renders the typography it names.
- **A new `docs/landing.js`** carries the pairing interaction (CSP-safe,
  external, progressive: the page is complete without it).
- **The social card is recaptured** from the new first viewport at 1200x630,
  with its provenance embedded.
- `PRODUCT.md` and `DESIGN.md` now record the product truth and the design
  system, with `.impeccable/design.json` as the token sidecar.

## [2.0.10] — 2026-10-21

Correctness and accessibility pass: the save pipeline is now a tested module,
storage failures cannot break a boot, and the app ships the faces it asks for.

### Fixed

- **Escape did nothing.** The key handler checked a module-private set
  (`openMenus`) that `editor.js` never imported, so it threw before closing a
  menu, the cheatsheet or the preview. Found by the new type check.
- **A title containing quotes broke the Documents menu.** The escaper handled
  `&`, `<` and `>` only and was used inside `aria-label="…"`; quotes are now
  escaped everywhere (`src/html.js`).
- **A failing IndexedDB write could break New and Open.** The scratch write
  chain rejected into `discardScratch`, which both await. Draft failures are
  reported and retried, and a failed save leaves the buffer dirty.
- **Recents could wedge.** A revoked or moved file handle threw inside a
  click handler and left a row that could never open; the dead entry is now
  dropped with a message.
- **A failed picker looked like a cancel.** Only `AbortError` is silent.
- **Word count counted Markdown.** `## Title` was two words, a list marker
  was one, and a link's destination was three.
- **Menu arrow keys stalled** on items inside a collapsed section.
- **The last keystrokes before a tab is hidden** are flushed on
  `visibilitychange`/`pagehide` instead of waiting for the scratch debounce;
  `beforeunload` sets `returnValue` for older Safari.

### Changed

- **The save/scratch machinery is a module** (`src/session.js`), with 11
  tests: debounce coalescing, write ordering, discard during an in-flight
  write, stale generations, overlapping saves, and failure reporting.
- **Dialogs trap focus** (`src/modal.js`): the page behind is inert, Tab
  wraps at both ends, Escape closes and returns focus to the trigger. The
  outline is a listbox with `aria-activedescendant`; the cheatsheet focuses
  its close button and returns focus on close. Document rows split "open" and
  "delete" into sibling buttons so delete is reachable by keyboard.
- **Self-hosted fonts.** Atkinson Hyperlegible, JetBrains Mono and Source
  Serif 4 were named in the stylesheet but never shipped (the CSP forbids the
  CDN), so everyone saw fallbacks. The latin subsets now ship under
  `/app/fonts/` (151 kB) with their OFL texts, and are precached for offline.
- **Vendor chunks.** CodeMirror and markdown-it are split out; the app chunk
  drops from 698 kB to 66 kB, so an app fix no longer invalidates the vendor
  payload in every cache.
- **`theme-color` follows the active palette** instead of staying Pequod
  navy; `prefers-reduced-motion` is honoured.
- **`npm run typecheck`** (`tsc`, `checkJs`, `strictNullChecks`, unused
  locals) runs in CI. It is what found the Escape bug.
- **Removed** two toggles that had no trigger since 2.0.0 (smart typography,
  line numbers) and dead helpers (`refreshRecents`, `lastSavedContent`).

## [2.0.9] — 2026-10-01

Code quality, reliability, accessibility, and performance overhaul.

### Fixed

- **IndexedDB connection and error handling**: `openDb` now caches and recovers database connections instead of opening an unmanaged connection on every write. Storage write errors are no longer swallowed, preventing silent data loss when saving or auto-saving.
- **Frontmatter in preview and export**: Markdown preview, Print/PDF, and HTML export now strip YAML frontmatter cleanly instead of rendering it as an `<h2>` heading and horizontal rules. Newline count is preserved to keep `data-line` scroll sync perfectly aligned.
- **Offline PWA navigation**: The service worker now intercepts `/app` without trailing slash, ensuring the cached app shell is served offline even when the URL lacks a trailing slash.
- **Content Security Policy for images**: Updated `img-src` in `nginx.conf` to allow HTTPS and blob image sources, fixing external image previews in lessons and documents.

### Added

- **Keyboard-accessible toolbar menus**: Menus now support ARIA keyboard navigation (`ArrowDown`/`ArrowUp` roving navigation, `Home`, `End`, and `Escape` focus restoration).
- **Accessibility semantics**: Added `role="status"` and `aria-live="polite"` to status messages, an accessible label to the dirty buffer indicator, and `role="dialog"` with `aria-modal="true"` to dialogs.
- **Comprehensive test suite**: Added unit tests for Markdown sanitization, word statistics, IndexedDB normalization and migration, menu accessibility, and service worker routing (8 test suites, 73 tests).
- **CI/CD pipeline**: Added automated GitHub Actions workflow to run tests and builds on pull requests.

### Changed

- **Normalized document storage**: Split document metadata from document content in IndexedDB to prevent $O(N)$ memory and I/O churn on every save, with seamless migration for legacy documents.
- **Scroll-sync performance**: Cached preview block layout measurements, eliminating forced layout recalculations (`el.offsetTop`) during split-view scrolling.
- **Modular code structure**: Extracted pure markdown rendering, text statistics, and menu controllers into separate modules (`src/markdown.js`, `src/stats.js`, `src/menu.js`).

## [2.0.8] — 2026-09-21

### Added

- **Full screen** (⌘⇧F, or Focus menu) — leaves the browser's own chrome
  behind via the Fullscreen API, and hides the toolbar/statusbar the same
  way focus mode does (revealed on hover).
- **Typewriter scrolling** finally has a way to turn it on: ⌘⇧Y, or the
  same Focus menu. The feature has existed since the desktop app, but
  had no keyboard shortcut even there, and the move to the web dropped
  its only trigger (a native "View" menu item) entirely — since 2.0.0
  it was unreachable code. It keeps the cursor's line vertically
  centred as you type or move around.
- **Focus menu** — a new toolbar button next to the view-mode segmented
  control, listing all three focus-related toggles (dim other
  sentences, keep cursor centred, full screen) with checkmarks and
  their shortcuts, for anyone who'd rather click than memorise a
  shortcut.

## [2.0.7] — 2026-09-21

Landing page only — no app changes.

### Changed

- Pulled the publisher's-cloth redesign back from a bold poster toward
  an actually old object: muted the red cloth and gilt (fresh cloth and
  bright gold read as a costume; this is closer to a hundred and
  seventy years of handling), replaced the single bold rule frame with
  a hairline double rule (blind-stamping is pressed, not inked — it
  reads as a shadow, not a line), added a faint grain over the whole
  page so the field isn't flat CSS colour, simplified the life-buoy
  device to a plain ring instead of a doubled outline, shrank the
  wordmark and tightened its tracking, and turned the primary button
  from a solid gilt block into an outlined stamp that fills on hover.
- The social-share card follows the same pass: muted colours, the
  double hairline frame, the simplified buoy, tighter kerning.

## [2.0.6] — 2026-09-21

Landing page only — no app changes.

### Changed

- Redesigned the landing page around the actual 1851 Harper & Brothers
  first edition, which carried no whale art at all: plain cloth boards,
  blind-stamped with a single thick rule border and a central life-buoy
  device, gilt-lettered spine. The page now uses that directly — a solid
  cloth-red field (a deep cloth-blue field in dark mode, following the
  period practice of binding the same edition in whatever cloth colour
  was in stock), a fixed gilt rule frame, an inline SVG life-buoy in
  place of the app-icon mark, and a bold gilt caps wordmark in place of
  the italic serif one. Section headers become small-caps chapter
  labels; buttons, the screenshot frame and inline code all move to hard
  edges instead of rounded corners and soft shadows.
- The social-share card was rewritten to match (`scripts/render-og.swift`),
  with the same life-buoy device drawn in Core Graphics. Its version
  string is now a command-line argument instead of a literal that goes
  stale at the next release — the exact mistake `docs/style.css`'s dead
  font import and 2.0.4's screenshot made before it.

## [2.0.5] — 2026-09-21

Landing page only — no app changes.

### Fixed

- 2.0.4's landing-page rewrite (new copy, new screenshot, new
  social-share card) never actually reached visitors: Cloudflare had
  already cached the old `style.css` and `screenshot.png` at the edge
  from an earlier fetch, and nginx's own "cache forever" rule for
  `.js`/`.css` — meant for the app's content-hashed bundle — also
  matched the landing page's unhashed `style.css`, so both stayed stuck
  behind a long, unpurgeable cache regardless of what the origin served.
- `nginx.conf`'s long-cache rule is now scoped to `/app/assets/`, and
  `style.css`, `screenshot.png` and the social-share card are referenced
  from `docs/index.html` with a `?v=` query string, so a release is
  always a new URL rather than a bet on cache headers the CDN doesn't
  have to honour.

## [2.0.4] — 2026-09-21

Landing page only — no app changes.

### Changed

- Rewrote the landing page copy: tighter sections named after the app's
  own verbs (Write, Teach, Keep), a trimmed "what is not" list, and a
  unified tagline across the title, meta tags and header.
- Replaced the screenshot and social-share card. Both were stale — the
  screenshot still showed the retired desktop app, and the share card
  still read v1.0.0 and the old domain. The new screenshot is a live
  capture of split view.

### Fixed

- The landing page's `@import` of Source Serif 4 / JetBrains Mono from
  Google Fonts was silently blocked by the site's own CSP (`style-src
  'self'`) and had never actually loaded; removed it and documented the
  system-font fallback it was already rendering with.
- Removed two leftover `TODO` comments and the CSS for a downloads grid
  and a shortcuts-pill list that no longer exist in the markup.

## [2.0.3] — 2026-09-21

### Fixed

- Visiting `/app` without the trailing slash redirected to `http://`,
  because nginx behind the TLS-terminating proxy only sees plain HTTP.
  The redirect is now relative, and the landing page links to `/app/`
  directly.

## [2.0.2] — 2026-09-21

### Fixed

- The service worker is now registered by a versioned URL (`sw.js?v=…`)
  and served with `no-cache`. The CDN in front of loomings.tiagojacinto.eu
  caches JavaScript for a year, so after 2.0.1 the edge kept handing out
  the 2.0.0 worker.

## [2.0.1] — 2026-09-21

### Fixed

- The web manifest was served as `application/octet-stream`; nginx now
  sends `application/manifest+json`, so browsers treat the app as
  installable.

## [2.0.0] — 2026-09-21

Loomings is now a web app only. The Tauri desktop line stops at 1.2.1
(kept as branch `desktop-final` and tag `v1.2.1-desktop-final`, with its
installers still on the releases page). The editor is the same; what
surrounds it changed for writing, sharing with students, and teaching
Markdown side by side.

### Added

- **Split view** (⌘\) beside Write and Preview, with scroll sync in both
  directions. Below 760px it falls back to the editor.
- **Share link** (Export → Copy share link): the whole document travels,
  compressed, in the URL fragment. Opening such a link loads it. Nothing
  is uploaded.
- **Lessons**: six bundled Markdown exercises under a Learn menu, or
  `?lesson=slug`. They open in split view.
- **Cheatsheet** drawer (⌘?).
- **Ambergris** theme family, alongside Pequod (default), Glauca and
  Try-Works, each dark and light. A Theme menu replaces the cycling
  button. Ink roles let Ambergris keep its accent for interaction only
  and give Pequod light readable headings.
- **Documents in this browser**: Save keeps drafts in IndexedDB where the
  File System Access API is missing (Safari, Firefox, iPad); a Documents
  menu lists, reopens and deletes them, and shows recent files on Chromium.
- **Installable and offline**: web manifest with `.md` file handlers and a
  service worker built with the exact asset list.
- **Export** menu: Markdown, HTML, Print / PDF with a print stylesheet.
- Vitest suite for palettes (shape and WCAG contrast), share links and
  lessons.

### Changed

- Vite 5 → 8. `base: /app/` moved into `vite.config.js`.
- `platform-web.js` became `browser.js`, the only adapter; the platform
  seam and every `ipc*` name are gone.
- Landing page rewritten for the web app. Loomings now lives at
  [loomings.tiagojacinto.eu](https://loomings.tiagojacinto.eu).

### Removed

- `src-tauri/`, the release workflow, the welcome (file association)
  dialog, the update banner, the external file watcher.

## [1.2.1] — 2026-07-14

Web only — no desktop app changes.

### Added

- Basic self-hosted (Umami) page-view analytics on the landing page only
  (`docs/index.html`). The editor app itself is not tracked.

## [1.2.0] — 2026-07-14

Web version, alongside the desktop app. Same editor, same CodeMirror core,
now also runs as a static site with no install.

### Added

- **Web build** at [loomings.tiagojct.eu/app](https://loomings.tiagojct.eu/app)
  — a `platform.js` seam picks a Tauri or browser adapter at runtime, so
  `editor.js` itself is unchanged between the two. Real open/save via the
  File System Access API in Chromium/Edge; other browsers get a file-picker
  open and a download-based save/export. Scratch (crash recovery) and
  recent files persist in IndexedDB. A small toolbar (New/Open/Save/
  Export/Theme/About) replaces the native menu, since a browser tab has
  none.
- **Self-hosted deploy**: `Dockerfile`/`nginx.conf`/`docker-compose.yml`
  ship the landing page at the root and the app at `/app` as one static
  site; `docker-publish.yml` publishes a multi-arch image to
  `ghcr.io/tiagojct/loomings` on every release, and a `watchtower`
  sidecar redeploys automatically.

### Changed

- Landing page moved from GitHub Pages (`tiagojct.eu/loomings`) to
  `loomings.tiagojct.eu`, hosted alongside the app. The desktop app's
  About panel and Help → Website menu item point here now too.
- Desktop release CI dropped the Intel Mac (`macos-13`) target — its
  free-tier runner queue was consistently too long to land with the rest
  of a release. Intel Mac users build from source.

## [1.1.0] — 2026-07-13

Performance release plus two new theme families. Typing is now free of
per-keystroke full-document work, file writes are atomic, and the theme
menu grows Glauca and Try-Works alongside Pequod.

### Added

- **Two new theme families**: **Glauca** (Profundum dark / Pruina light,
  the glaucous bloom) and **Try-Works** (Try-Fire dark / True Lamp light,
  Moby-Dick ch. 96), ported from their design-system source tokens.
  Pick the family in View → Theme; ⌘⇧T still cycles system/light/dark
  within the family. Persisted across launches.
- **Typewriter scrolling** (View menu) — keeps the cursor line vertically
  centered while typing, and while moving the cursor with arrows/clicks.
- **Reading time** (`~N min`, 200 wpm) in the stats bar, and **selection
  stats**: while text is selected the stats bar shows the selection's
  words/chars/lines.
- **Export HTML** (File menu) — standalone HTML file rendered with the
  current theme's palette, via the same sanitized renderer as Preview.
- **Drag-and-drop to open** — drop a markdown file onto the window.

### Performance

- **No more per-keystroke O(document) work.** Word-count and preview
  renders were recomputed on every keystroke (even with the stats bar
  hidden); both are now debounced and skipped when their UI is hidden.
  Word counting itself no longer allocates a full split() array.
- **Focus-mode decorations** rebuilt on every view update (including
  scrolls) even when focus mode was off; now rebuilt only on edits,
  cursor moves, or mode toggle.
- Removed a dead `highlightActiveLine` extension (styled invisible but
  running on every update).
- **Scratch autosaves skip unchanged content** and moved off the IPC
  fast path (`spawn_blocking`), as did file saves.
- **Recents menu updates no longer rebuild the entire menubar** — only
  the Open Recent submenu's items are swapped.

### Fixed

- **App icon size.** The macOS icon was noticeably larger than sibling app
  icons in the Dock/Launchpad — its content filled more of the canvas than
  Apple's own icons do. Measured System Settings/Notes/Mail/Safari's actual
  `.icns` files pixel-by-pixel and matched the icon build to the same ratio.
- **Atomic file writes.** Saves, scratch, and the recents list now write
  temp-file-then-rename — a crash mid-write can no longer truncate the
  document being saved.
- **Concurrent-save races.** An autosave and an explicit ⌘S (or two saves
  landing close together) could overlap on the same temp file and corrupt
  or drop one of the writes; saves and scratch writes now serialize.
- **A slow save could stomp fresher state.** If a save was still in flight
  when the buffer moved on (New, Open, external reload, Save As), its
  late-arriving result could overwrite the newer buffer's save/scratch
  bookkeeping — including resurrecting a crash-recovery draft for a file
  the user had already switched away from. Saves now check whether the
  buffer they were writing for is still current before applying results.
- **Crash-recovery draft could resurface for already-discarded content**
  when opening a different file, reloading from disk, or after Save As —
  not just after a plain autosave (fixed above). All of these now clear
  the stale draft.
- **Cold-launch file-open race fully closed.** A macOS "Open With" file
  could still be dropped if it arrived in the narrow window between the
  app finishing startup and the frontend's ready handshake; the two were
  tracked independently and could race across threads.
- **"Open Example" no longer opens the bundle resource as an editable
  file** — autosave could write into the app bundle (or fail on
  read-only installs). The example now opens as an untitled buffer.
- **Line Numbers setting stuck on.** A string/boolean mix-up made the
  persisted setting truthy regardless of value, re-enabling line numbers
  on every launch.
- **Spurious "File changed on disk" prompt while typing.** The file
  watcher could echo Loomings' own autosave (buffer had newer keystrokes
  than disk); accepting the reload silently discarded them. Own-write
  echoes are now recognized and ignored.
- **Closing a named file no longer threatens data loss.** ⌘W during the
  2-second autosave window flushes the pending save instead of showing a
  misleading "unsaved changes will be lost" prompt (untitled buffers
  still prompt).
- **External links** (About, update banner, Help menu, Preview) now open
  through the opener plugin — `window.open` in a Tauri webview is not
  guaranteed to reach the system browser.
- **Window title extension stripping** now covers `.markdown`, `.qmd`,
  `.rmd`, `.txt` (was `.md` only).
- **⌘I on `**bold**`** no longer mangles it into `*bold*`, and repeated
  ⌘I presses toggle italic on/off cleanly instead of piling up asterisks.
- **⌘⇧ shortcuts work with caps lock on.**
- **App version single-sourced** — the About dialog reads the version
  from Tauri instead of a hard-coded string (which had already drifted
  once).
- Scratch recovery no longer prompts when the crashed session's buffer
  matches the file already on disk, and steady-state typing no longer
  deletes/recreates the scratch file every autosave cycle.

## [1.0.3] — 2026-06-15

Internals patch from the launch-readiness audit (Tier 2). No new features
in the editor itself; what changes here is correctness, security, and one
small View-menu addition.

### Added

- **Line numbers toggle** in View menu. Persisted across launches.
- **Strict-ish Content Security Policy.** The shipped build now restricts
  resource loading to `self`, the Tauri IPC scheme, and `api.github.com`
  for the update check. Previously the policy was disabled entirely.
- **Unit tests for the update-check version parser.** Covers `v`-prefix
  stripping, pre-release suffixes (`-rc.1`, `-beta`), build metadata
  (`+build.42`), and rejects malformed input.

### Fixed

- **Close-window race condition.** The previous double-tap-close guard
  kept its state in a Rust-side mutex with a 2-second window. A second
  close request landing in that window was force-accepted regardless of
  the unsaved-confirm result. The state machine is gone — Rust now
  unconditionally intercepts every close request and waits for an
  explicit `confirm_quit` from the frontend before exiting.
- **Cold-launch race between Apple Events and the JS event listener.**
  When opening Loomings by double-clicking a `.md` file from Finder on
  the very first launch, the file path could arrive before the renderer
  had attached its `file-opened` listener, dropping the file silently.
  The path is now cached on the Rust side and drained by the JS init
  flow once listeners are ready. Warm-launch "Open With" while the app
  is already running takes the direct emit path as before.
- **Tokio worker starvation during update check.** The synchronous
  `ureq` GET to GitHub Releases ran on a tokio worker thread, blocking
  it for up to 5 seconds and starving every other IPC command. The
  call now runs on `tauri::async_runtime::spawn_blocking` so the worker
  thread stays free for IPC during the network round-trip.
- **Silent file-watcher failures.** If the OS denied the watch
  registration (sandbox, network filesystem, missing capability), the
  failure was swallowed and external-edit detection was quietly dead.
  Failures now flash in the statusbar.

## [1.0.2] — 2026-06-09

Polish patch from the launch-readiness audit.

### Added

- **Browser-native spellcheck** in the editor. Misspelled words underline
  while you type, right-click for the system dictionary suggestions, all
  via WebKit / WebView2 / WebKitGTK.
- **First-launch welcome modal** with per-OS instructions for setting
  Loomings as the default `.md` handler. Dismissable, shown once.
- **`og:site_name` and `og:locale`** meta tags so social previews on
  Slack, LinkedIn, iMessage display the site name beside the OG card.

### Changed

- **Update check shows "Checking for updates…" in the statusbar**
  when triggered from Help → Check for Updates. Previously the manual
  check returned silently if nothing was found until the result toast.
- **Intel macOS download removed from the landing page and README.**
  The free-tier `macos-13` runner queue means the Intel `.dmg` has not
  shipped in the v1.0.x line; advertising it was a broken promise.
  Intel users are now pointed at building from source.
- **Instagram launch script is committed; generated PNGs are
  gitignored.** The script (`social/instagram/generate_images.py`) is
  the source of truth; the images regenerate from it. Cuts ~30 MB
  from the repo working tree.

## [1.0.1] — 2026-06-08

### Added

- **File associations on all three platforms.** Loomings now registers
  itself as a handler for `.md`, `.markdown`, `.mdown`, `.mkd`, `.qmd`,
  `.rmd`, and `.txt`. After installing this version you can right-click
  a markdown file in Finder/Explorer/your file manager and pick
  "Always Open With Loomings" — double-click then opens the file in
  Loomings directly. Files passed on launch (via Finder double-click,
  `open file.md`, or argv) are loaded on startup.

### Fixed

- **Close-cancel bypass that could lose unsaved work.** When the quit
  confirmation prompt was declined and a second close attempt arrived
  within two seconds, the window was force-closed regardless. The
  client now resets the close-tracker on cancel, so the prompt is
  shown again on the next attempt.
- **File-watcher registration race.** Three callers (loading a file,
  save-as, scratch recovery) were fire-and-forget against the OS
  watcher. An external edit landing in the few-ms gap was silently
  missed. All three now await the registration before continuing.
- **Social-card preview on LinkedIn, X, Slack, iMessage.** The
  Open Graph and Twitter image meta tags pointed at a relative path.
  Social crawlers require absolute URLs; they were silently falling
  back to no preview. Now both point at the full
  `https://tiagojct.eu/loomings/assets/og.png`. An `og:url` canonical
  was added at the same time, and the meta `description` was brought
  into line with `og:description` (Oxford comma).

## [1.0.0] — 2026-06-06

First stable release. The app has been complete enough to use daily for
some time; this version is the line in the sand.

### Install

**macOS (Apple Silicon) — Homebrew:**

```sh
brew install --cask --no-quarantine tiagojct/loomings/loomings
```

The `--no-quarantine` flag is required because the build is unsigned.
Modern Homebrew adds the `com.apple.quarantine` xattr by default; without
the flag, Sequoia and Tahoe Gatekeeper refuse to launch the app with
*"Loomings.app is damaged."* If you have already installed without the
flag, fix the existing copy with:

```sh
xattr -dr com.apple.quarantine /Applications/Loomings.app
```

**Direct downloads** are attached below for all platforms (`.dmg`,
`.msi`/`.exe`, `.deb`, `.AppImage`, `.rpm`). For unsigned macOS direct
downloads, run the same `xattr` command after moving the app into
`/Applications`.

### Editor
- Real markdown syntax in the editor — bold, italic, headings (H1/H2/H3/H4
  visually distinct), inline code, links.
- Markdown shortcuts: ⌘B / ⌘I wrap selection, ⌘\` for code, ⌘K for link.
  Toggle-aware: pressing again unwraps.
- Smart list auto-continue: `-`, `*`, `+`, `1.`, and `>` extend on Enter;
  pressing Enter on an empty list item exits the list.
- Smart typography: straight quotes → curly, `--` → em-dash, `...` →
  ellipsis. Toggle in View menu.
- YAML frontmatter detection — `---` blocks at document start render dimmed.
- Native undo, IME, paste-as-plaintext, scroll, selection (CodeMirror 6).

### Navigation
- Outline palette (⌘P) — fuzzy-jump to any heading with ↑↓ Enter Esc.
- Find/Replace (⌘F) — CodeMirror search panel with regex, case sensitivity,
  replace.
- Recent files menu (File → Open Recent), last 10 files persisted.
- Cursor position (`Ln 5, Col 12`) in statusbar.
- Now opens `.qmd` and `.rmd` files alongside `.md`, `.markdown`, and `.txt`.

### Writing flow
- Focus mode (⌘⇧D) — dims everything outside the *current sentence* (not
  just the paragraph).
- Preview (⌘⇧P) — full markdown-it rendering with sanitized URLs.
- Word goal (⌘⇧G) — 7 presets cycle: off → 250 → 500 → 750 → 1000 → 2000 →
  5000. Progress shows in the statusbar.
- Column-width cycle (⌘⇧W) — wide (900px) / normal (660px) / narrow (500px).

### Themes
- Pequod navy (dark) + Pequod parchment (light) + system-follow mode.
- Cycle theme (⌘⇧T). All surfaces share the same palette: editor, syntax
  highlighting, preview, modals, statusbar, titlebar.

### Files
- Auto-save 2 seconds after last edit, for named files.
- Crash-recovery scratch buffer — last buffer restored on next launch.
- External file watcher (`notify-debouncer-mini`) — prompts reload if the
  current file changes on disk.
- Double-tap-close guard: requires two close attempts within 2 seconds to
  prevent accidental data loss.

### App
- About modal (Help menu) and a populated macOS native About panel with
  name, version, MIT license, website, copyright.
- Open Example (Help menu) — opens the bundled chapter 1 of *Moby-Dick*,
  the chapter the app is named for.
- Update check — checks GitHub Releases on launch and on demand (Help →
  Check for Updates). Notification-only; downloads stay on the releases
  page. Avoids breaking unsigned builds with mid-install quarantine.

### Builds
- 4-platform CI on tag push: macOS arm64, macOS x64, Linux x64, Windows x64.
- Bundle outputs: `.dmg` (macOS), `.exe` + `.msi` (Windows), `.deb` +
  `.AppImage` + `.rpm` (Linux).
- Releases attach all platform installers to a single tagged release.

## [0.2.3] — 2026-05-27

### Added
- About Loomings modal + populated macOS About panel (`AboutMetadataBuilder`).
- Bundled example: chapter 1 of *Moby-Dick* as a Tauri resource. Help →
  Open Example loads it.
- Update check via `ureq` against the GitHub Releases API; notification
  banner appears for newer versions.
- Help menu: About, Open Example, Check for Updates, Visit Website, GitHub.

### Changed
- File-dialog filters were too narrow (will be widened further in 1.0.0).

### Fixed
- Multi-platform release pipeline now attaches assets to the correct tagged
  release instead of creating per-job untagged drafts.

## [0.2.2] — 2026-05-26

### Added
- Multi-platform builds via GitHub Actions: macOS arm64 + x64, Linux x64,
  Windows x64.
- Windows `icon.ico` and `bundle.targets: "all"` to actually produce per-
  platform installers.

### Changed
- Release workflow uses `tag_name: ${{ github.ref_name }}` so all matrix
  jobs attach assets to the same release.

## [0.2.1] — 2026-05-26

### Added
- README + landing page document the `xattr -dr com.apple.quarantine`
  workaround for unsigned macOS builds, since right-click → Open is
  blocked on Sequoia and Tahoe.

### Changed
- Release workflow extended to Windows and Linux runners (initial cut).

## [0.2.0] — 2026-05-26

Initial public release of the Tauri 2 + CodeMirror 6 rewrite. Replaces the
earlier Electron prototype.

### Added
- Inline markdown syntax highlighting.
- Focus mode dimming non-current sentence.
- Outline palette (⌘P).
- Smart typography.
- Word goal.
- External file watcher.
- Crash recovery via scratch buffer.
- Dark + light Pequod themes following system preference.

[1.0.3]: https://github.com/tiagojct/loomings/releases/tag/v1.0.3
[1.0.2]: https://github.com/tiagojct/loomings/releases/tag/v1.0.2
[1.0.1]: https://github.com/tiagojct/loomings/releases/tag/v1.0.1
[2.4.1]: https://github.com/tiagojct/loomings/releases/tag/v2.4.1
[2.4.0]: https://github.com/tiagojct/loomings/releases/tag/v2.4.0
[2.3.0]: https://github.com/tiagojct/loomings/releases/tag/v2.3.0
[2.2.0]: https://github.com/tiagojct/loomings/releases/tag/v2.2.0
[2.1.0]: https://github.com/tiagojct/loomings/releases/tag/v2.1.0
[2.0.10]: https://github.com/tiagojct/loomings/releases/tag/v2.0.10
[2.0.9]: https://github.com/tiagojct/loomings/releases/tag/v2.0.9
[2.0.8]: https://github.com/tiagojct/loomings/releases/tag/v2.0.8
[2.0.7]: https://github.com/tiagojct/loomings/releases/tag/v2.0.7
[2.0.6]: https://github.com/tiagojct/loomings/releases/tag/v2.0.6
[2.0.5]: https://github.com/tiagojct/loomings/releases/tag/v2.0.5
[2.0.4]: https://github.com/tiagojct/loomings/releases/tag/v2.0.4
[2.0.3]: https://github.com/tiagojct/loomings/releases/tag/v2.0.3
[2.0.2]: https://github.com/tiagojct/loomings/releases/tag/v2.0.2
[2.0.1]: https://github.com/tiagojct/loomings/releases/tag/v2.0.1
[2.0.0]: https://github.com/tiagojct/loomings/releases/tag/v2.0.0
[1.0.0]: https://github.com/tiagojct/loomings/releases/tag/v1.0.0
[0.2.3]: https://github.com/tiagojct/loomings/releases/tag/v0.2.3
[0.2.2]: https://github.com/tiagojct/loomings/releases/tag/v0.2.2
[0.2.1]: https://github.com/tiagojct/loomings/releases/tag/v0.2.1
[0.2.0]: https://github.com/tiagojct/loomings/releases/tag/v0.2.0
