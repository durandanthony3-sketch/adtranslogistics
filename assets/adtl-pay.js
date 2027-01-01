/* ADTL Pay — agrégateur de paiement (KkiaPay : MTN MoMo, Moov, cartes Visa/Mastercard)
 * ────────────────────────────────────────────────────────────────────────────
 * CLÉ PUBLIQUE : lue sur le serveur (/api/sim-pay?action=config), donc dans la
 * variable Vercel KKIAPAY_PUBLIC_KEY, comme pour les simulateurs.
 * Pour changer de clés KkiaPay, modifiez seulement les variables Vercel
 * KKIAPAY_PUBLIC_KEY, KKIAPAY_PRIVATE_KEY et KKIAPAY_SECRET_KEY, puis redéployez.
 *    ⚠ N'écrivez jamais de clé dans ce fichier : il est public.
 * Si le serveur répond que le paiement est désactivé, les pages basculent sur la
 * commande WhatsApp.
 */
window.ADTL_PAY = {
  publicKey: '',
  sandbox: false,
  disabled: false,
  theme: '#0D1B2A',

  configured: function () {
    return !this.disabled;
  },

  _configuring: null,
  _configure: function () {
    var self = this;
    if (this.publicKey) return Promise.resolve();
    if (this._configuring) return this._configuring;
    this._configuring = fetch('/api/sim-pay?action=config', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('config');
      return r.json();
    }).then(function (c) {
      self.disabled = !(c && c.enabled && c.publicKey);
      if (self.disabled) throw new Error('disabled');
      self.publicKey = c.publicKey;
      self.sandbox = c.sandbox === true;
    });
    /* Une panne passagère ne doit pas bloquer l'essai suivant. */
    this._configuring.catch(function () { self._configuring = null; });
    return this._configuring;
  },

  _loading: null,
  _load: function () {
    if (window.openKkiapayWidget) return Promise.resolve();
    if (this._loading) return this._loading;
    this._loading = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://cdn.kkiapay.me/k.js';
      s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
    return this._loading;
  },

  /* open(montantXOF, motif, meta{name,email,phone,ref}, onSuccess(txId), onFailure(resp)) */
  open: function (amount, reason, meta, onSuccess, onFailure) {
    var self = this;
    meta = meta || {};
    var fail = function (resp) {
      try {
        self.notifyAdmin({
          _subject: 'ECHEC PAIEMENT KKIAPAY — a relancer',
          Motif: reason || '', Montant: amount + ' F', Reference: meta.ref || '',
          Nom: meta.name || '', Telephone: meta.phone || '', Email: meta.email || ''
        });
      } catch (e) {}
      if (typeof onFailure === 'function') { onFailure(resp); }
      else { alert("Le paiement n'a pas abouti. Utilisez le paiement MTN MoMo manuel ou contactez-nous sur WhatsApp au 01 97 50 05 55."); }
    };
    Promise.all([this._configure(), this._load()]).then(function () {
      try {
        if (typeof addKkiapayListener === 'function') {
          var okHandler = function (resp) {
            try { removeKkiapayListener && removeKkiapayListener('success', okHandler); } catch (e) {}
            try { removeKkiapayListener && removeKkiapayListener('failed', koHandler); } catch (e) {}
            onSuccess((resp && (resp.transactionId || resp.transaction_id)) || 'tx-' + Date.now());
          };
          var koHandler = function (resp) {
            try { removeKkiapayListener && removeKkiapayListener('success', okHandler); } catch (e) {}
            try { removeKkiapayListener && removeKkiapayListener('failed', koHandler); } catch (e) {}
            fail(resp);
          };
          addKkiapayListener('success', okHandler);
          addKkiapayListener('failed', koHandler);
        }
        openKkiapayWidget({
          amount: amount,
          api_key: self.publicKey,
          key: self.publicKey,
          sandbox: self.sandbox,
          phone: (meta.phone || '').replace(/\D/g, ''),
          name: meta.name || '',
          email: meta.email || '',
          reason: reason || 'Paiement AD TRANS LOGISTICS',
          data: meta.ref || '',
          theme: self.theme,
          callback: ''
        });
      } catch (e) {
        fail(e);
      }
    }).catch(function () {
      fail();
    });
  },

  /* Notification email à ADTL après succès (référence à vérifier dans le dashboard KkiaPay) */
  notifyAdmin: function (payload) {
    try {
      payload = payload || {};
      payload._subject = payload._subject || 'PAIEMENT EN LIGNE CONFIRME — ADTL';
      fetch('https://formsubmit.co/ajax/adtranslogistics@hotmail.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(function () {});
    } catch (e) {}
  }
};

/* Clé demandée dès l'ouverture de la page, pour que le clic « Acheter » soit immédiat. */
window.ADTL_PAY._configure().catch(function () {});
