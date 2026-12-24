import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { API } from './api';

it('laisse la page joindre l’API en production', () => {
  const csp = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  expect(/connect-src ([^;]*)/.exec(csp)![1]!.split(' ')).toContain(API);
});
