import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

// App fermée, le système exécute le paquet sans rien afficher : une tâche définie dans une route n'existe pas.
test('les tâches de fond se définissent dès le point d’entrée', () => {
  const { main } = JSON.parse(readFileSync('package.json', 'utf8')) as { main: string };
  const imports = [...readFileSync(main, 'utf8').matchAll(/^import '([^']+)';$/gm)].map((m) => m[1]);
  const taches = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'))
    .filter((f) => /\b(defineTask|registerHeadlessTask)\b[<(]/.test(readFileSync(`src/${f}`, 'utf8')))
    .map((f) => `@/${f.replaceAll('\\', '/').replace(/\.tsx?$/, '')}`);
  assert.ok(taches.length >= 2);
  assert.deepEqual(taches.filter((t) => !imports.includes(t)), []);
  assert.equal(imports.at(-1), 'expo-router/entry');
});
