'use strict';
// Taux du tarif douanier renvoyés avec la recherche de codes SH (droit de douane, TVA, accise).
const test=require('node:test'),assert=require('node:assert/strict');
const {createGoodsEngine}=require('../lib/goods-engine.cjs');
const rows=[
  {code:'4011100000',description:'PNEUS POUR VOITURES',hsCode:'401110',pr1:'00',pr2:'00',supplementaryUnit1Code:'U',tax01:'10.00',tax02:'18.00',tax03:null},
  {code:'2402200000',description:'CIGARETTES',hsCode:'240220',pr1:'00',pr2:'00',tax01:20,tax02:18,tax03:'40.00'},
  {code:'3004900000',description:'MEDICAMENTS',hsCode:'300490',pr1:'00',pr2:'00',tax01:'0.00',tax02:'0.00'},
  {code:'9999999999',description:'LIGNE SANS TAUX',hsCode:'999999',pr1:'99',pr2:'99',tax01:'',tax02:'abc',tax03:-5}
];
const seen=[];
const engine=createGoodsEngine({fetch:async(url,options)=>{seen.push(JSON.parse(options.body));return {ok:true,text:async()=>JSON.stringify({resultList:rows})};}});
test('la recherche de codes SH demande et renvoie les taux du tarif',async()=>{
  const out=await engine.references('commodity','40');
  assert.ok(['tax01','tax02','tax03'].every(f=>seen[0].selectFields.includes(f)));
  assert.deepEqual([out[0].dd,out[0].tva,out[0].excise],[10,18,null]);
  assert.deepEqual([out[1].dd,out[1].tva,out[1].excise],[20,18,40]);
  assert.deepEqual([out[2].dd,out[2].tva,out[2].excise],[0,0,null]);
  assert.equal(out[0].unit,'U');
});
test('un taux absent ou illisible reste null, jamais zéro',async()=>{
  const out=await engine.references('commodity','99');
  assert.deepEqual([out[3].dd,out[3].tva,out[3].excise],[null,null,null]);
});
test('les pays et devises ne portent pas de taux tarifaires',async()=>{
  const out=await engine.references('country','CN');
  assert.equal('dd' in out[0],false);
});
