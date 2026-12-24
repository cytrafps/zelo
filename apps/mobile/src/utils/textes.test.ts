import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import ts from 'typescript';

/** Les textes écrits dans un fichier (chaînes, gabarits, JSX), sans les commentaires. */
function textes(chemin: string): string[] {
  const src = ts.createSourceFile(chemin, readFileSync(chemin, 'utf8'), ts.ScriptTarget.Latest, true, chemin.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const voir = (n: ts.Node) => {
    if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n) || ts.isJsxText(n)) out.push(n.text);
    n.forEachChild(voir);
  };
  voir(src);
  return out;
}

// Règle des textes (validée le 24/12/2026) : phrases courtes et neutres, sans tutoiement ni point médian.
const INTERDIT = [/(^|[^\p{L}])(tu|ton|ta|tes|toi|t[’'][\p{L}]+)(?![\p{L}])/iu, / · /];

test('les textes de l’app ne tutoient pas et n’alignent pas de points médians', () => {
  const fichiers = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'));
  assert.ok(fichiers.length > 50);
  const fautes = fichiers.flatMap((f) =>
    textes(`src/${f}`)
      // « Tu » : le mardi des horaires OpenStreetMap.
      .filter((t) => t !== 'Tu' && INTERDIT.some((r) => r.test(t)))
      .map((t) => `${f} : ${t.trim()}`),
  );
  assert.deepEqual(fautes, []);
});
