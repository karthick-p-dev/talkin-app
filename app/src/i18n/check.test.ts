import { spawnSync } from 'child_process';
import path from 'path';

test('i18n:check passes', () => {
  const r = spawnSync('node', [path.join(__dirname, '../../scripts/i18n-check.js')], { encoding: 'utf8' });
  expect(r.stderr).toBe('');
  expect(r.status).toBe(0);
});
