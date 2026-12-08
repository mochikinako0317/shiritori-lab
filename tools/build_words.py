"""JMdict_e.gz -> data/words.json : common nouns with kana reading, frequency score.
Run with: python3 -I tools/build_words.py data/raw/JMdict_e.gz data/words.json"""
import gzip, json, sys, re
import xml.etree.ElementTree as ET

src, dst = sys.argv[1], sys.argv[2]
KANA = re.compile(r'^[ぁ-ゖァ-ヺー]+$')
def to_hira(s):
    return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)

def score(pris):
    nf = [int(p[2:]) for p in pris if p.startswith('nf')]
    if nf: return min(nf)
    if any(p in ('news1', 'ichi1') for p in pris): return 49
    if any(p in ('spec1', 'gai1', 'news2', 'ichi2', 'spec2', 'gai2') for p in pris): return 55
    return None

out = {}
with gzip.open(src) as f:
    for ev, el in ET.iterparse(f, events=('end',)):
        if el.tag != 'entry': continue
        senses = el.findall('sense')
        pos = [p.text for p in senses[0].findall('pos')] if senses else []
        if any(p.startswith('noun (common)') for p in pos):
            kebs = [k.findtext('keb') for k in el.findall('k_ele')]
            kpri = [p.text for k in el.findall('k_ele')[:1] for p in k.findall('ke_pri')]
            r = el.find('r_ele')
            reb = r.findtext('reb')
            pris = [p.text for p in r.findall('re_pri')] + kpri
            sc = score(pris)
            gloss = senses[0].findtext('gloss') or ''
            if sc is not None and KANA.match(reb):
                h = to_hira(reb)
                uk = any('usually written using kana' in (m.text or '') for m in senses[0].findall('misc'))
                surface = kebs[0] if kebs and not uk else reb
                if h not in out or out[h]['s'] > sc:
                    out[h] = {'r': h, 'w': surface, 's': sc, 'g': gloss}
        el.clear()
words = sorted(out.values(), key=lambda x: (x['s'], x['r']))
json.dump(words, open(dst, 'w'), ensure_ascii=False, indent=0)
print(len(words), 'common nouns')
