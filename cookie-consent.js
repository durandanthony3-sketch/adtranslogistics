/**
 * Bandeau cookies — AD TRANS LOGISTICS (version compacte, 15/10/2026)
 * Le site n'utilise que des cookies techniques (session client, paiement sécurisé, préférences) :
 * un simple avis non bloquant suffit. Mémorisé dans localStorage.
 */
(function () {
  'use strict';
  var STORAGE_KEY = 'adtl_cookie_consent';
  try { if (localStorage.getItem(STORAGE_KEY)) return; } catch (e) { return; }

  var style = document.createElement('style');
  style.textContent = [
    '#cookie-banner{position:fixed;left:16px;bottom:16px;z-index:9998;max-width:460px;width:calc(100% - 32px);box-sizing:border-box;display:flex;align-items:center;gap:12px;background:#fff;color:#0A0A0A;border:1px solid #D4D4D4;border-radius:14px;box-shadow:0 12px 32px -14px rgba(10,10,10,.35);padding:8px 8px 8px 14px;font-family:"Instrument Sans",sans-serif;opacity:0;transform:translateY(12px);transition:opacity .35s ease,transform .35s ease;}',
    '#cookie-banner.show{opacity:1;transform:none;}',
    '#cookie-banner p{flex:1;margin:0;font-size:12.5px;line-height:1.4;color:#404040;}',
    '#cookie-banner .cb-ok{background:#0A0A0A!important;color:#fff!important;border:0;border-radius:10px;min-width:56px;min-height:44px;padding:0 14px;font:700 14px "Instrument Sans",sans-serif;cursor:pointer;width:auto!important;flex:none;}',
    '#cookie-banner a{color:#0A0A0A!important;text-decoration:underline;background:transparent!important;}',
    '@media(max-width:1023px){#cookie-banner{left:12px;width:calc(100% - 24px);bottom:70px;}}'
  ].join('\n');
  document.head.appendChild(style);

  var EN = String(document.documentElement.lang || '').slice(0, 2).toLowerCase() === 'en';
  var banner = document.createElement('div');
  banner.id = 'cookie-banner';
  banner.setAttribute('role', 'dialog');
  banner.setAttribute('aria-label', EN ? 'Cookie information' : 'Information sur les cookies');
  banner.innerHTML = EN
    ? '<p>Essential cookies only, no advertising trackers. <a href="/confidentialite">Learn more</a></p><button class="cb-ok" type="button" onclick="cookieConsent(true)">OK</button>'
    : '<p>Cookies techniques uniquement, aucun traceur publicitaire. <a href="/confidentialite">En savoir plus</a></p><button class="cb-ok" type="button" onclick="cookieConsent(true)">OK</button>';
  document.body.appendChild(banner);
  setTimeout(function () { banner.classList.add('show'); }, 1200);

  // Simple information : elle s'efface dès que le visiteur remplit un formulaire, sans rien enregistrer à sa place.
  document.addEventListener('focusin', function masquer(event) {
    if (!event.target.closest || !event.target.closest('form,input,select,textarea') || event.target.closest('#cookie-banner')) return;
    document.removeEventListener('focusin', masquer);
    var el = document.getElementById('cookie-banner');
    if (el) el.remove();
  });

  window.cookieConsent = function (accepted) {
    try { localStorage.setItem(STORAGE_KEY, accepted ? 'accepted' : 'refused'); } catch (e) {}
    var el = document.getElementById('cookie-banner');
    if (el) { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 400); }
  };
})();
