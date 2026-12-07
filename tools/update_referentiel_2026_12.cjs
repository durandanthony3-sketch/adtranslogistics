#!/usr/bin/env node
'use strict';
// Mise à jour du référentiel douanier (décembre 2026) à partir des liquidations IM4 de véhicules d'occasion
// relevées dans Customs Webb le 07/12/2026 (déclarant 201216, avril 2025 à novembre 2026).
//
// Ne sont retenues que les liquidations en régime standard (assiette 70 % de la CAF, taxe AFS présente)
// dont la CAF correspond à une cote ronde du barème : CAF = cote × 655,96 + forfait fret de la zone.
// Règles :
//   - millésime absent du référentiel : la cote observée est ajoutée ;
//   - millésime présent avec la même cote : le nombre d'observations est augmenté ;
//   - millésime présent avec une autre cote : la valeur du référentiel est gardée si elle repose sur
//     au moins 3 liquidations ; sinon elle est remplacée quand au moins 2 liquidations récentes concordent.
// Usage : node tools/update_referentiel_2026_12.cjs [--dry-run]
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
const ROOT = path.resolve(__dirname, '..');
const JS = path.join(ROOT, 'referentiel_douane.js'), LIB = path.join(ROOT, 'lib/simulator-reference-data.json');
const DRY = process.argv.includes('--dry-run');
const MARK = 'MAJ 07/12/2026';
const EUR = 655.96, FRET = { usa: 600000, europe: 300000, asie: 450000 };
const PLANCHER = 1500000;
// [date, position tarifaire, millésime, marque, modèle, CAF liquidée, TGC appliquée]
const OBS = [
  ["2025-04-01","870323",2008,"TOYOTA","HIGHLANDER",4470164,1],
  ["2025-04-04","870323",2013,"TOYOTA","RAV4",5749286,1],
  ["2025-04-04","870322",2012,"TOYOTA","COROLLA",3148404,0],
  ["2025-04-07","870323",2009,"TOYOTA","VENZA",4063468,1],
  ["2025-04-09","870322",2017,"TOYOTA","COROLLA",6585635,0],
  ["2025-04-09","870323",2006,"MERCEDES","S-CLASS",2157678,1],
  ["2025-04-09","870324",2011,"KIA","SORENTO",3866682,1],
  ["2025-04-10","870324",2010,"TOYOTA","CAMRY",2738430,1],
  ["2025-04-10","870322",2001,"TOYOTA","YARIS",1500000,0],
  ["2025-04-11","870323",2003,"NISSAN","X-TRAIL",1500000,1],
  ["2025-04-18","870323",2007,"HONDA","CR-V",2349446,1],
  ["2025-04-22","870322",2015,"TOYOTA","COROLLA",4912937,0],
  ["2025-04-23","870322",2014,"BMW","X3",8241935,0],
  ["2025-04-24","870323",2007,"TOYOTA","RAV4",2840760,1],
  ["2025-04-25","870324",2003,"TOYOTA","LAND CRUISER",2162926,1],
  ["2025-05-05","870322",2002,"NISSAN","ALMERA TINO",1500000,0],
  ["2025-05-05","870322",1999,"PEUGEOT","106",1500000,0],
  ["2025-05-05","870323",2011,"LEXUS","RX 450H",6072801,1],
  ["2025-05-08","870324",2005,"LEXUS","RX 330",1500064,1],
  ["2025-05-08","870324",2005,"LEXUS","RX 330",1500064,1],
  ["2025-05-08","870324",2015,"TOYOTA","VENZA",6884394,1],
  ["2025-05-08","870324",2011,"MERCEDES","C-CLASS",4404755,1],
  ["2025-05-13","870323",2010,"TOYOTA","RAV4",4220899,1],
  ["2025-05-14","870324",2007,"CHRYSLER","SEBRING",1500000,1],
  ["2025-05-19","870322",2012,"TOYOTA","CAMRY",3423895,0],
  ["2025-06-03","870322",2007,"TOYOTA","COROLLA VERSO",1619872,0],
  ["2025-06-19","870421",2014,"TOYOTA","HILUX",5009794,0],
  ["2025-07-02","870322",1998,"TOYOTA","AVENSIS",1500000,0],
  ["2025-07-02","870322",1998,"TOYOTA","AVENSIS",1500000,0],
  ["2025-07-02","870322",2004,"NISSAN","ALMERA TINO",1500000,0],
  ["2025-07-04","870322",2005,"HONDA","CIVIC",1500000,0],
  ["2025-07-04","870322",2006,"TOYOTA","COROLLA",1500000,0],
  ["2025-07-04","870322",2007,"TOYOTA","COROLLA VERSO",1719584,0],
  ["2025-07-04","870323",2011,"JEEP","GRAND CHEROKEE",4158583,1],
  ["2025-07-09","870323",2011,"HYUNDAI","TUCSON",3420628,1],
  ["2025-07-16","870323",2009,"TOYOTA","CAMRY",1898800,1],
  ["2025-07-16","870323",2013,"TOYOTA","VENZA",3945396,1],
  ["2025-07-16","870322",1999,"OPEL","ASTRA",1500000,0],
  ["2025-07-18","870322",2014,"FORD","ESCAPE",5322912,0],
  ["2025-07-21","870322",2006,"TOYOTA","COROLLA VERSO",1500001,0],
  ["2025-07-21","870322",2008,"TOYOTA","AURIS",2038295,0],
  ["2025-07-21","870322",2004,"TOYOTA","COROLLA VERSO",1500001,0],
  ["2025-07-21","870322",2009,"TOYOTA","AYGO",1500001,0],
  ["2025-07-24","870322",2007,"TOYOTA","YARIS",1500000,0],
  ["2025-07-31","870323",2015,"HYUNDAI","TUCSON",2365001,1],
  ["2025-08-06","870323",2015,"HYUNDAI","TUCSON",4509522,1],
  ["2025-08-06","870322",2005,"TOYOTA","COROLLA VERSO",1500000,0],
  ["2025-08-06","870323",2009,"TOYOTA","HIGHLANDER",6060867,1],
  ["2025-08-22","870323",2011,"MERCEDES","ML350",5536100,1],
  ["2025-08-22","870323",2009,"NISSAN","ROGUE",3046730,1],
  ["2025-09-05","870322",2010,"TOYOTA","YARIS",1815269,0],
  ["2025-10-15","870321",2009,"TOYOTA","YARIS",2000000,0],
  ["2025-10-15","870321",2014,"VOLKSWAGEN","TIGUAN",6950001,0],
  ["2025-10-20","870322",2004,"KIA","PICANTO",1500001,0],
  ["2025-11-14","870421",2007,"TOYOTA","HILUX",1500000,0],
  ["2026-01-22","870322",2007,"TOYOTA","YARIS",1523593,0],
  ["2026-02-25","870332",2009,"LEXUS","IS 220",2448270,0],
  ["2026-02-25","870322",2012,"KIA","MORNING",2046393,0],
  ["2026-02-25","870322",2012,"KIA","MORNING",2046393,0],
  ["2026-02-25","870322",2013,"KIA","MORNING",2154626,0],
  ["2026-02-25","870323",2013,"KIA","K7",3387831,1],
  ["2026-02-25","870323",2012,"HYUNDAI","GRANDEUR",4125787,1],
  ["2026-02-25","870322",2012,"KIA","MORNING",2046393,0],
  ["2026-02-27","870322",2011,"KIA","SPORTAGE",3463266,0],
  ["2026-02-27","870322",2010,"TOYOTA","COROLLA MATRIX",2951618,0],
  ["2026-02-27","870323",2007,"TOYOTA","RAV4",2840760,1],
  ["2026-02-27","870322",2010,"TOYOTA","COROLLA MATRIX",2951618,0],
  ["2026-03-10","870322",2015,"LEXUS","NX 200T",9980228,0],
  ["2026-04-20","870322",2008,"KIA","MORNING",1500001,0],
  ["2026-04-20","870322",2011,"KIA","MORNING",1833206,0],
  ["2026-04-20","870322",2010,"KIA","MORNING",1518345,0],
  ["2026-04-20","870322",2010,"KIA","MORNING",1518345,0],
  ["2026-04-20","870323",2006,"TOYOTA","HIGHLANDER",2922100,1],
  ["2026-04-20","870322",2009,"KIA","MORNING",1500001,0],
  ["2026-04-20","870322",2011,"MINI","COOPER",3305836,0],
  ["2026-04-20","870322",2012,"KIA","MORNING",2046393,0],
  ["2026-04-20","870322",2012,"KIA","K5",3282877,0],
  ["2026-04-20","870322",2012,"KIA","MORNING",2046393,0],
  ["2026-04-20","870323",2011,"HYUNDAI","GRANDEUR",3679733,1],
  ["2026-05-04","870322",2009,"TOYOTA","VERSO",2651616,0],
  ["2026-05-19","870322",2006,"TOYOTA","YARIS",1500000,0],
  ["2026-05-19","870322",2008,"TOYOTA","YARIS",1500000,0],
  ["2026-05-19","870322",2004,"TOYOTA","AVENSIS",1500000,0],
  ["2026-05-19","870322",2006,"TOYOTA","AVENSIS",1500000,0],
  ["2026-05-19","870323",2010,"LEXUS","RX 350",4486563,1],
  ["2026-05-19","870322",2003,"TOYOTA","AVENSIS",1500000,0],
  ["2026-05-21","870323",2011,"TOYOTA","RAV4",4912937,1],
  ["2026-05-29","870322",2010,"TOYOTA","COROLLA VERSO",2651616,0],
  ["2026-05-29","870323",2007,"TOYOTA","HIGHLANDER",3696131,1],
  ["2026-06-02","870322",2009,"TOYOTA","AVENSIS",2458109,0],
  ["2026-06-03","870322",2008,"TOYOTA","RAV4",3100949,0],
  ["2026-06-03","870323",2010,"LEXUS","RX 350",4486563,1],
  ["2026-06-04","870322",2007,"TOYOTA","AYGO",1500000,0],
  ["2026-06-04","870323",2004,"LEXUS","RX 330",1500000,1],
  ["2026-06-04","870323",2016,"MERCEDES","GLE 350",14867130,1],
  ["2026-06-08","870322",2006,"TOYOTA","YARIS",1500000,0],
  ["2026-06-10","870322",2006,"TOYOTA","YARIS",1500001,0],
  ["2026-06-15","870323",2013,"KIA","SORENTO",5076927,1],
  ["2026-06-16","870323",2004,"LEXUS","RX 330",1500000,1],
  ["2026-06-16","870322",2007,"KIA","PICANTO",1500001,0],
  ["2026-06-18","870421",2006,"FORD","TRANSIT",1500000,0],
  ["2026-06-23","870322",2013,"RENAULT","SANDERO",1500001,0],
  ["2026-06-24","870323",2012,"TOYOTA","CAMRY",3584605,1],
  ["2026-06-25","870322",2008,"TOYOTA","YARIS",1754491,0],
  ["2026-06-25","870323",2005,"LEXUS","RX 300",1500001,1],
  ["2026-06-25","870323",2006,"LEXUS","RX 330",2371093,1],
  ["2026-06-25","870323",2004,"TOYOTA","RAV4",1500001,1],
  ["2026-06-25","870323",2003,"TOYOTA","HIGHLANDER",1500000,1],
  ["2026-06-25","870322",2004,"FIAT","IDEA",1500000,0],
  ["2026-06-26","870422",1998,"MITSUBISHI","CANTER",2500000,0],
  ["2026-07-01","870323",2004,"LEXUS","RX 330",1500000,1],
  ["2026-07-06","870323",2004,"TOYOTA","HIGHLANDER",1500000,1],
  ["2026-07-08","870322",2001,"MITSUBISHI","PAJERO",1500001,0],
  ["2026-07-08","870322",2004,"TOYOTA","PRIUS",1500000,0],
  ["2026-07-10","870322",2010,"TOYOTA","COROLLA",2738431,0],
  ["2026-07-16","870322",2010,"KIA","MORNING",1518344,0],
  ["2026-07-16","870322",2010,"KIA","MORNING",1518344,0],
  ["2026-07-16","870322",2012,"KIA","MORNING",2134946,0],
  ["2026-07-16","870322",2012,"KIA","MORNING",2134946,0],
  ["2026-07-16","870322",2008,"KIA","MORNING",1500000,0],
  ["2026-07-16","870323",2008,"TOYOTA","RAV4",3400950,1],
  ["2026-07-21","870322",2010,"TOYOTA","COROLLA VERSO",2651616,0],
  ["2026-07-28","870323",2003,"TOYOTA","HIGHLANDER",1500000,1],
  ["2026-07-31","870323",2011,"TOYOTA","HIGHLANDER",6044468,1],
  ["2026-08-03","870322",2017,"MERCEDES","GLC 300",13194432,0],
  ["2026-08-07","870322",2006,"TOYOTA","MATRIX",1589843,0],
  ["2026-08-10","870322",2005,"HONDA","JAZZ",1500000,0],
  ["2026-08-10","870323",2006,"LEXUS","RX 330",2364532,1],
  ["2026-08-10","870322",2008,"TOYOTA","YARIS",1500000,0],
  ["2026-08-10","870323",2008,"LEXUS","RX 350",1895521,1],
  ["2026-08-10","870322",2007,"TOYOTA","AURIS",2038294,0],
  ["2026-08-20","870331",2008,"TOYOTA","YARIS",1500000,0],
  ["2026-08-27","870322",2009,"TOYOTA","MATRIX",2551481,0],
  ["2026-08-27","870323",2009,"HONDA","PILOT",3781406,1],
  ["2026-09-02","870322",2003,"TOYOTA","AVENSIS",1500000,0],
  ["2026-09-11","870322",2012,"KIA","SOUL",2597398,0],
  ["2026-09-15","870323",2011,"TOYOTA","MATRIX",3407509,1],
  ["2026-09-17","870323",2003,"TOYOTA","PREVIA",1500000,1],
  ["2026-09-18","870421",2006,"DODGE","RAM 2500",6188780,0],
  ["2026-09-22","870322",2011,"HYUNDAI","ELANTRA",2023433,0],
  ["2026-09-22","870322",2007,"CITROEN","C1",1500004,0],
  ["2026-09-22","870322",2004,"FIAT","PUNTO",1500004,0],
  ["2026-09-22","870322",2005,"TOYOTA","COROLLA VERSO",1500004,0],
  ["2026-09-30","870323",2018,"HONDA","ACCORD",2744289,1],
  ["2026-10-07","870323",2005,"LEXUS","RX 330",1500001,1],
  ["2026-10-07","870323",2004,"LEXUS","RX 330",1500001,1],
  ["2026-10-08","870323",2015,"TOYOTA","RAV4",6881201,1],
  ["2026-10-09","870322",2005,"TOYOTA","COROLLA MATRIX",1500000,0],
  ["2026-10-09","870322",2013,"NISSAN","JUKE",3587898,0],
  ["2026-10-09","870322",2012,"KIA","RIO",2328455,0],
  ["2026-10-09","870322",2011,"NISSAN","JUKE",3027052,0],
  ["2026-10-09","870322",2010,"TOYOTA","COROLLA",2656435,0],
  ["2026-10-13","870322",2012,"RENAULT","SCENIC",2900881,0],
  ["2026-10-13","870322",2004,"TOYOTA","YARIS",1500000,0],
  ["2026-10-13","870322",2005,"TOYOTA","PRIUS",1500000,0],
  ["2026-10-13","870322",2005,"SUZUKI","IGNIS",1520968,0],
  ["2026-10-14","870324",2015,"TOYOTA","HIGHLANDER",12331992,1],
  ["2026-10-15","870324",2014,"INFINITI","QX60",7012010,1],
  ["2026-10-21","870322",2009,"NISSAN","QASHQAI",2746732,0],
  ["2026-10-21","870322",2005,"TOYOTA","COROLLA VERSO",1949739,0],
  ["2026-10-28","870323",2009,"FORD","ESCAPE",1500001,1],
  ["2026-11-05","870323",2010,"TOYOTA","HIGHLANDER",6716829,1],
  ["2026-11-05","870323",2014,"DODGE","GRAND CARAVAN",7749967,1],
  ["2026-11-11","870322",2010,"TOYOTA","COROLLA",2738421,0],
  ["2026-11-12","870322",2008,"TOYOTA","CAMRY",3100000,0],
  ["2026-11-12","870322",2007,"TOYOTA","CAMRY",2600000,0],
  ["2026-11-12","870322",2011,"TOYOTA","YARIS",2300000,0],
  ["2026-11-12","870322",2015,"TOYOTA","WISH",4050000,0],
  ["2026-11-18","870322",2009,"TOYOTA","AYGO",1500002,0],
  ["2026-11-18","870322",2008,"TOYOTA","AYGO",1500002,0],
  ["2026-11-20","870323",2013,"HYUNDAI","TUCSON",3325515,1],
  ["2026-11-24","870322",2008,"CITROEN","C CROSSER",1844786,0]
];
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
const BRANDS = { MERCEDES: 'MERCEDES BENZ' };

function impliedCote(caf) {
  let best = null;
  for (const zone of Object.keys(FRET)) {
    const c = (caf - FRET[zone]) / EUR, d = Math.abs(c - Math.round(c));
    if (c > 0 && (!best || d < best.d)) best = { zone, cote: Math.round(c), d };
  }
  // Tolérance de 0,025 EUR (environ 16 F) : au-delà, la CAF vient d'une facture et non d'une cote du barème.
  return best && best.d <= 0.025 ? best : null;
}

function main() {
  const text = fs.readFileSync(JS, 'utf8');
  const match = text.match(/var REF_DOUANE = (\{[\s\S]*\});\s*$/);
  if (!match) throw new Error('REF_DOUANE introuvable dans referentiel_douane.js');
  if (text.includes(MARK)) { console.log('Référentiel déjà à jour (' + MARK + ') : rien à faire.'); return; }
  const REF = JSON.parse(match[1]);
  const brandKey = b => { const want = norm(BRANDS[b] || b); return Object.keys(REF).find(k => norm(k) === want) || null; };
  // Regroupement des observations par marque, modèle, millésime.
  const groups = new Map();
  for (const [date, hs, year, brand, model, caf, tgc] of OBS) {
    const key = [brand, model, year].join('|');
    if (!groups.has(key)) groups.set(key, { brand, model, year, hs, items: [] });
    groups.get(key).items.push({ date, caf, tgc });
  }
  const log = [];
  for (const g of groups.values()) {
    const cat = g.hs.startsWith('8704') ? 'C' : g.items.some(i => i.tgc) ? 'A' : 'B';
    // Valeur la plus fréquente du groupe : plancher ou cote ronde.
    const votes = new Map();
    for (const it of g.items) {
      let v;
      if (it.caf <= PLANCHER + 100) v = 'p';
      else { const c = impliedCote(it.caf); v = c ? 'c|' + c.cote + '|' + c.zone : null; }
      if (v) votes.set(v, (votes.get(v) || 0) + 1);
    }
    const label = g.year + ' ' + g.brand + ' ' + g.model;
    if (!votes.size) { log.push(['ignorée (valeur de facture, pas une cote du barème)', label, g.items.map(i => i.caf).join(', ')]); continue; }
    const [winner, n] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
    const rec = winner === 'p' ? ['p', PLANCHER, cat, n] : ['c', +winner.split('|')[1], cat, n, winner.split('|')[2]];
    let B = brandKey(g.brand);
    if (!B) { B = BRANDS[g.brand] || g.brand; REF[B] = {}; }
    let M = Object.keys(REF[B]).find(k => norm(k) === norm(g.model));
    if (!M) { M = norm(g.model); REF[B][M] = { lbl: g.model, y: {} }; }
    const cur = REF[B][M].y[String(g.year)];
    const show = r => r[0] === 'p' ? 'plancher' : r[1] + ' EUR ' + r[4];
    if (!cur) { REF[B][M].y[String(g.year)] = rec; log.push(['ajoutée', label, show(rec) + ' (' + n + ' obs.)']); continue; }
    const same = cur[0] === rec[0] && (rec[0] === 'p' || cur[1] === rec[1]);
    if (same) { cur[3] += n; log.push(['confirmée', label, show(cur) + ' (' + cur[3] + ' obs.)']); continue; }
    if (cur[3] >= 3 || n < 2) { log.push(['gardée (référentiel mieux appuyé)', label, show(cur) + ' (' + cur[3] + ' obs.) ; observé ' + show(rec) + ' (' + n + ' obs.)']); continue; }
    REF[B][M].y[String(g.year)] = rec; log.push(['remplacée', label, show(cur) + ' (' + cur[3] + ' obs.) -> ' + show(rec) + ' (' + n + ' obs.)']);
  }
  const order = ['ajoutée', 'remplacée', 'confirmée', 'gardée (référentiel mieux appuyé)', 'ignorée (valeur de facture, pas une cote du barème)'];
  for (const kind of order) { const l = log.filter(x => x[0] === kind); console.log('\n' + kind + ' : ' + l.length); if (kind !== 'confirmée') for (const x of l) console.log('  ' + x[1] + ' | ' + x[2]); }
  if (DRY) return;
  const refText = JSON.stringify(REF);
  const lines = text.split('\n');
  lines[2] = lines[2].replace(/\s*$/, '') + ' ' + MARK + ' : liquidations Customs Webb 2025-2026 intégrées (tools/update_referentiel_2026_12.cjs).';
  const head = lines.slice(0, 3).join('\n');
  fs.writeFileSync(JS, head + '\nvar REF_DOUANE = ' + refText + ';\n');
  // Copie serveur : seule la section REF_DOUANE et l'empreinte du fichier source changent.
  const raw = fs.readFileSync(LIB, 'utf8'), startKey = '{"REF_DOUANE":';
  if (!raw.startsWith(startKey)) throw new Error('Structure inattendue de simulator-reference-data.json');
  let depth = 0, end = -1;
  for (let i = startKey.length; i < raw.length; i++) { const ch = raw[i]; if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth === 0) { end = i + 1; break; } } }
  const hash = createHash('sha256').update(fs.readFileSync(JS)).digest('hex');
  let out = startKey + refText + raw.slice(end);
  out = out.replace(/("referentiel_douane\.js":\s*")[0-9a-f]{64}(")/, '$1' + hash + '$2');
  JSON.parse(out);
  fs.writeFileSync(LIB, out);
  console.log('\nFichiers écrits : referentiel_douane.js, lib/simulator-reference-data.json (empreinte ' + hash.slice(0, 12) + '…).');
}
main();
