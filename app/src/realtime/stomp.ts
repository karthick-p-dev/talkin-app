export interface StompFrame {
  command: string;
  headers: Record<string, string>;
  body: string;
}

export const encodeFrame = (command: string, headers: Record<string, string> = {}, body = '') =>
  `${command}\n${Object.entries(headers).map(([k, v]) => `${k}:${v}\n`).join('')}\n${body}\0`;

// Splits a stream chunk into frames. Heart-beat newlines between frames are dropped.
export function parseFrames(chunk: string): StompFrame[] {
  const out: StompFrame[] = [];
  for (const raw of chunk.split('\0')) {
    const text = raw.replace(/^\n+/, '');
    if (!text) continue;
    const split = text.indexOf('\n\n');
    const head = split === -1 ? text : text.slice(0, split);
    const [command, ...lines] = head.split('\n');
    const headers: Record<string, string> = {};
    for (const l of lines) {
      const i = l.indexOf(':');
      if (i > 0 && !(l.slice(0, i) in headers)) headers[l.slice(0, i)] = l.slice(i + 1);
    }
    out.push({ command: command.trim(), headers, body: split === -1 ? '' : text.slice(split + 2) });
  }
  return out;
}
