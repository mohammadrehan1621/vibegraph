export function normalizeText(input) {
  if (typeof input !== 'string') {
    throw new TypeError('Expected string input');
  }
  return input
    .trim()
    .replace(/\r\n|\r/g, '\n')
    .split('\n')
    .map((line) => line.trim().replace(/[ \t]+/g, ' '))
    .join('\n');
}
