#!/usr/bin/env python3
"""Passe performance et accessibilité de décembre 2026. Idempotente : relancer ne change rien.

1. Polices : Instrument Sans et Space Grotesk servies depuis /assets/fonts (plus de requête
   bloquante vers fonts.googleapis.com ni de connexion à fonts.gstatic.com) ; les deux fichiers
   utilisés au-dessus de la ligne de flottaison sont préchargés.
2. /cookie-consent.js chargé en différé (il n'injecte qu'un bandeau).
3. Version de /adtl-elegant.css relevée (correctifs de contraste).
4. Visuels de la boutique : références PNG remplacées par leur copie WebP quand elle existe.
5. /vehicules : noms accessibles des listes déroulantes et des liens-icônes.

Usage : python3 tools/perf_pass_2026_12.py   (depuis la racine du dépôt)
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ELEGANT_VERSION = '20261207'

FONT_FACE = (
    "@font-face{font-family:'Instrument Sans';font-style:italic;font-weight:400;font-display:swap;src:url(/assets/fonts/instrument-sans-italic-latin-ext.woff2) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}"
    "@font-face{font-family:'Instrument Sans';font-style:italic;font-weight:400;font-display:swap;src:url(/assets/fonts/instrument-sans-italic-latin.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}"
    "@font-face{font-family:'Instrument Sans';font-style:normal;font-weight:400 700;font-display:swap;src:url(/assets/fonts/instrument-sans-latin-ext.woff2) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}"
    "@font-face{font-family:'Instrument Sans';font-style:normal;font-weight:400 700;font-display:swap;src:url(/assets/fonts/instrument-sans-latin.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}"
    "@font-face{font-family:'Space Grotesk';font-style:normal;font-weight:300 700;font-display:swap;src:url(/assets/fonts/space-grotesk-latin-ext.woff2) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}"
    "@font-face{font-family:'Space Grotesk';font-style:normal;font-weight:300 700;font-display:swap;src:url(/assets/fonts/space-grotesk-latin.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}"
)
FONT_BLOCK = (
    '<link rel="preload" href="/assets/fonts/instrument-sans-latin.woff2" as="font" type="font/woff2" crossorigin/>\n'
    '<link rel="preload" href="/assets/fonts/space-grotesk-latin.woff2" as="font" type="font/woff2" crossorigin/>\n'
    '<style id="adtl-fonts">' + FONT_FACE + '</style>'
)
GOOGLE_TAG = re.compile(r'[ \t]*<link\b[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>[ \t]*\r?\n?', re.I)

# Visuels 600 x 450 de la boutique : la copie WebP est créée à côté du PNG (même nom).
WEBP_SWAPS = ['checklist-10-docs', 'en-checklist', 'en-duty-guide', 'en-playbook', 'en-reference',
              'memo-aib', 'memo-bareme', 'memo-dv', 'memo-eidi', 'memo-frais', 'memo-ordre', 'memo-reexport']

VEHICULES_LABELS = {
    'ordMarque': 'Marque du véhicule',
    'ordAnneeMin': 'Année minimale',
    'ordAnneeMax': 'Année maximale',
    'ordOrigine': 'Pays ou zone d’achat',
}
ICON_LINK_NAMES = [
    ('https://www.youtube.com/', 'Chaîne YouTube AD TRANS LOGISTICS'),
    ('https://wa.me/', 'WhatsApp AD TRANS LOGISTICS'),
    ('https://www.facebook.com/', 'Page Facebook AD TRANS LOGISTICS'),
    ('https://www.linkedin.com/', 'Page LinkedIn AD TRANS LOGISTICS'),
    ('https://www.tiktok.com/', 'Compte TikTok AD TRANS LOGISTICS'),
    ('https://www.instagram.com/', 'Compte Instagram AD TRANS LOGISTICS'),
]


def fonts(s):
    if 'id="adtl-fonts"' in s or not GOOGLE_TAG.search(s):
        return s
    first = GOOGLE_TAG.search(s)
    indent = re.match(r'[ \t]*', first.group(0)).group(0)
    nl = '\r\n' if first.group(0).endswith('\r\n') else '\n'
    block = nl.join(indent + line for line in FONT_BLOCK.split('\n')) + nl
    s = s[:first.start()] + '\0FONTS\0' + s[first.end():]
    s = GOOGLE_TAG.sub('', s)
    return s.replace('\0FONTS\0', block)


def cookie_defer(s):
    return re.sub(r'<script src="(/cookie-consent\.js\?v=[^"]+)"></script>', r'<script defer src="\1"></script>', s)


def elegant_version(s):
    return re.sub(r'(/adtl-elegant\.css\?v=)[0-9A-Za-z_-]+', r'\g<1>' + ELEGANT_VERSION, s)


def webp(s):
    for name in WEBP_SWAPS:
        if os.path.exists(os.path.join(ROOT, 'assets', 'shop', name + '.webp')):
            s = s.replace('/assets/shop/' + name + '.png', '/assets/shop/' + name + '.webp')
    return s


def vehicules(s):
    for ident, label in VEHICULES_LABELS.items():
        s = re.sub(r'(<select\b(?![^>]*aria-label)[^>]*\bid="' + ident + r'")', r'\1 aria-label="' + label + '"', s)

    def name_link(m):
        tag = m.group(0)
        if 'aria-label' in tag or not re.search(r'class="w-8 h-8 ', tag):
            return tag
        for prefix, label in ICON_LINK_NAMES:
            if 'href="' + prefix in tag:
                return tag[:-1] + ' aria-label="' + label + '">'
        return tag
    return re.sub(r'<a\b[^>]*>', name_link, s)


def main():
    pages = sorted(glob.glob(os.path.join(ROOT, '*.html')) + glob.glob(os.path.join(ROOT, 'en', '*.html')) + glob.glob(os.path.join(ROOT, 'guides', '*.html')))
    changed = 0
    for path in pages:
        with open(path, encoding='utf-8', newline='') as fh:
            before = fh.read()
        after = elegant_version(cookie_defer(fonts(before)))
        if os.path.basename(path) in ('produits-digitaux.html', 'en-products.html', 'index.html', 'boutique.html'):
            after = webp(after)
        if os.path.basename(path) == 'vehicules.html':
            after = vehicules(after)
        if after != before:
            with open(path, 'w', encoding='utf-8', newline='') as fh:
                fh.write(after)
            changed += 1
            print('modifié :', os.path.relpath(path, ROOT))
    left = [os.path.relpath(p, ROOT) for p in pages if 'fonts.googleapis.com' in open(p, encoding='utf-8').read()]
    print(changed, 'page(s) modifiée(s) sur', len(pages))
    if left:
        print('Polices Google encore référencées :', left)
        sys.exit(1)


if __name__ == '__main__':
    main()
