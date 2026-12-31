#!/usr/bin/env python3
"""
Real places of a town, from the research to the app.

    python3 tools/lokale.py <folder with skoczow.json, krakow.json … and the photographs beside them> [town …]

Writes src/view/assets/lokale/: `<town>.json` (what we know of every place, the same text the panel can import), one `<town>.ts` with
its photographs, the photographs themselves and `spis.ts`, the list of towns the demo reads. Run it again when the research changes.
With names of towns (`skoczow`) only those are made again.

One photograph of a place travels inside the app (`inside`), `LOOK` says which and what stands in front of it. Every picture, that one and
the logo too, also lies in assets/foto/<town>/ and has its address there as `ref` (src/view/config/foto.ts): the gallery and the dishes take
theirs from it, and so does a place that the panel puts into the real database from this very file. A dish says `"photo": "<file without its ending>"`: one of the
`photos` of the place, or of its `dishPhotos`, which are not in the gallery on their own.
"""
import io
import hashlib
import json
import re
import shutil
import sys
from calendar import monthrange
from datetime import date, timedelta
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src/view/assets/lokale'
FOTO = ROOT / 'assets/foto'
FIRST_KB, CUT_KB = 14, 13
# A photograph of the place itself has more in it than a plate.
PLACE_KB = 22
# From the net: the shorter side in pixels and the most kilobytes.
GALLERY, DISH = (820, 78), (560, 40)

NAMES = {'pl-skoczow': 'Skoczów', 'pl-krakow': 'Kraków', 'pl-cieszyn': 'Cieszyn', 'pl-pszczyna': 'Pszczyna', 'it-santa-teresa-gallura': 'Santa Teresa Gallura'}
MOOD = {'pl': 'zdjęcie poglądowe', 'en': 'illustrative photo', 'it': 'foto indicativa'}

# `first`: which photograph stands on the card. `cut`: what stands in front of it: another file („own”), a thing of the samples,
# or „-cut”, a thing cut out of this very photograph (`<photo>-cut.png` beside it).
PIZZA = {'pin': [0.6, 0.76, 0.98], 'full': [0.56, 0.66, 1.0]}
THING = {'pin': [0.7, 0.8, 0.72], 'full': [0.66, 0.68, 0.8]}
LOOK = {
    'zamkowa': {'first': 2, 'cut': 'zamkowa-1', 'pose': PIZZA, 'grounds': {1: '#ffc93d', 4: '#ff8a66', 7: '#7fd0ff'}},
    'english-pub': {'first': 1, 'cut': '-cut'},
    'muzeum-morcinka': {'first': 1, 'cut': 'muzeum-morcinka-2-cut', 'pose': {'pin': [0.7, 0.84, 0.5], 'full': [0.76, 0.8, 0.46]}},
    'hamsa': {'first': 2},
    'terrazza-di-dante': {'first': 2, 'cut': '-cut'},
    'kawiarnia-2-pietro': {'first': 2, 'cut': 'sample/rzecz-kawa', 'pose': THING},
    'cukiernia-bajka': {'first': 2, 'cut': 'sample/rzecz-tort', 'pose': THING},
    'truckbar': {'first': 2},
    'lokator': {'first': 1, 'cut': 'sample/rzecz-ksiazki', 'pose': {'pin': [0.78, 0.72, 0.42], 'full': [0.74, 0.6, 0.5]}},
    'harris-piano-jazz-bar': {'first': 2, 'cut': 'sample/wycinek-trabka', 'pose': {'pin': [0.56, 0.78, 1.1], 'full': [0.52, 0.66, 1.0]}},
    'alchemia': {'first': 1, 'cut': 'sample/rzecz-latarnia', 'pose': {'pin': [0.76, 0.72, 0.4], 'full': [0.72, 0.6, 0.46]}},
    'petite-patisserie': {'first': 1, 'cut': 'sample/wycinek-croissanty', 'pose': {'pin': [0.5, 0.8, 1.05], 'full': [0.5, 0.68, 1.0]}},
    'pod-merkurym': {'first': 1, 'cut': 'pod-merkurym-4-cut', 'pose': {'pin': [0.66, 0.8, 0.8], 'full': [0.6, 0.7, 0.92]}},
    'kornel-i-przyjaciele': {'first': 2, 'cut': 'kornel-i-przyjaciele-1-cut', 'pose': {'pin': [0.62, 0.82, 0.86], 'full': [0.58, 0.72, 0.96]}},
    'cukiernia-bajka-cieszyn': {'first': 1, 'cut': '-cut'},
    'herbaciarnia-laja': {'first': 1},
    'wieza-piastowska': {'first': 3, 'cut': '-cut'},
    'brovar-16': {'first': 2, 'cut': 'brovar-16-3-cut', 'pose': PIZZA},
    'wodna-wieza': {'first': 1, 'cut': '-cut'},
    'u-brzeczka-piekarska': {'first': 1, 'cut': 'u-brzeczka-piekarska-2-cut', 'pose': {'pin': [0.7, 0.72, 0.56], 'full': [0.68, 0.62, 0.66]}},
    'zamek-pszczyna': {'first': 1, 'cut': '-cut'},
    'delikatesy-ksiazece': {'first': 2},
    'skansen-pszczyna': {'first': 1, 'cut': 'skansen-pszczyna-4-cut', 'pose': {'pin': [0.6, 0.82, 0.96], 'full': [0.54, 0.74, 1.04]}},
}
# Alcohol may stand in a menu, but we praise nobody with it (PRODUKT.md): neither in the big words nor in the picture.
WORDS = {
    'il-baretto': {
        'kindName': {'pl': 'Bar i śniadania', 'en': 'Bar and breakfast', 'it': 'Bar e colazioni'},
        'tagline': {'pl': 'Od ósmej rano do drugiej w nocy', 'en': 'From eight in the morning until two at night', 'it': 'Dalle otto del mattino alle due di notte'},
        'about': {
            'pl': 'Bar na głównym placu. Zaczyna się od rogalików i cappuccino, a cała strona karty to napoje bez alkoholu. Pies dostanie miskę wody.',
            'en': 'A bar on the main square. It starts with croissants and cappuccino, and a full page of the menu is alcohol-free. Your dog gets a bowl of water.',
            'it': 'Un bar sulla piazza principale. Si comincia con cornetti e cappuccino, e una pagina intera del menù è senza alcol. Per il cane c’è una ciotola d’acqua.',
        },
    },
    'il-girasole': {'about': {
        'pl': 'Taras stoi przy samym placu, w środku miasteczka. W karcie głównie morze: ostrygi, mule, ośmiornica z ziemniakami. Bar otwiera się o 10:00, kuchnia w południe.',
        'en': 'The terrace is right on the square, in the middle of town. The menu is mostly the sea: oysters, mussels, octopus with potatoes. The bar opens at 10:00, the kitchen at noon.',
        'it': 'La terrazza è proprio sulla piazza, in centro. In carta soprattutto mare: ostriche, cozze, polpo con patate. Il bar apre alle 10:00, la cucina a mezzogiorno.',
    }},
    # The page of the museum and three others give two numbers: both are shown.
    'muzeum-morcinka': {'phone2': '+48 33 853 29 13'},
    # Which months have which hours is told by `seasons`: the card shows the week that is on. The panel takes a note of at most 200 letters.
    'wieza-piastowska': {'hoursNote': {
        'pl': 'Codziennie. Zimą do 16:00, latem do 19:00, wiosną i jesienią pomiędzy. Ostatnie wejście 15 minut wcześniej. W święta najpierw zadzwoń.',
        'en': 'Every day. Until 16:00 in winter, 19:00 in summer, in between in spring and autumn. Last entry 15 minutes earlier. On public holidays call first.',
        'it': 'Tutti i giorni. D’inverno fino alle 16:00, d’estate fino alle 19:00, in primavera e autunno una via di mezzo. Ultimo ingresso 15 minuti prima. Nei festivi chiama prima.',
    }},
    'wodna-wieza': {'hoursNote': {
        'pl': 'To godziny bistra Tickets na dole. Steampunk na górze: wtorek do soboty 13:00–22:00, niedziela 13:00–21:00, w poniedziałek nieczynny. W tygodniu może otwierać dopiero o 14:00, więc zadzwoń.',
        'en': 'These are the hours of the Tickets bistro downstairs. Steampunk upstairs: Tuesday to Saturday 13:00–22:00, Sunday 13:00–21:00, closed on Monday. On weekdays it may open only at 14:00, so call.',
        'it': 'Orari del bistrot Tickets al piano terra. Steampunk, di sopra: da martedì a sabato 13:00–22:00, domenica 13:00–21:00, lunedì chiuso. Nei feriali può aprire solo alle 14:00: chiama.',
    }},
    # The break is told by the season and by `DAYS`.
    'zamek-pszczyna': {'hoursNote': {
        'pl': 'Ostatnie wejście godzinę przed zamknięciem. Źródła podają różne godziny, a jesiennych nie mamy pewnych, więc przed wizytą zadzwoń. We wtorki wstęp bezpłatny, liczba biletów jest ograniczona.',
        'en': 'Last entry an hour before closing. Sources give different hours, and we are not sure of the autumn ones, so call before you go. Free entry on Tuesdays, with a limited number of tickets.',
        'it': 'Ultimo ingresso un’ora prima della chiusura. Le fonti danno orari diversi e quelli autunnali non sono certi: chiama prima di andare. Il martedì ingresso gratuito, biglietti limitati.',
    }},
    'skansen-pszczyna': {'hoursNote': {
        'pl': 'Zimą do 16:00, od kwietnia do sierpnia do 19:00, w pozostałych miesiącach do 17:00 albo 18:00. Nieczynne 1 stycznia, w Wielkanoc, 1 listopada i 25 grudnia.',
        'en': 'Until 16:00 in winter, until 19:00 from April to August, until 17:00 or 18:00 in the other months. Closed on 1 January, Easter Sunday, 1 November and 25 December.',
        'it': 'D’inverno fino alle 16:00, da aprile ad agosto fino alle 19:00, negli altri mesi fino alle 17:00 o 18:00. Chiuso il 1° gennaio, a Pasqua, il 1° novembre e il 25 dicembre.',
    }},
    'torre-longonsardo': {'hoursNote': {
        'pl': 'Lipiec i sierpień: codziennie 10:00–13:00 i 17:30–20:30. Od kwietnia do czerwca, we wrześniu i w październiku zadzwoń.',
        'en': 'July and August: daily 10:00–13:00 and 17:30–20:30. From April to June, in September and in October, call.',
        'it': 'Luglio e agosto: tutti i giorni 10:00–13:00 e 17:30–20:30. Da aprile a giugno, a settembre e a ottobre chiama.',
    }},
}
# The name of a part of a menu has at most 40 letters, here and in the panel.
SECTIONS = {'Menu z „Kuchennych rewolucji”': {'pl': 'Menu z „Kuchennych rewolucji”', 'en': 'Menu from the “Kuchenne rewolucje” show', 'it': 'Menù del programma “Kuchenne rewolucje”'}}
PICTURES = {
    'il-baretto-1': {'pl': 'Napój z miętą i limonką w słoiku', 'en': 'A jar with mint and lime', 'it': 'Una bevanda con menta e lime in un barattolo'},
    'il-baretto-2': {'pl': 'Szklanka z miętą, lodem i limonką', 'en': 'A glass with mint, ice and lime', 'it': 'Un bicchiere con menta, ghiaccio e lime'},
}
DRINKS = ('Mojito w słoiku', 'Wina')
# Days the place itself says are different. From, to, hours (none = closed), why.
DAYS = {
    'czeska-po-mojemu': [('2026-12-31', '2026-12-31', [['12:00', '17:00']], None), ('2027-01-01', '2027-01-01', [], None)],
    'zamek-pszczyna': [('2026-12-31', '2027-01-18', [], {'pl': 'przerwa konserwatorska', 'en': 'closed for conservation', 'it': 'chiuso per restauri'})],
    'skansen-pszczyna': [('2026-12-31', '2026-12-31', [['09:00', '13:00']], None)] + [(day, day, [], None) for day in ('2027-01-01', '2027-03-28', '2027-11-01', '2027-12-25')],
}


def days(key):
    """Every day on its own, as the hours of a venue keep them."""
    found = []
    for first, last, hours, note in DAYS.get(key, []):
        day = date.fromisoformat(first)
        while day <= date.fromisoformat(last):
            found.append({'date': day.isoformat(), 'hours': hours, 'note': note})
            day += timedelta(1)
    return found


# Parts of the year with other hours, where the research says it in words or not as sharply as here. „from” after „to” goes over New
# Year, `week: None` = nobody has told us (the app says „zapytaj w lokalu”), a day that is None = the same for one day, a day left out = shut.
SEASONS = {
    # Tuesday in the summer and the whole autumn are not told, or told in two ways; the break of December has a date only for this winter.
    'zamek-pszczyna': [
        {'from': '07-01', 'to': '08-31', 'week': {'2': None, **{day: [['09:00', '17:00']] for day in '345'}, **{day: [['10:00', '18:00']] for day in '67'}}},
        {'from': '09-01', 'to': '12-31', 'week': None},
    ],
}


def seasons(key, season):
    """What the research calls `ranges`, and the months in which a place that names its months is shut."""
    if key in SEASONS:
        return SEASONS[key]
    if not season:
        return []
    found = [{'from': one['from'], 'to': one['to'], 'week': one['hours']} for one in season.get('ranges') or []]
    shut = [month for month in range(1, 13) if season.get('months') and month not in season['months']]
    for first in shut:
        if (first - 2) % 12 + 1 in shut:
            continue
        last = first
        while last % 12 + 1 in shut:
            last = last % 12 + 1
        found.append({'from': f'{first:02}-01', 'to': f'{last:02}-{monthrange(2028, last)[1]}', 'week': {}})
    return found


# What everybody calls it. The whole name stands in the card.
SHORT = {'zamkowa': 'Zamkowa', 'english-pub': 'English Pub', 'kapka-wina-skoczow': 'Kapka Wina', 'terrazza-di-dante': 'Terrazza di Dante'}


def careful(place):
    short = SHORT.get(place['key'])
    if short and place['name'] != short:
        place['name'], place['fullName'] = short, place['fullName'] or place['name']
    place.update(WORDS.get(place['key'], {}))
    # The app opens https only. A button that does nothing is worse than no button; the address stays among the sources.
    if (place['website'] or '').startswith('http:'):
        place['website'] = None
    for photo in place['photos']:
        photo['about'] = PICTURES.get(photo['id'], photo['about'])
    for section in place['menu']:
        section['section'] = SECTIONS.get(section['section']['pl'], section['section'])
        for item in section['items']:
            if item['name']['pl'] in DRINKS:
                item['alcohol'] = True
    return place


THINGS = {'rzecz-kawa': (420, 299), 'rzecz-tort': (440, 299), 'rzecz-ksiazki': (248, 520), 'wycinek-trabka': (720, 448), 'rzecz-latarnia': (219, 480), 'wycinek-croissanty': (700, 497)}


def small(image, short, most_kb):
    """The picture of at most so many kilobytes: first lower quality, then fewer pixels. AVIF, half the size of WebP: every phone Expo Go runs on reads it."""
    while True:
        scale = min(1, short / min(image.size))
        size = (round(image.width * scale), round(image.height * scale))
        done = image.resize(size, Image.LANCZOS) if scale < 1 else image
        for quality in (54, 44, 36):
            out = io.BytesIO()
            done.save(out, 'avif', quality=quality, speed=7)
            if out.tell() <= most_kb * 1024:
                return out.getvalue(), size
        short = round(short * 0.85)


def opened(path, ground=None):
    """Without a background it lies on `ground`."""
    picture = Image.open(path)
    if ground:
        on = Image.new('RGBA', picture.size, ground)
        on.alpha_composite(picture.convert('RGBA'))
        picture = on
    return picture.convert('RGB')


def bare(thing):
    """A cut-out thing without the shadow it had where it stood: cut off at the edge of the picture it would show that edge."""
    thing.putalpha(thing.getchannel('A').point(lambda a: 255 if a > 245 else 0))
    return thing


def mean(picture):
    return hexed(picture.resize((1, 1), Image.BOX).getpixel((0, 0)))


def hexed(rgb):
    return '#%02x%02x%02x' % tuple(rgb[:3])


def host(url):
    return re.sub(r'^www\.', '', url.split('/')[2])


def town(folder, path):
    places = json.loads(path.read_text())
    slug, town_id = path.stem, places[0]['townId']
    into = OUT / slug
    shutil.rmtree(into, ignore_errors=True)
    into.mkdir(parents=True)
    foto = FOTO / slug
    shutil.rmtree(foto, ignore_errors=True)
    foto.mkdir(parents=True)
    files = []

    def keep(name, data):
        (into / f'{name}.avif').write_bytes(data)
        files.append(name)

    def send(name, data):
        """Its name carries what is in it, so a phone that kept the old picture asks for the new one."""
        file = f"{name}-{hashlib.sha1(data).hexdigest()[:6]}.avif"
        (foto / file).write_bytes(data)
        return f'foto/{slug}/{file}'

    def told(p, picture, ground, size):
        # Of the venue itself: with a label it is a visualisation, without one a photograph it gave us.
        kind = p['kind'] if p['kind'] != 'own' else 'render' if p.get('label') else 'place'
        if p['kind'] == 'place' and not (p.get('license') and p['author'] and p['source']):
            raise SystemExit(f"{p['file']}: a photograph of the place needs its author, licence and page")
        return {
            'id': Path(p['file']).stem, 'w': size[0], 'h': size[1], 'color': ground or p.get('color') or mean(picture), 'focal': p.get('focal') or {'x': 0.5, 'y': 0.5}, 'kind': kind,
            'label': p['what'] if kind == 'place' else p.get('label') or MOOD, 'about': p['what'], 'author': None if kind == 'render' else p['author'],
            **({'license': p['license']} if kind != 'render' and str(p.get('license')).startswith('CC') else {}), 'url': None if kind == 'render' else p['source'],
        }

    def far(p, ground, room):
        picture = opened(folder / p['file'], ground)
        data, size = small(picture, *room)
        return {**told(p, picture, ground, size), 'ref': send(Path(p['file']).stem, data)}

    made = []
    for place in places:
        key, look = place['id'], LOOK.get(place['id'], {})
        first = look.get('first', 1) - 1
        # The main one, then what is really there, then the pictures of the mood.
        order = [first, *sorted((n for n in range(len(place['photos'])) if n != first), key=lambda n: place['photos'][n]['kind'] != 'place')]
        photos = []
        for n in order:
            p = place['photos'][n]
            name = Path(p['file']).stem
            ground = look.get('grounds', {}).get(n + 1) or p.get('ground')
            if n != first:
                photos.append(far(p, ground, GALLERY))
                continue
            picture = opened(folder / p['file'], ground)
            data, size = small(picture, 760, PLACE_KB if p['kind'] == 'place' else FIRST_KB)
            keep(name, data)
            photo = {**told(p, picture, ground, size), 'ref': send(name, data), 'inside': True}
            cut = look.get('cut') if n == first else None
            if cut == '-cut':
                whole = Image.open(folder / p['file'].replace('.webp', '-cut.png'))
                box = whole.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
                data, (cw, ch) = small(whole.crop(box), 620, CUT_KB)
                keep(f'{name}-cut', data)
                photo['cut'] = {'ref': f'{name}-cut', 'w': cw, 'h': ch, 'at': {
                    'x': round(box[0] / whole.width, 4), 'y': round(box[1] / whole.height, 4), 'w': round((box[2] - box[0]) / whole.width, 4)}}
            elif cut and cut.startswith('sample/'):
                w, h = THINGS[cut.removeprefix('sample/')]
                photo['cut'] = {'ref': cut, 'w': w, 'h': h, 'pose': look['pose']}
            elif cut:
                whole = bare(Image.open(next((folder / slug).glob(f'{cut}.*'))).convert('RGBA'))
                box = whole.getchannel('A').getbbox()
                data, (cw, ch) = small(whole.crop(box), 620, CUT_KB)
                keep(f'{cut.removesuffix("-cut")}-cut', data)
                photo['cut'] = {'ref': f'{cut.removesuffix("-cut")}-cut', 'w': cw, 'h': ch, 'pose': look['pose']}
            photos.append(photo)
        dishes = [far(p, p.get('ground'), DISH) for p in place.get('dishPhotos', [])]
        shown = {photo['id'] for photo in [*photos, *dishes]}
        for section in place['menu']:
            for item in section['items']:
                if item.get('photo') and item['photo'] not in shown:
                    raise SystemExit(f"{key}: {item['name']['pl']} asks for a photograph {item['photo']} that nobody described")
        logo = None
        if place.get('logo'):
            square = Image.open(folder / place['logo']['file'].replace('.svg', '-kwadrat.png')).convert('RGB')
            data, (w, h) = small(square, 320, 10)
            keep(f'{key}-logo', data)
            logo = {'id': f'{key}-logo', 'ref': send(f'{key}-logo', data), 'inside': True, 'w': w, 'h': h, 'color': hexed(square.getpixel((2, 2)))}
        sources = {}
        for one in place['sources']:
            sources.setdefault(host(one['url']), one['url'])
        season = place.get('season')
        made.append(careful({
            'key': key, 'name': place['shortName'] or place['name'], 'fullName': place['name'] if place['shortName'] else None,
            'kind': place['kind'], 'kindName': place['kindLabel'], 'address': place['address'], 'district': place['district'],
            'lat': place['lat'], 'lng': place['lng'], 'town': town_id, 'approx': place['approx'], 'phone': place['phone'], 'phone2': place['phone2'],
            'website': place['web'], 'instagram': place['instagram'], 'facebook': place['facebook'],
            'week': place['hours'], **({'days': days(key)} if key in DAYS else {}), 'hoursNote': place['hoursNote'], 'season': season['note'] if season else None, 'months': season['months'] if season else None,
            **({'seasons': seasons(key, season)} if seasons(key, season) else {}),
            'menu': place['menu'], 'menuNote': place['menuNote'], **({'menuWhole': True} if place.get('menuWhole') else {}), 'traits': place['traits'],
            'booking': place['booking'] and {'url': place['booking']['url'], 'note': place['booking']['note']},
            'tagline': place['line'], 'about': place['about'], 'hue': place['hue'], 'alcohol': place['alcoholShop'],
            'checkedOn': max(one['date'] for one in place['sources']), 'sources': [{'name': name, 'url': url} for name, url in sources.items()],
            'photos': photos, 'dishPhotos': dishes, 'logo': logo,
        }))
    (OUT / f'{slug}.json').write_text(json.dumps(made, ensure_ascii=False, separators=(',', ':')) + '\n')
    names = [(f'p{n}', name) for n, name in enumerate(files)]
    lines = ['/** Made by tools/lokale.py. Never edited by hand. */', "import places from './%s.json';" % slug]
    lines += [f"import {short} from './{slug}/{name}.avif';" for short, name in names]
    lines += ["import type { ListedPlace } from '../../api/demo/seed/listed';", '', 'export default {',
              '  // JSON knows no closed lists.', '  places: places as unknown as ListedPlace[],', '  files: {',
              *(f"    '{name}': {short}," for short, name in names), '  },', '};', '']
    (OUT / f'{slug}.ts').write_text('\n'.join(lines))
    weight, net = (sum(f.stat().st_size for f in where.iterdir()) // 1024 for where in (into, foto))
    print(f'{town_id:28} {len(made):2} places, {len(files):2} pictures, {weight} kB, from the net {len(list(foto.iterdir()))}, {net} kB')


def main():
    folder = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[2:])
    for path in sorted(folder.glob('*.json')):
        if path.stem != 'package' and (not only or path.stem in only):
            town(folder, path)
    # The list speaks of every town that is in the app, also of those nobody touched now.
    towns = []
    for path in sorted(OUT.glob('*.json')):
        places = json.loads(path.read_text())
        towns.append((places[0]['town'], path.stem, NAMES[places[0]['town']], [place['key'] for place in places]))
    lines = ['/** Made by tools/lokale.py. Never edited by hand. Real places of these towns: `demo/seed/packs.ts` reads them when somebody looks there. */',
             "import type { ListedPlace } from '../../api/demo/seed/listed';", '',
             'export interface ListedTown {', '  name: string;', '  /** Slugs of its places, for links. */', '  slugs: string;',
             '  read(): Promise<{ default: { places: ListedPlace[]; files: Record<string, unknown> } }>;', '}', '', 'export const LISTED = {']
    for town_id, slug, name, keys in towns:
        lines += [f"  '{town_id}': {{", f"    name: '{name}',", f"    slugs: '{' '.join(keys)}',", f"    read: () => import('./{slug}'),", '  },']
    lines += ['} satisfies Record<string, ListedTown>;', '']
    (OUT / 'spis.ts').write_text('\n'.join(lines))


if __name__ == '__main__':
    main()
