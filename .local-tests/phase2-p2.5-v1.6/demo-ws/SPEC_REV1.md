# Text Normalization Utility — Frozen Revision 1 Specification

- **Requirement ID**: `REQ-TEXTNORM-1`
- **Revision**: `1`
- **Contract ID**: `contract-textnorm-rev1`
- **Behavior**:
  1. `normalizeText(input)` rejects non-string input with `TypeError`.
  2. Trims leading and trailing whitespace.
  3. Normalizes all `\r\n` and `\r` line endings to `\n`.
  4. Preserves internal text content unchanged.
- **Non-Goals**: No Markdown/HTML parsing, no case folding, no line-collapsing.
