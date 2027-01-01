'use strict';

// Demandes envoyées depuis les formulaires du site : un seul destinataire, AD TRANS LOGISTICS.
// Le service d'e-mail est celui des rapports payés (lib/mail-transport.cjs : Brevo ou Resend).
// Sans service configuré, la réponse 503 « email_unavailable » fait proposer WhatsApp au client.
const { createMailTransport } = require('./mail-transport.cjs');
const { normalizeEmail } = require('./customer-email.cjs');

const RECIPIENT = 'adtranslogistics@hotmail.com';
const MAX_BODY_BYTES = 24 * 1024, MAX_FIELDS = 40, MAX_VALUE = 4000;
const WINDOW_MS = 10 * 60 * 1000, MAX_PER_WINDOW = 6;

class RequestError extends Error {
  constructor(code, message, status) { super(message); this.code = code; this.status = status; }
}
const clean = (value, max) => String(value).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const oneLine = (value, max) => clean(value, max).replace(/\s+/g, ' ');

function buildMessage(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError('invalid_request', 'La demande est invalide.', 400);
  const lines = [];
  let replyTo = null;
  for (const [key, value] of Object.entries(body)) {
    if (key.startsWith('_') || typeof value !== 'string' || !value.trim()) continue;
    if (lines.length >= MAX_FIELDS) throw new RequestError('invalid_request', 'La demande contient trop de champs.', 400);
    const text = clean(value, MAX_VALUE);
    if (!replyTo && /^e-?mail$/i.test(key.trim())) replyTo = normalizeEmail(text);
    lines.push(oneLine(key, 80).replace(/_/g, ' ') + ' : ' + text);
  }
  if (!lines.length) throw new RequestError('invalid_request', 'La demande est vide.', 400);
  return {
    to: RECIPIENT, ...(replyTo && replyTo !== RECIPIENT ? { replyTo } : {}),
    subject: oneLine(typeof body._subject === 'string' ? body._subject : '', 160) || 'Nouvelle demande - AD TRANS LOGISTICS',
    text: lines.join('\n') + '\n\nEnvoyé depuis www.adtranslogistics.com'
  };
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    if (Buffer.byteLength(JSON.stringify(req.body)) > MAX_BODY_BYTES) throw new RequestError('request_too_large', 'La demande est trop volumineuse.', 413);
    return req.body;
  }
  let text = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? String(req.body) : '';
  if (!text) for await (const part of req) { text += part; if (Buffer.byteLength(text) > MAX_BODY_BYTES) break; }
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) throw new RequestError('request_too_large', 'La demande est trop volumineuse.', 413);
  try { return JSON.parse(text); } catch { throw new RequestError('invalid_request', 'La demande est invalide.', 400); }
}

function createSiteRequestHandler({ env = process.env, fetch: fetchImpl = globalThis.fetch, now = Date.now, log = console } = {}) {
  const transport = createMailTransport({ env, fetch: fetchImpl });
  const origins = new Set(['https://www.adtranslogistics.com', 'https://adtranslogistics.com']);
  if (typeof env.VERCEL_URL === 'string' && /^[a-z0-9.-]+\.vercel\.app$/i.test(env.VERCEL_URL)) origins.add('https://' + env.VERCEL_URL);
  const recent = new Map();

  function limit(ip) {
    const since = now() - WINDOW_MS;
    for (const [key, times] of recent) { const kept = times.filter(t => t > since); if (kept.length) recent.set(key, kept); else recent.delete(key); }
    const times = recent.get(ip) || [];
    if (times.length >= MAX_PER_WINDOW) throw new RequestError('too_many_requests', 'Trop de demandes envoyées. Réessayez dans quelques minutes ou écrivez-nous sur WhatsApp.', 429);
    recent.set(ip, times.concat(now()));
  }

  return async function handler(req, res) {
    const reply = (status, data) => { res.statusCode = status; res.end(JSON.stringify(data)); };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    try {
      if (String(req.method || '').toUpperCase() !== 'POST') { res.setHeader('Allow', 'POST'); throw new RequestError('method_not_allowed', 'Méthode non autorisée.', 405); }
      if (!origins.has(String(req.headers?.origin || ''))) throw new RequestError('invalid_origin', 'Cette demande doit provenir du site AD TRANS LOGISTICS.', 403);
      const body = await readJson(req);
      const message = buildMessage(body);
      // Champ piège rempli : robot. Réponse neutre, aucun envoi.
      if (typeof body._honey === 'string' && body._honey.trim()) return reply(200, { success: true });
      if (transport.provider === 'none') throw new RequestError('email_unavailable', 'L’envoi par e-mail est indisponible. Envoyez votre demande sur WhatsApp.', 503);
      limit(String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'inconnu');
      try { await transport.send(message); }
      catch (error) {
        log.error(JSON.stringify({ event: 'site_request_failed', reason: error.message, providerStatus: error.providerStatus || null }));
        throw new RequestError('email_failed', 'L’envoi a échoué. Envoyez votre demande sur WhatsApp.', 502);
      }
      return reply(200, { success: true });
    } catch (error) {
      const known = error instanceof RequestError;
      return reply(known ? error.status : 500, { success: false, code: known ? error.code : 'server_error', message: known ? error.message : 'Une erreur est survenue. Envoyez votre demande sur WhatsApp.' });
    }
  };
}

module.exports = { createSiteRequestHandler, buildMessage };
