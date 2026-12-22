#!/usr/bin/env python3
"""Dépotage : le tarif n'est plus affiché, il est établi sur demande (consigne d'Anthony du 07/12/2026).

La page /simulateur-depotage garde son adresse et son formulaire, mais ne calcule plus aucun montant :
elle prépare la demande de devis. Les cartes et libellés qui promettaient un prix immédiat sont corrigés,
ainsi que le générateur (tools/build_simulators.py) et la passe SEO, pour qu'ils ne remettent pas les prix.
Rejouable : une seconde exécution ne modifie rien.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TITLE = 'Dépotage de conteneur à Cotonou : devis sur demande'
DESC = ('Dépotage de conteneur au port de Cotonou : tarif sur demande. Décrivez votre conteneur et recevez '
        'un devis détaillé poste par poste sous 24 h ouvrées.')
CARD_TITLE = 'Devis de dépotage de conteneur'
CARD_TEXT = 'Tarif sur demande : décrivez votre conteneur et recevez un devis sous 24 h ouvrées.'

NEW_JS = r'''
<script>
(function(){
  // Tarif sur demande : la page ne calcule aucun montant, elle prépare la demande de devis.
  const el = id => document.getElementById(id);
  function calc(){
    const n = Math.max(0, Math.min(60, parseInt(el('d-vehicules').value||'0',10)));
    const cont = parseInt(el('d-conteneurs').value||'1',10) || 1;
    const type = el('d-type').value;
    const lines = [
      'Dépotage du conteneur',
      'Transport + scanner du conteneur',
      'Déclaration + transmission (par dossier)',
      'Positionnement',
    ];
    if (n>0) lines.push('Déclarations IM8 (' + n + ' véhicule' + (n>1?'s':'') + ')');
    el('d-lines').innerHTML = lines.map(l=>'<li><span>'+l+'</span><span>sur devis</span></li>').join('');
    el('d-sub').textContent = cont + ' conteneur' + (cont>1?'s':'') + ' ' + type + (n ? ' · ' + n + ' véhicule' + (n>1?'s':'') : ' · marchandises');
    const msg = 'Bonjour AD TRANS LOGISTICS, je souhaite un devis de dépotage : ' + cont + ' conteneur(s) ' + type + (n ? ', ' + n + ' véhicule(s)' : ', marchandises') + '.';
    el('d-wa').href = 'https://wa.me/2290197500555?text=' + encodeURIComponent(msg);
  }
  ['d-vehicules','d-conteneurs','d-type'].forEach(id => el(id).addEventListener('input', calc));
  calc();
})();
</script>'''
OLD_JS = re.compile(r"\n<script>\n\(function\(\)\{\n  // Grille ADTL \(août 2026\).*?\n\}\)\(\);\n</script>", re.S)

# Remplacements communs à la page et à son générateur.
PAGE = [
    ('Simulateur · Dépotage de conteneur à Cotonou', 'Devis sur demande · Dépotage de conteneur à Cotonou'),
    ('Combien coûte le dépotage<br/><span class="text-g400 font-medium italic">de votre conteneur ?</span>',
     'Dépotage de votre conteneur<br/><span class="text-g400 font-medium italic">devis sur demande</span>'),
    ('Estimation immédiate de la prestation AD TRANS LOGISTICS au port de Cotonou, poste par poste. Les droits et taxes de douane des véhicules se simulent séparément.',
     'Le tarif de la prestation AD TRANS LOGISTICS au port de Cotonou est établi sur demande, selon votre dossier. Décrivez votre conteneur : vous recevez un devis détaillé poste par poste. Les droits et taxes de douane des véhicules se simulent séparément.'),
    ('Devis confirmé sous 24 h ouvrées sur WhatsApp', 'Devis envoyé sous 24 h ouvrées sur WhatsApp'),
    ('<span class="sm-badge sm-badge-est">Estimation indicative</span>\n<h2 style="margin-top:12px">Prestation dépotage ADTL</h2>',
     '<span class="sm-badge sm-badge-devis">Tarif sur demande</span>\n<h2 style="margin-top:12px">Prestation dépotage ADTL</h2>'),
    ('<div class="sm-total" id="d-total">—<small id="d-sub"></small></div>', '<div class="sm-total" id="d-total">Sur devis<small id="d-sub"></small></div>'),
    ('Montants hors droits et taxes de douane, hors frais de la compagnie maritime (échange documentaire, BAD) et hors frais portuaires et de terminal (THC, magasinage, surestaries), qui sont refacturés sur justificatifs. Grille tarifaire ADTL en vigueur — confirmation écrite sur devis.',
     'Le tarif est établi sur demande, selon le dossier, et détaillé poste par poste dans le devis. Il ne comprend ni les droits et taxes de douane, ni les frais de la compagnie maritime (échange documentaire, BAD), ni les frais portuaires et de terminal (THC, magasinage, surestaries), refacturés sur justificatifs.'),
    ('Confirmer ce devis sur WhatsApp', 'Demander mon devis sur WhatsApp'),
]
HUB_LEAD_OLD = 'Droits de douane, dépotage, transit, transport : chaque simulateur vous donne un ordre de grandeur immédiat, et notre équipe confirme le montant exact sous 24 h sur WhatsApp.'
HUB_LEAD_NEW = 'Droits de douane : un ordre de grandeur immédiat, confirmé par notre équipe sous 24 h sur WhatsApp. Dépotage, transit et transport : tarif sur demande, devis sous 24 h.'
HUB_OLD = '<a href="/simulateur-depotage"><span class="sm-badge sm-badge-est">Estimation immédiate</span><h3>Dépotage de conteneur</h3><p>Prestation complète au port de Cotonou : dépotage, transport et scanner, déclaration, positionnement, IM8 par véhicule.</p><span class="go">Estimer →</span></a>'
HUB_NEW = '<a href="/simulateur-depotage"><span class="sm-badge sm-badge-devis">Sur demande</span><h3>Dépotage de conteneur</h3><p>Prestation complète au port de Cotonou : dépotage, transport et scanner, déclaration, positionnement, IM8 par véhicule. Devis sous 24 h.</p><span class="go">Demander un devis →</span></a>'
SERVICE_LD = '{"@context": "https://schema.org", "@type": "Service", "name": "Dépotage de conteneur au port de Cotonou", "serviceType": "Dépotage de conteneur", "url": "https://www.adtranslogistics.com/simulateur-depotage", "areaServed": "Cotonou, Bénin", "provider": {"@type": "Organization", "name": "AD TRANS LOGISTICS"}}'
APP_LD = re.compile(r'\{"@context": "https://schema\.org", "@type": "WebApplication", "name": "Simulateur de dépotage de conteneur à Cotonou".*?"provider": \{"@type": "Organization", "name": "AD TRANS LOGISTICS"\}\}')


def edit(rel, fn):
    path = ROOT / rel
    with open(path, encoding='utf-8', newline='') as f:
        before = f.read()
    after = fn(before)
    if after != before:
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.write(after)
    return after != before


def swap(s, pairs):
    for a, b in pairs:
        s = s.replace(a, b)
    return s


def page(s):
    s = swap(s, PAGE)
    s = s.replace('Simulateur de dépotage de conteneur à Cotonou : prix immédiat', TITLE)
    s = s.replace('Estimez en 30 secondes le coût du dépotage de votre conteneur au port de Cotonou : dépotage, transport, scanner, déclaration. Devis confirmé sous 24 h.', DESC)
    s = s.replace('Simulateur dépotage', 'Devis dépotage')
    s = APP_LD.sub(lambda _m: SERVICE_LD, s)
    return OLD_JS.sub(lambda _m: NEW_JS, s)


def cards(s):
    return s.replace('>Simulateur de dépotage de conteneur</span>', '>' + CARD_TITLE + '</span>').replace(
        'Estimez le coût du dépotage de votre conteneur au port de Cotonou.', CARD_TEXT)


def generator(s):
    s = swap(s, PAGE).replace(HUB_OLD, HUB_NEW).replace(HUB_LEAD_OLD, HUB_LEAD_NEW)
    s = OLD_JS.sub(lambda _m: NEW_JS, s)
    s = APP_LD.sub(lambda _m: SERVICE_LD, s)
    s = s.replace("'Simulateur de dépotage de conteneur à Cotonou — prix immédiat | AD TRANS LOGISTICS'", "'" + TITLE + " | AD TRANS LOGISTICS'")
    s = s.replace("'Estimez en 30 secondes le coût du dépotage de votre conteneur au port de Cotonou : dépotage, transport et scanner, déclaration, positionnement, IM8 par véhicule. Devis confirmé sous 24 h.'", "'" + DESC + "'")
    return s.replace("None, DEP_CONTENT, 'Simulateur dépotage', ld_dep)", "None, DEP_CONTENT, 'Devis dépotage', ld_dep)")


def seo(s):
    s = s.replace("'Simulateur de dépotage de conteneur à Cotonou : prix immédiat'", "'" + TITLE + "'")
    s = s.replace("'Estimez en 30 secondes le coût du dépotage de votre conteneur au port de Cotonou : dépotage, transport, scanner, déclaration. Devis confirmé sous 24 h.'", "'" + DESC + "'")
    return s.replace("'Simulateur de dépotage de conteneur', 'Estimez le coût du dépotage de votre conteneur au port de Cotonou.'", "'" + CARD_TITLE + "', '" + CARD_TEXT + "'")


changed = []
for rel, fn in [('simulateur-depotage.html', page), ('simulateurs.html', lambda s: s.replace(HUB_OLD, HUB_NEW).replace(HUB_LEAD_OLD, HUB_LEAD_NEW)),
                ('depotage-conteneur-cotonou.html', cards), ('guides/delais-port-cotonou.html', cards), ('suivi.html', cards),
                ('tools/build_simulators.py', generator), ('tools/seo_pass_2026_11.py', seo)]:
    if edit(rel, fn):
        changed.append(rel)
print(len(changed), 'fichier(s) modifié(s) :', ', '.join(changed) or 'aucun')
