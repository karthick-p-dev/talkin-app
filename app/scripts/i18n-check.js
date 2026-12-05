// npm run i18n:check -- finds visible text written straight in code, unused keys and locale mismatches.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
const localesDir = path.join(src, 'i18n', 'locales');
const allow = JSON.parse(fs.readFileSync(path.join(root, 'i18n-allow.json'), 'utf8'));
const allowText = new Set(allow.texts || []);
const allowFileText = new Set((allow.fileTexts || []).map((e) => `${e.file}::${e.text}`));
const allowFiles = (allow.files || []).map((f) => f);

const STRING_PROPS = new Set(['title', 'label', 'placeholder', 'accessibilityLabel', 'accessibilityHint', 'subtitle', 'description', 'hint', 'message', 'header', 'caption', 'text', 'error', 'empty', 'heading', 'body', 'headline', 'sub', 'cta', 'tag', 'badge', 'confirmLabel', 'cancelLabel', 'emptyText', 'okLabel', 'alt', 'tooltip', 'name']);
const JSX_ONLY_PROPS = new Set(['name']);
const ALERT_FNS = new Set(['alert', 'setError', 'setErr', 'setMessage', 'setNotice', 'setStatus', 'setToast', 'showToast', 'setHint', 'setInfo']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'i18n' && p === path.join(src, 'i18n')) continue;
      walk(p, out);
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

const visible = (s) => /\p{L}/u.test(s) && s.trim().length > 0;
const looksLikeText = (s) => visible(s) && !/^[a-z0-9_.:/#@-]+$/.test(s.trim()) && !/^[A-Z0-9_]+$/.test(s.trim()) && !/^#[0-9a-fA-F]{3,8}$/.test(s.trim());

function check(file) {
  const rel = path.relative(root, file);
  if (allowFiles.includes(rel)) return [];
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const report = (node, value) => {
    const v = value.replace(/\s+/g, ' ').trim();
    if (!looksLikeText(v) || allowText.has(v) || allowFileText.has(`${rel}::${v}`)) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
    found.push(`${rel}:${line + 1}  ${JSON.stringify(v)}`);
  };
  const inT = (node) => {
    for (let p = node.parent; p; p = p.parent) {
      if (ts.isCallExpression(p)) {
        const f = p.expression.getText(sf);
        if (f === 't' || f.endsWith('.t') || f === 'i18n.t') return true;
      }
      if (ts.isJsxAttribute(p) && p.name.getText(sf) === 'testID') return true;
    }
    return false;
  };
  const inJsx = (node) => {
    for (let p = node.parent; p; p = p.parent) if (ts.isJsxElement(p) || ts.isJsxSelfClosingElement(p) || ts.isJsxFragment(p)) return true;
    return false;
  };
  const literalText = (n) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
    if (ts.isTemplateExpression(n)) return [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(' ');
    return null;
  };
  const visit = (node) => {
    if (ts.isJsxText(node)) {
      if (visible(node.text)) report(node, node.text);
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText(sf);
      if (name !== 'testID' && STRING_PROPS.has(name)) {
        const lits = [];
        const grab = (n) => {
          if (!n || inT(n)) return;
          const v = literalText(n);
          if (v !== null) lits.push([n, v]);
          else if (ts.isConditionalExpression(n)) { grab(n.whenTrue); grab(n.whenFalse); }
          else if (ts.isParenthesizedExpression(n)) grab(n.expression);
          else if (ts.isBinaryExpression(n)) { grab(n.left); grab(n.right); }
        };
        if (ts.isStringLiteral(node.initializer)) lits.push([node.initializer, node.initializer.text]);
        else if (ts.isJsxExpression(node.initializer)) grab(node.initializer.expression);
        for (const [n, v] of lits) report(n, v);
      }
    } else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) && !inT(node)) {
      const p = node.parent;
      const v = literalText(node);
      if (v === null) { /* skip */ }
      else if (ts.isJsxExpression(p) && inJsx(p) && !ts.isJsxAttribute(p.parent)) report(node, v);
      else if (ts.isConditionalExpression(p) || ts.isBinaryExpression(p) || ts.isParenthesizedExpression(p)) {
        let top = p;
        while (top.parent && (ts.isConditionalExpression(top.parent) || ts.isParenthesizedExpression(top.parent) || ts.isBinaryExpression(top.parent))) top = top.parent;
        if (ts.isJsxExpression(top.parent) && !ts.isJsxAttribute(top.parent.parent)) report(node, v);
        else if (ts.isCallExpression(top.parent) && ALERT_FNS.has(callName(top.parent))) report(node, v);
        else if (ts.isPropertyAssignment(top.parent) && STRING_PROPS.has(top.parent.name.getText(sf)) && !JSX_ONLY_PROPS.has(top.parent.name.getText(sf))) report(node, v);
        else if (ts.isReturnStatement(top.parent) || ts.isVariableDeclaration(top.parent)) { if (/\s/.test(v.trim()) && /^[A-Z]/.test(v.trim())) report(node, v); }
      } else if (ts.isCallExpression(p) && ALERT_FNS.has(callName(p))) report(node, v);
      else if (ts.isCallExpression(p) && callName(p) === 'alert') report(node, v);
      else if (ts.isPropertyAssignment(p) && p.initializer === node && STRING_PROPS.has(p.name.getText(sf)) && !JSX_ONLY_PROPS.has(p.name.getText(sf))) report(node, v);
      else if ((ts.isReturnStatement(p) || ts.isVariableDeclaration(p) || ts.isArrayLiteralExpression(p) || ts.isPropertyAssignment(p) || ts.isCallExpression(p) || ts.isArrowFunction(p) || ts.isNewExpression(p)) && /\s/.test(v.trim()) && /^[A-Z]/.test(v.trim()) && !ts.isImportDeclaration(p)) report(node, v);
    }
    ts.forEachChild(node, visit);
  };
  const callName = (c) => {
    const e = c.expression;
    return ts.isPropertyAccessExpression(e) ? e.name.text : e.getText(sf);
  };
  visit(sf);
  // Alert.alert(title, message, buttons): single words count too.
  const alerts = (node) => {
    if (ts.isCallExpression(node) && /^Alert\.alert$/.test(node.expression.getText(sf))) {
      for (const a of node.arguments) { const v = literalText(a); if (v !== null) report(a, v); }
    }
    ts.forEachChild(node, alerts);
  };
  alerts(sf);
  return [...new Set(found)];
}

const leaves = (o, prefix = '', out = {}) => {
  for (const [k, v] of Object.entries(o)) {
    if (v && typeof v === 'object') leaves(v, prefix + k + '.', out);
    else out[prefix + k] = v;
  }
  return out;
};
const PLURAL = /_(zero|one|two|few|many|other)$/;
const base = (k) => k.replace(PLURAL, '');
const fillers = (s) => [...String(s).matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]).sort().join(',');

const problems = [];
const files = [...walk(src), path.join(root, 'App.tsx')];
for (const f of files) problems.push(...check(f));

const enLeaves = leaves(JSON.parse(fs.readFileSync(path.join(localesDir, 'en.json'), 'utf8')));
const enKeys = new Set(Object.keys(enLeaves).map(base));
const allCode = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
const extra = (allow.usedKeyPrefixes || []);
const unused = [...enKeys].filter((k) => {
  if (extra.some((p) => k.startsWith(p))) return false;
  if (allCode.includes(`'${k}'`) || allCode.includes(`"${k}"`) || allCode.includes('`' + k + '`')) return false;
  // dynamic keys like t(`errors.${code}`): any template literal that starts with a prefix of the key
  const re = /`([\w.]+\.)\$\{/g;
  let m;
  while ((m = re.exec(allCode))) if (k.startsWith(m[1])) return false;
  return true;
});
for (const k of unused) problems.push(`unused key: ${k}`);

for (const f of fs.readdirSync(localesDir).filter((f) => f.endsWith('.json') && f !== 'en.json')) {
  const other = leaves(JSON.parse(fs.readFileSync(path.join(localesDir, f), 'utf8')));
  const o = {};
  for (const [k, v] of Object.entries(other)) o[base(k)] = v;
  for (const k of enKeys) {
    const enVal = Object.entries(enLeaves).find(([kk]) => base(kk) === k)[1];
    if (!(k in o)) problems.push(`${f}: missing key ${k}`);
    else if (fillers(o[k]) !== fillers(enVal)) problems.push(`${f}: fillers differ at ${k}`);
  }
  for (const k of Object.keys(o)) if (!enKeys.has(k)) problems.push(`${f}: extra key ${k}`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\ni18n:check found ${problems.length} problem(s).`);
  process.exit(1);
}
console.log('i18n:check passed.');
