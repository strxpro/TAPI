/** What a dish is, read from its words in three languages, so that one without a photograph has a thing of its own. */
import type { L10n, MenuItem, VenueKind } from '../../api/contract';
import type { ThingName } from './menu-art';
import { hashOf, plain } from './menu-find';

type Rule = readonly [thing: ThingName, words: RegExp];
/** `thing: word word`: a word is the beginning of a word, with a dot it is the whole of it, `_` is a space. */
const rules = (written: string): Rule[] => written.trim().split('\n').map((line): Rule => {
  const [thing, words = ''] = line.split(':');
  return [thing!.trim() as ThingName, new RegExp(`\\b(?:${words.trim().replaceAll('.', '\\b').replaceAll(' ', '|').replaceAll('_', ' ')})`)];
});

/** Names of dishes: they say what comes on the plate, whatever is in it. */
const DISHES = rules(`
ticket: bilet ticket bigliett jam_session koncert concert seans screening proiezion przewodni guid audio senior student uczni zwiedzani
burger: burger hamburger cheeseburger cheesburger pulled_pork hot_dog hotdog
pizza: pizz margh[ae]r?it calzone capriccios quattro_ marinara focacci zapiekank pinsa
ramen: ramen shoyu tonkotsu tantan miso. udon pho. laksa noodle
pasta: spaghett lasagn tagliatel tagliol penne makaron(?!ik) pasta. paste. gnocch kopytk raviol carbonar bolognes fregul linguin fettuccin rigatoni malloreddus culurgion risott
dumplings: pierog pierozk uszka dumpling gyoza pyz knedl kluski dim_sum baoz
pancakes: nalesnik pancake crepe racu plack gofr waffle
soup: zup soup minestr rosol zurek barszcz borscht pomidorowa. gulaszow fla[kc] krupnik chlodnik krem_z_(dyni|pom|bro|war|bia|szp|por|mar|kal|grz|bur|cuk|gro) vellutata cream_of broth brodo bulion gazpacho kapusniak ogorkowa. grzybowa. kwasnic
salad: salatk salata_z salaty. salad insalat bowl poke. surowk caprese carpaccio_(di_|z_)?(cukini|burak|zucchin|barbab)
cake: baba. ciasto. ciasta. cake cheesecake tort[aey]?. torcik sernik szarlot jablecznik apple_pie pie. brownie makowiec piernik kremowk wuzetk bez[ay]. pavlov tart. tart[aey]. tarts tartalet crostat tiramisu(?![^|]*(dorsz|cod|baccal)) panna_cotta creme_brul krem_katal crema_catal deser dessert dolc[ei]. sacher pastier baklaw baklav malabi sead banana_bread bananow
ice: lod(y|ow|ami) gelat[oi] ice_cream sorbet galk scoop pallin affogato sundae smaki_ gusti. flavour
macaron: makaronik macaron ciastk cookie biscott pralin trufl[aei]. mignon slodyc sweets dolciumi
donut: donut doughnut pacz bombolon ciambell bajg bagel oponk
croissant: croissant cornett rogal drozdzowk brioch pain_au bulk buns? roll. girell cynamonk chleb loaf bread. pagnott pane. bagiet baguet sfogliat strudel
toast: tost toast bruschett kanap sandwich panin grzank tramezzin wrap tortill kebab piadin
egg: jajecznic jajk jaj[oa]. egg uov omlet omelet frittata szakszuk shakshuk sniadani breakfast colazion benedict
fries: frytk fries patatine chips ziemniaczk krazki onion_rings anelli_di talarki
dip: hummus humus falafel labneh dipy? pasta_z_ guacamol tzatzik baba_?ghanoush meze.
chicken: nugget skrzydelk wings alette udk tagine strips
meat: tagliata. stek steak bistecc kotlet schabow cutlet cotolett zeberk ribs golonk pieczen gulasz goulash kielbas sausage salsicc bigos golabk kaszank prosiacz porceddu maialetto
shrimp: krewet shrimp prawn gamber owoc\\w*_morza seafood frutti_di ostryg oyster ostric mule mussel cozz vongol clam osmiorn octopus polpo kalmar calamar freschezze homar lobster
fish: fish_and fritto_mi sushi maki sashimi
coffee: kaw coffee caff espress cappucc capucc (?<!di_)latte. flat_white americano przelew macchiat mocha filter_of cortado marocchino goraca_czek hot_choc cioccolata_calda kakao cacao
tea: herbat teas? te. matcha napar infus tisan teiera genmaicha yerba
beer: piw beer birr lager ipa. apa. pils stout porter radler cydr cider
wine: win(o|a|em|iar) wine vin[oi]. prosecc champagn szampan merlot chianti riesling vermentin cannonau grzaniec sangri spumant
cocktail: cocktail mojito spritz aperol negroni martini mai_tai zombie drink gin. whisk wodk vodka rum. nalewk likier mirto limoncell tequil daiquiri koktajle_bez alcohol-free analcol
juice: smoothie koktajl shake milkshake frullat frapp
lemonade: lemoniad lemonade limonat soki? soku juice succ[oh] spremut wod[ay]. water acqua toni[kc] kompot cola. coca pepsi napoj soft_drink bibit ice_tea mrozona iced te_freddo oranzad
cheese: desk[ai]. sery. wedlin board tagliere cold_cuts salumi formaggi bresaol burrat oscyp
jar: konfitur przetwor jams? preserv marmellat conserv miod_w honey_jar oliwa. olive_oil olio. sos_w_sl dzem
book: ksiazk book libr[oi]. album komiks`);

/** What is in it. Says less than the name of the section: salami among pizzas is a pizza. */
const INSIDE = rules(`
pasta: cous_?cous kuskus
shrimp: malz
fish: ryb fish pesce losos salmon pstrag trout trota sledz herring aring dorsz cod. baccala tunczyk tuna. tonno miecznik swordfish sandacz halibut makrel sard[iy]n anchois acciugh karp orata branzino dorad kulbin meagre ombrin
chicken: kurcz chicken pollo indyk turkey tacchino kaczk duck anatra ges
meat: wolow beef manzo wieprz pork maiale mies meat carne. schab bocz bacon szynk ham. prosciutt salami jagniec lamb agnello ciele veal vitello (tatar|tartar|carpaccio)(?![^|]*(tun|ton|los|salm|mie|swo|pesce|ryb)) poliki cheeks dziczyzn dzik jelen
salad: burak beetroot barbabiet warzyw vegetabl verdur dyni pumpkin zucca kalafior cauliflower cavolfiore cukini courgett zucchin szparag asparag brokul awokado avocado baklazan aubergin melanzan grzyb mushroom fung soczewic ciecierzyc tofu
cheese: ser. ser[ae]m?. serow cheese formaggio halloumi camembert mozzarell twarog
cake: czekolad chocolate cioccolat smietan\\w*_bit bita_smietana wanili karmel caramel pistac
plate: lunch obiad danie_dnia dish_of piatto_del menu_dnia`);

const TOPPED = rules(`
pizza: salam pepperon szynk ham. prosciutt kielbas bocz bacon pikant spicy piccant diav
funghi: pieczark grzyb borowik mushroom fung capriccios veg wege warzyw verd ortolan
marinara: margh[ae]r?it marinara mozzarell bufal formaggi ser(y|a|ami)?. serow cheese`);

const FOOD = new Set<VenueKind>(['restaurant', 'cafe', 'sweets', 'bar', 'club']);
/** Without a single known word: the most likely thing of such a place. */
const USUAL: Partial<Record<VenueKind, ThingName>> = { cafe: 'coffee', sweets: 'cake', bar: 'cocktail', club: 'cocktail', culture: 'ticket' };

/** The rule whose word stands first in the text wins: „kotlet, frytki i surówki” is a cutlet. */
function first(list: readonly Rule[], text: string): ThingName | null {
  let best: ThingName | null = null;
  let at = Infinity;
  for (const [thing, words] of list) {
    const found = words.exec(text);
    if (found && found.index < at) [best, at] = [thing, found.index];
  }
  return best;
}
/** Every language on its own: the first word of the second one must not lose to the last of the first. */
const read = (list: readonly Rule[], text: L10n): ThingName | null => {
  for (const one of [text.pl, text.en, text.it]) {
    const found = one && first(list, plain(one));
    if (found) return found;
  }
  return null;
};

/** `null`: nothing one can eat, drink or go in with. Then the thing of the place itself stands there. */
export function thingOf({ name, note, diet }: Pick<MenuItem, 'name' | 'note' | 'diet'>, section: L10n, kind: VenueKind): ThingName | null {
  const thing = read(DISHES, name) ?? read(DISHES, section) ?? read(INSIDE, name) ?? read(DISHES, note) ?? read(INSIDE, note) ?? USUAL[kind] ?? (FOOD.has(kind) ? 'plate' : null);
  if (thing !== 'pizza') return thing;
  // A list of pizzas is not one pizza ten times. One that says nothing gets any, but no salami where they wrote „vegetarian”.
  const any: readonly ThingName[] = diet.length ? ['marinara', 'funghi'] : ['pizza', 'funghi', 'marinara'];
  return read(TOPPED, name) ?? read(TOPPED, note) ?? any[hashOf(name.pl || name.en || name.it) % any.length] ?? thing;
}
