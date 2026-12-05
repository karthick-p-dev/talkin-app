const LOWER = 'áƀçđéƒĝĥíĵķĺḿñóƥɋŕšţúṽŵẋýž';
const UPPER = 'ÁɃÇĐÉƑĜĤÍĴĶĹḾÑÓƤɊŔŠŢÚṼŴẊÝŽ';

function accent(ch: string): string {
  const c = ch.charCodeAt(0);
  if (c >= 97 && c <= 122) return LOWER[c - 97];
  if (c >= 65 && c <= 90) return UPPER[c - 65];
  return ch;
}

// Turns every ASCII letter into an accented one, keeps {{fillers}}, adds about 40% length, wraps in brackets.
export function pseudo(text: string): string {
  const parts = text.split(/(\{\{[^}]*\}\})/);
  let letters = 0;
  const body = parts
    .map((p) => {
      if (p.startsWith('{{')) return p;
      letters += p.replace(/[^A-Za-z]/g, '').length;
      return p.replace(/[A-Za-z]/g, accent);
    })
    .join('');
  return `[${body}${'·'.repeat(Math.ceil(letters * 0.4))}]`;
}

export function pseudoTree(node: unknown): unknown {
  if (typeof node === 'string') return pseudo(node);
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, pseudoTree(v)]));
  return node;
}
