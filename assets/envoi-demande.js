/* Envoi des demandes sans quitter la page.
 * Le service d'acheminement peut mettre plus d'une minute à répondre : le client voit l'envoi en cours,
 * ne peut pas l'envoyer deux fois, et garde WhatsApp à portée de main. Sans JavaScript, le formulaire part comme avant. */
(function () {
  'use strict';
  const WHATSAPP = 'https://wa.me/2290197500555?text=';
  const DELAI = 150000;
  const forms = document.querySelectorAll('form[action^="https://formsubmit.co/"]');
  if (!forms.length || !window.fetch || !window.FormData) return;

  const style = document.createElement('style');
  style.textContent = '.envoi-suivi{margin:16px 0 0;padding:16px 18px;border:1px solid #d4d4d4;border-radius:14px;background:#fafafa;font-size:14.5px;line-height:1.6;color:#262626}.envoi-suivi strong{display:block;font-size:16px;color:#0a0a0a;margin-bottom:4px}.envoi-suivi p{margin:0}.envoi-suivi .envoi-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}.envoi-suivi a,.envoi-suivi button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 18px;border-radius:999px;border:1px solid #0a0a0a;background:#fff;color:#0a0a0a;font:600 14px/1.3 inherit;font-family:inherit;text-decoration:none;cursor:pointer}.envoi-suivi .envoi-principal{background:#0a0a0a;color:#fff}.envoi-barre{height:4px;border-radius:4px;background:#e5e5e5;overflow:hidden;margin-top:12px}.envoi-barre::after{content:"";display:block;height:100%;width:35%;background:#0a0a0a;border-radius:4px;animation:envoi 1.6s ease-in-out infinite alternate}@keyframes envoi{from{transform:translateX(-10%)}to{transform:translateX(200%)}}@media(prefers-reduced-motion:reduce){.envoi-barre::after{animation:none;width:100%}}';
  document.head.appendChild(style);

  function resume(form) {
    const lignes = ['Bonjour AD TRANS LOGISTICS, voici ma demande :'];
    form.querySelectorAll('input,select,textarea').forEach(function (champ) {
      if (!champ.name || champ.name.charAt(0) === '_' || champ.disabled || champ.type === 'hidden' || !String(champ.value).trim()) return;
      const label = champ.labels && champ.labels[0] ? champ.labels[0].textContent : champ.name;
      lignes.push(label.replace(/\*|\(facultatif\)/g, '').replace(/\s+/g, ' ').trim() + ' : ' + String(champ.value).trim());
    });
    return WHATSAPP + encodeURIComponent(lignes.join('\n').slice(0, 1500));
  }

  forms.forEach(function (form) {
    const bouton = form.querySelector('button[type="submit"]');
    const libelle = bouton ? bouton.innerHTML : '';
    const suivi = document.createElement('div');
    suivi.className = 'envoi-suivi'; suivi.hidden = true;
    suivi.setAttribute('role', 'status'); suivi.setAttribute('aria-live', 'polite');
    form.insertAdjacentElement('afterend', suivi);
    let enCours = false, natif = false;

    function afficher(titre, texte, options) {
      suivi.replaceChildren();
      const t = document.createElement('strong'); t.textContent = titre;
      const p = document.createElement('p'); p.textContent = texte;
      suivi.append(t, p);
      if (options.attente) { const barre = document.createElement('div'); barre.className = 'envoi-barre'; suivi.append(barre); }
      const actions = document.createElement('div'); actions.className = 'envoi-actions';
      if (options.reessayer) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'envoi-principal'; b.textContent = 'Réessayer';
        b.addEventListener('click', function () { form.requestSubmit ? form.requestSubmit() : bouton.click(); });
        actions.append(b);
      }
      if (options.whatsapp) {
        const a = document.createElement('a'); a.href = options.lien; a.target = '_blank'; a.rel = 'noopener'; a.textContent = options.whatsapp;
        actions.append(a);
      }
      if (actions.children.length) suivi.append(actions);
      suivi.hidden = false;
    }
    const retenir = function (event) { event.preventDefault(); event.returnValue = ''; };

    form.addEventListener('submit', async function (event) {
      if (event.defaultPrevented) return;
      if (natif) return;
      event.preventDefault();
      if (enCours) return;
      enCours = true;
      const lien = resume(form);
      const donnees = {};
      new FormData(form).forEach(function (valeur, nom) { if (typeof valeur === 'string' && nom !== '_next') donnees[nom] = valeur; });
      if (donnees._replyto === '' || donnees._replyto === undefined) { const mail = donnees.Email || donnees.email; if (mail) donnees._replyto = mail; else delete donnees._replyto; }
      donnees._captcha = 'false';
      donnees._template = 'table';
      if (bouton) { bouton.disabled = true; bouton.textContent = 'Envoi en cours…'; }
      afficher('Votre demande est en cours d’envoi', 'Cela peut prendre jusqu’à deux minutes. Gardez cette page ouverte, un seul envoi suffit.', { attente: true, whatsapp: 'Pressé ? Envoyer sur WhatsApp', lien: lien });
      suivi.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      window.addEventListener('beforeunload', retenir);
      const controle = new AbortController();
      const minuterie = setTimeout(function () { controle.abort(); }, DELAI);
      let envoye = false;
      try {
        const reponse = await fetch(form.action.replace('formsubmit.co/', 'formsubmit.co/ajax/'), {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(donnees), signal: controle.signal
        });
        natif = !reponse.ok;
        const retour = await reponse.json();
        envoye = reponse.ok && String(retour.success) === 'true';
        // Refus explicite : le bouton Réessayer utilise alors l'envoi classique du formulaire.
        natif = !envoye;
      } catch (_) { envoye = false; }
      clearTimeout(minuterie);
      window.removeEventListener('beforeunload', retenir);
      enCours = false;
      if (bouton) { bouton.disabled = false; bouton.innerHTML = libelle; }
      if (envoye) {
        form.hidden = true; form.style.display = 'none';
        afficher('Demande envoyée', 'Nous vous répondons sous 24 h ouvrées, par téléphone, WhatsApp ou e-mail.', { whatsapp: 'Nous écrire sur WhatsApp', lien: WHATSAPP + encodeURIComponent('Bonjour AD TRANS LOGISTICS, je viens d’envoyer une demande sur votre site.') });
        form.dispatchEvent(new CustomEvent('adtl:demande-envoyee', { bubbles: true }));
        suivi.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        afficher('L’envoi n’a pas pu être confirmé', 'Vos informations restent dans le formulaire. Le plus sûr : envoyez-les sur WhatsApp, le message est déjà rédigé. Vous pouvez aussi réessayer.', { reessayer: true, whatsapp: 'Envoyer sur WhatsApp', lien: lien });
      }
    });
  });
})();
