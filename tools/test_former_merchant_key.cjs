'use strict';
// Après un changement de clés KKiaPay, un rapport déjà payé reste lisible,
// mais un devis ou une commande créés avec l'ancienne clé sont refusés.
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('crypto');
const {createGoodsEngine}=require('../lib/goods-engine.cjs');
const {createPaymentService}=require('../lib/payment-service.cjs');
const fixture=require('./fixtures/goods-container.cjs');
const base={PAYMENT_ENABLED:'true',KKIAPAY_SANDBOX:'true',KKIAPAY_PRIVATE_KEY:'local-private',KKIAPAY_SECRET_KEY:'local-secret',ADTL_PAYMENT_SIGNING_SECRET:'local-test-secret-at-least-thirty-two-characters'};
const device='a'.repeat(64),customer={firstName:'Test',lastName:'Local',phone:'+2290197000000',email:'test@example.com'};
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
function service(publicKey,former,transaction){
  const engine=createGoodsEngine({fees:fixture.fees,fetch:fixture.transport()});
  return createPaymentService({env:{...base,KKIAPAY_PUBLIC_KEY:publicKey},product:'goods',compute:engine.compute,normalizeInput:engine.normalizeInput,formerMerchantKeyHashes:former,fetch:async()=>({ok:true,text:async()=>JSON.stringify(transaction.value)}),notifySubmission:async()=>{}});
}
async function paidWithOldKey(){
  const transaction={},old=service('old-public',[],transaction);
  const quote=await old.quote({input:fixture.input},device),order=await old.order({quoteToken:quote.quoteToken,customer},device);
  transaction.value={transactionId:'QA_OLD_KEY',partnerId:order.orderId,amount:500,currency:'XOF',status:'SUCCESS',type:'DEBIT'};
  return {quote,order,paid:await old.verify({orderToken:order.orderToken,transactionId:'QA_OLD_KEY'},device),transaction};
}
test('a report paid with a declared former key stays readable on the same device only',async()=>{
  const {paid,transaction}=await paidWithOldKey(),current=service('new-public',[hash('old-public')],transaction);
  const again=await current.result({receiptToken:paid.receiptToken},device);
  assert.deepEqual(again.result.budget,paid.result.budget);
  await assert.rejects(current.result({receiptToken:paid.receiptToken},'b'.repeat(64)),{code:'invalid_token'});
});
test('a former key never revives a quote or an order, and an undeclared key is refused',async()=>{
  const {quote,order,paid,transaction}=await paidWithOldKey(),current=service('new-public',[hash('old-public')],transaction);
  await assert.rejects(current.order({quoteToken:quote.quoteToken,customer},device),{code:'invalid_token'});
  await assert.rejects(current.verify({orderToken:order.orderToken,transactionId:'QA_OLD_KEY'},device),{code:'invalid_token'});
  await assert.rejects(current.result({receiptToken:order.orderToken},device),{code:'invalid_token'});
  await assert.rejects(service('new-public',[],transaction).result({receiptToken:paid.receiptToken},device),{code:'invalid_token'});
});
