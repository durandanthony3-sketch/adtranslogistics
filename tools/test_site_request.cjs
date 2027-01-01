'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Readable}=require('node:stream');
const {createSiteRequestHandler}=require('../lib/site-request.cjs');
const ORIGIN='https://www.adtranslogistics.com';
function call(handler,body,{method='POST',origin=ORIGIN,ip='1.1.1.1'}={}){
  const req=Readable.from([Buffer.from(typeof body==='string'?body:JSON.stringify(body))]);
  req.method=method;req.headers={origin,'x-forwarded-for':ip};
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},end(t){this.body=JSON.parse(t);}};
  return handler(req,res).then(()=>res);
}
const demande={_subject:'Nouvelle demande Importation - AD TRANS LOGISTICS',_honey:'',Nom:'Test',Email:'client@example.com',Details:'Ligne 1\nLigne 2'};
function withMail(reply={ok:true,text:async()=>'{"messageId":"1"}'}){
  const sent=[];
  return {sent,handler:createSiteRequestHandler({env:{BREVO_API_KEY:'local'},log:{error(){}},fetch:async(url,o)=>{sent.push({url,body:JSON.parse(o.body)});return reply;}})};
}
test('without an e-mail provider the client is told to use WhatsApp',async()=>{
  const res=await call(createSiteRequestHandler({env:{},fetch:async()=>{throw new Error('no call expected');}}),demande);
  assert.equal(res.statusCode,503);assert.equal(res.body.code,'email_unavailable');assert.equal(res.body.success,false);
});
test('a request goes only to ADTL, with the client as reply address',async()=>{
  const {sent,handler}=withMail(),res=await call(handler,demande);
  assert.equal(res.statusCode,200);assert.equal(res.body.success,true);assert.equal(sent.length,1);
  assert.deepEqual(sent[0].body.to,[{email:'adtranslogistics@hotmail.com'}]);assert.deepEqual(sent[0].body.replyTo,{email:'client@example.com'});
  assert.equal(sent[0].body.cc,undefined);assert.match(sent[0].body.textContent,/Nom : Test\nEmail : client@example\.com\nDetails : Ligne 1\nLigne 2/);assert.doesNotMatch(sent[0].body.textContent,/_honey|_subject/);
});
test('injected recipients and multi-line subjects are ignored',async()=>{
  const {sent,handler}=withMail();await call(handler,{...demande,_cc:'x@evil.test',to:'x@evil.test',_subject:'A\r\nBcc: x@evil.test',Email:'a@b.co,c@d.co'});
  assert.deepEqual(sent[0].body.to,[{email:'adtranslogistics@hotmail.com'}]);assert.equal(sent[0].body.cc,undefined);assert.equal(sent[0].body.bcc,undefined);
  assert.doesNotMatch(sent[0].body.subject,/[\r\n]/);assert.deepEqual(sent[0].body.replyTo.email,'adtranslogistics@hotmail.com');
});
test('other origins, methods, oversized, empty and robot requests send nothing',async()=>{
  const {sent,handler}=withMail();
  assert.equal((await call(handler,demande,{origin:'https://evil.test'})).statusCode,403);
  assert.equal((await call(handler,demande,{method:'GET'})).statusCode,405);
  assert.equal((await call(handler,{Nom:'x'.repeat(30000)})).statusCode,413);
  assert.equal((await call(handler,{_subject:'x'})).statusCode,400);
  assert.equal((await call(handler,'pas du json')).statusCode,400);
  assert.equal((await call(handler,{...demande,_honey:'robot'})).statusCode,200);
  assert.equal(sent.length,0);
});
test('a provider refusal is reported and repeated sends are limited',async()=>{
  const refused=withMail({ok:false,status:401,text:async()=>'no'});assert.equal((await call(refused.handler,demande)).body.code,'email_failed');
  const {handler,sent}=withMail();for(let i=0;i<6;i++)assert.equal((await call(handler,demande)).statusCode,200);
  assert.equal((await call(handler,demande)).statusCode,429);assert.equal(sent.length,6);assert.equal((await call(handler,demande,{ip:'2.2.2.2'})).statusCode,200);
});
