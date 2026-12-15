# Text Normalization Utility — Frozen Revision 2 Specification

- **Requirement ID**: `REQ-TEXTNORM-1`
- **Revision**: `2`
- **Contract ID**: `contract-textnorm-rev2`
- **Behavior**:
  1. Preserve all Revision 1 behavior (reject non-strings with `TypeError`, trim surrounding whitespace, normalize `\r\n` and `\r` to `\n`).
  2. Collapse consecutive horizontal whitespace (`[ \t]+`) within each line to a single space (`' '`), preserving `\n` line breaks.
- **Non-Goals**: No Markdown/HTML parsing, no case folding.
