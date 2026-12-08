# Plekai shared book design

Soft Editorial is the saved design standard for all current and future books,
workbooks, articles and other text-based reading materials in Plekai.

- Render every new material through EBookReader and readerDocument. Do not create
  a separate reader or duplicate/override its stylesheet for individual books.
- Keep the shared palette: paper #FAF8F2, ink #343C34, sage #879A7E, practice
  background #E9EDE3, warm accent #D9C8B5. Reader themes remain user-selectable.
- Use bundled Lora with Ukrainian Cyrillic, body weight 400, justified body text,
  left-aligned last lines, offline Ukrainian discretionary hyphenation, symmetric
  margins and a centered approximately 710px maximum text measure.
- Keep Aa font/line-spacing/theme settings, the compact single-row top toolbar,
  the bottom contents/progress/Aa/page controls and center-tap distraction-free mode.
- Preserve semantic headings, paragraphs, lists, practices, reflection questions,
  Scripture and quotations. Use source-verified layout metadata for columns;
  never flatten unrelated columns or invent, shorten or paraphrase source text.
- Existing block IDs, UTF-16 source offsets, ordered source-range selections,
  highlights, notes, bookmarks and reading progress must remain compatible.
  New catalog entries need permanent block IDs and verified reading order.
- Interactive exercises keep their existing controls and storage. This reader
  standard does not redesign other app screens.
- Change this standard centrally only when the user requests a design revision.
  Validate both old and new materials with reader tests and Chromium/mobile WebKit,
  plus Expo Web/iOS/Android exports. Keep real-device QA limitations explicit.

- Present text on a separate warm paper sheet with a subtle edge and stacked-page
  shadow. Page navigation uses a directional paper-fold animation; reduced-motion
  mode disables it. Keep this treatment shared by all future materials.
