'use strict';
// Référentiel véhicules : cohérence page / serveur et estimation « tendance » au-delà du dernier millésime coté.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const engineSrc = fs.readFileSync(path.join(root, 'lib/simulator-engine.cjs'), 'utf8');
const html = fs.readFileSync(path.join(root, 'simulateur.html'), 'utf8');
const refJs = fs.readFileSync(path.join(root, 'referentiel_douane.js'), 'utf8');
const lib = require('../lib/simulator-reference-data.json');
const { compute } = require('../lib/simulator-engine.cjs');
const REF = JSON.parse(refJs.match(/var REF_DOUANE = (\{[\s\S]*\});\s*$/)[1]);
const median = a => { a = a.slice().sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
const literal = (src, name) => { const m = src.match(new RegExp('const ' + name + ' = (\\{[^}]+\\});')); assert.ok(m, name + ' introuvable'); return m[1]; };
const base = { type: 'tourisme', taxpayer: 'physique', origin: 'usa', destination: 'benin', tgc: false };

// Pente du barème recalculée depuis les données : Argus 4616 (médiane des prix par modèle) et cotes liquidées.
function measuredTrend() {
  const ratios = {};
  const byModel = {};
  for (const r of require('../data/argus4616-catalogue.json').records) {
    if (!r.usable || !r.model || !(r.priceEur > 0)) continue;
    const k = r.brand + '|' + r.model; ((byModel[k] = byModel[k] || {})[r.year] = byModel[k][r.year] || []).push(r.priceEur);
  }
  for (const k in byModel) for (const y in byModel[k]) { const a = byModel[k][y], b = byModel[k][+y + 1]; if (a && b) (ratios[y] = ratios[y] || []).push(median(b) / median(a)); }
  for (const b in REF) for (const m in REF[b]) {
    const ys = REF[b][m].y;
    for (const y in ys) { const a = ys[y], n = ys[+y + 1]; if (+y >= 2008 && a && n && a[0] === 'c' && n[0] === 'c' && a[2] !== 'X' && n[2] !== 'X' && a[3] >= 2 && n[3] >= 2) (ratios[y] = ratios[y] || []).push(n[1] / a[1]); }
  }
  return Object.fromEntries(Object.keys(ratios).sort().map(y => [y, median(ratios[y])]));
}

test('le référentiel de la page et celui du serveur sont identiques', () => {
  assert.deepEqual(REF, lib.REF_DOUANE);
  assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root, 'referentiel_douane.js'))).digest('hex'), lib.sourceHashes['referentiel_douane.js']);
});

test('la pente du barème est la même sur la page et sur le serveur, et reste proche des données', () => {
  const table = literal(engineSrc, 'TENDANCE_BAREME');
  assert.equal(literal(html, 'TENDANCE_BAREME'), table);
  assert.equal(engineSrc.match(/const TENDANCE_MAX_ANS = (\d+);/)[1], html.match(/const TENDANCE_MAX_ANS = (\d+);/)[1]);
  const coded = Function('return ' + table)(), measured = measuredTrend();
  for (let y = 2008; y <= 2020; y++) assert.ok(Math.abs(coded[y] - measured[y]) <= 0.02, 'pente ' + y + ' : ' + coded[y] + ' codée, ' + measured[y].toFixed(3) + ' mesurée');
});

test('un millésime postérieur au dernier coté est estimé par la tendance, dans les limites fixées', () => {
  const accord = REF.HONDA.ACCORD.y, last = Math.max(...Object.keys(accord).filter(y => accord[y][0] === 'c').map(Number));
  assert.equal(last, 2016);
  const r = compute({ ...base, brand: 'HONDA', model: 'ACCORD', year: 2018 });
  assert.equal(r.val.src, 'tendance');
  assert.equal(r.val.sourceYear, 2016);
  const coded = Function('return ' + literal(engineSrc, 'TENDANCE_BAREME'))();
  assert.equal(r.val.cote, Math.round(accord['2016'][1] * coded[2016] * coded[2017]));
  assert.ok(r.caf > compute({ ...base, brand: 'HONDA', model: 'ACCORD', year: 2016 }).caf);
});

test('aucune estimation au-delà de 5 ans, après 2021, ni à partir d\'une valeur de véhicule neuf', () => {
  // Mazda CX-9 : dernier millésime coté 2010 ; 2018 est à 8 ans.
  assert.throws(() => compute({ ...base, brand: 'MAZDA', model: 'CX9', year: 2018 }), e => e.code === 'VALUATION_UNAVAILABLE');
  // 2022 et plus : la valeur de facture reste exigée.
  assert.throws(() => compute({ ...base, brand: 'HONDA', model: 'ACCORD', year: 2022 }), e => e.code === 'TRANSACTION_VALUE_REQUIRED');
  assert.ok(!/Math\.pow\(1\.08/.test(engineSrc + html), 'Un taux forfaitaire de +8 %/an ne doit pas revenir.');
});

test('une cote exacte ou interpolée garde la priorité sur la tendance', () => {
  assert.equal(compute({ ...base, brand: 'TOYOTA', model: 'RAV4', year: 2013 }).val.src, 'ref');
  assert.equal(compute({ ...base, brand: 'KIA', model: 'MORNING', year: 2012 }).val.cote, 2205);
  assert.equal(compute({ ...base, brand: 'TOYOTA', model: 'COROLLA MATRIX', year: 2010 }).val.cote, 3585);
});
