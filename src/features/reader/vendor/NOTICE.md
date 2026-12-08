# Reader typography dependencies

- Lora variable regular font: Google Fonts `ofl/lora/Lora[wght].ttf`, blob
  `ee1914c3746140523de2940d267ec2215bd85d5b`. Copyright 2011 The Lora Project
  Authors; SIL Open Font License 1.1, included in Lora-OFL.txt. The font is unchanged
  and encoded in ../loraFont.ts so it is available inside offline iframe/WebView documents.
- Hypher, Copyright (c) 2011 Bram Stein: BSD license in Hypher-LICENSE.txt.
  Editable unmodified source: hypher.js, from https://github.com/bramstein/hypher.
- Ukrainian hyphenation patterns, Alexey Grekov: upstream reports LGPL unless
  a language specifies otherwise. Editable unmodified pattern source: uk-patterns.js,
  https://github.com/bramstein/hyphenation-patterns/blob/master/patterns/uk.js.
  LGPL 2.1 text is included. Patterns are separate from application logic and can
  be replaced/rebuilt; ../hyphenation.ts embeds these sources without network use.

Hyphenation is visual only: discretionary markers have data-decoration="hyphen".
Annotation offsets and copied source quotes exclude these markers. Source words,
letters, apostrophes and stable workbook block IDs are not changed.
