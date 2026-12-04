# Interactive workbooks (review draft)

Library → Interactive workbooks opens four Ukrainian workbooks by Yuliia Sanko,
with 8 states and 5 steps per state (160 steps). Users can read the source text,
write per-page practice notes, answer each dialogue question, check source options,
draw, and mark a step complete. Workbook 1 uses 1–10 before/after ratings;
workbooks 2 and 3 use words without numerical scores. Workbook 4's first step
includes an interactive life wheel. Completion is optional and reversible.

## Source and editorial review

`workbooks.json` was imported from the four PDF attachments supplied by the user:

| Workbook | PDF filename | PDF pages |
| --- | --- | --- |
| 1 | Workbook 1 Yuliia Sanko.pdf | 177 |
| 2 | Workbook 2 Yuliia Sanko.pdf | 212 |
| 3 | Workbook 3 Yuliia Sanko.pdf | 100 (facing pages) |
| 4 | Workbook 4 Yuliia Sanko .pdf | 201 |

Every imported text page retains its PDF page number. PDF 3 spreads were split
into left and right reading order, using whitespace and footer positions. Source
wording is retained; whitespace, print page numbers and blank writing lines are
adapted. Dialogue fields include all numbered questions, including the six steps
with four questions. Two headings in PDF 2 that were not extractable as text
are named using its introductory description: «Образа», «Гнів і протест».

This is a draft, not a publication-ready transcription. The full PDFs were not
rendered locally: their materialization failed in this environment. All extracted
text was available through the attachment reader. Graphic-only content is not
reproduced. Navigation-circle artwork is represented by the state selector;
other original illustrations and table geometry still require comparison with
the PDFs. Some paragraphs in two-column layouts may need editorial correction.
The source page numbers make this review traceable. Drawing and free-text fields
let users respond now, but are not a claim that every original visual worksheet
has been recreated as a custom control. Review the 160 exercises against the
originals before publishing.

## Review fixes

- Separated all 40 old/new-path column pairs in workbook 4 using the original
  extracted PDF text; repaired line-break hyphenation in those choice labels.
- Every source checkbox, including inline yes/no and weekday rows, now has a
  separate interactive control. Tests count markers across all 160 steps.
- Resume restores the saved page inside a step and accepts older saved entries
  without a page ID. Life-wheel axes now show numbers matching the labeled list.
- Answer and checkbox edits use the latest entry rather than a captured render's
  copy. Closing/export waits for edits queued while another save is in flight.
- Failed close attempts show inline feedback on web as well as native alerts.

Targeted source checks covered workbook 1 PDF pages 10–11, workbook 3 spreads
5–6, workbook 4 pages 11–13, and all 40 path-comparison sections. This is a text
and code review, not a full visual verification of every PDF diagram.

## Persistence and privacy

Workbook data uses separate AsyncStorage keys per normalized profile email. The
existing app uses local profile selection, not server authentication. This change
does not add cloud accounts, encryption, upload or cross-device synchronization.
Do not describe these local profiles as a security boundary. Removing app/browser
data can remove responses. The UI explains local storage; Settings' existing
export includes workbook answers and drawings, and Clear also clears workbooks.
The export is JSON; importing backups is not implemented.

Writes are serialized so earlier drafts cannot overwrite newer drafts or a clear
operation. Save errors are visible with retry, and the editor waits for pending
saves before closing. Corrupt/incompatible storage is never silently reset. No
answers are required to complete a step.

## Validation

- `npm test`: 16 passing tests, including original tests plus workbook structure,
  source anchors, serialization, profile keys, corruption, write ordering, clear,
  failure/retry, inline checkbox coverage, source-column separation, saved-page
  resume, rapid answer updates, and waiting for edits made during a save.
- ESLint on all affected TS/TSX files: passed.
- `npm run typecheck` (`tsc --noEmit`): passed for the full project.
- The missing local `expo-audio` dependency was restored from the official
  `expo/expo` `sdk-54` sources. Its manifest version is 1.1.1, matching the existing
  lockfile. All 102 restored files were checked against GitHub's Git blob SHA-1
  values. The dependency was already declared correctly; no runtime shim or
  replacement declarations were added to the app.
- Full offline Expo web export: passed (1267 client modules, 1204 server modules,
  14 static routes including `/workbooks`). Audio hooks are included in the build;
  playback/recording and device interactions were not exercised.
- Git patch application against the original integration files: passed.
- Browser/device interaction remains unverified. Local HTTP listeners are denied
  (`EPERM`), and browser security blocks opening the exported local HTML directly.
  Browser connection itself now works; no screenshot or claim of a tested device
  build is provided.

Before release, install dependencies, run `npx tsc --noEmit`, `npm run lint`,
`npm test`, then test on iOS, Android and web: keyboard entry, persistence across
restart, drawing vs scrolling, resume, switch local profiles, export, clear, and
storage-failure retry. Confirm life-wheel labels with the original PDF.

## Runtime dependency and web confirmation fixes

The root lockfile previously resolved `expo-asset` 57.0.15 even though Expo
54.0.37 bundles `~12.0.13`. Pin the direct dependency to `~12.0.13`, promote the
already-locked 12.0.13 package, and remove the SDK57-only dependency subtree.
New tests check the native dependency family and manifest/lock consistency.

Settings uses an explicit confirmation modal for data clearing on web and native;
React Native Web does not implement the native `Alert.alert` confirmation flow.
The modal waits for workbook deletion and blocks repeat submits while clearing.

These changes were prepared after the local execution host disconnected. Earlier
16-test/lint/typecheck/web-export results apply to the preceding revision. The
new revision requires a fresh full CI run; no phone test is claimed.
