/** Zeilenende einer geladenen Datei. */
export type LineEnding = '\n' | '\r\n'

/** Erkennt das Zeilenende am ersten Umbruch: CRLF, wenn er mit \r\n endet, sonst LF (auch ohne Umbruch). */
export function detectLineEnding(args: {text: string}): LineEnding {
  const index = args.text.indexOf('\n')
  return index > 0 && args.text[index - 1] === '\r' ? '\r\n' : '\n'
}

/** Wandelt alle CRLF in LF um. */
export function toLf(args: {text: string}): string {
  return args.text.replaceAll('\r\n', '\n')
}

/** Schreibt LF-Text mit dem gewünschten Zeilenende. */
export function withLineEnding(args: {lineEnding: LineEnding; text: string}): string {
  return args.lineEnding === '\n' ? args.text : args.text.replaceAll('\n', '\r\n')
}
