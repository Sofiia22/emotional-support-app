# Soft Editorial reader: source and compatibility audit

The design revision is limited to the shared reader, its typography and source layout
metadata. Library/notes screens and interactive exercise controls keep their existing design.

All four original Library PDFs were read in bounded page windows: 177 + 212 + 100
landscape spreads + 201 physical pages. The reader retains 787 existing logical text
blocks. Neither workbooks.json nor its stable source IDs/characters are edited.

Positioned original text was used to map paragraph starts and 89 unambiguous
within-page column regions. Each region is accepted only when the original text
pieces can be matched in the existing source and every intervening source character
is whitespace. Left-column chunks render before right-column chunks; third-workbook
spreads retain their existing separate left/right source blocks. Rendering never
reconstructs sentences from guessed text. Raw source slices remain addressable.

Known limits of the older import: blank writing rules were sometimes converted to
ellipsis, footnote numbering/source folios can differ, and text extracted from artwork
or overlapping spread elements cannot be certified from the positioned text alone.
These are not silently rewritten by this visual change. Source PDF folios are presented
separately from body text; original artwork is not recreated. Full pixel-for-pixel
PDF fidelity is not claimed.

Old highlights retain their block IDs and UTF-16 offsets. New selections crossing
reordered column fragments store an ordered list of original source ranges. The
version-1 storage schema accepts this optional addition and older records unchanged.
Line spacing is also optional in stored preferences, defaulting to 1.6 at render time.

Validation covers raw-character coverage of rendered source slices, old/new annotation
round trips, ordered column quotes, offline Ukrainian hyphenation, text selection,
notes, font/spacing changes, bookmarks, restart/offline resume, deep links and access
to interactive exercises. Browser checks run in Chromium and mobile WebKit; Expo
exports validate Web, iOS and Android JavaScript. Real-device QA remains separate.

## Standard for future materials

Soft Editorial is the single saved presentation contract for all future Plekai
books and workbooks, not a skin attached to these four imported PDFs. New catalog
entries reuse EBookReader and the same readerDocument stylesheet, bundled font,
hyphenation, toolbars, settings and annotation logic. The local AGENTS.md in the
reader module records this rule for subsequent development. Individual books supply
source content and verified semantic/layout metadata, not a separate visual theme.
