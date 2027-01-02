export type World = 'classic' | 'worldwide' | 'wonders' | 'wheel' | 'valley';
export type Lang = 'en' | 'ru' | 'uz';
export type Kind = 'start' | 'street' | 'air' | 'power' | 'water' | 'chance' | 'treasure' | 'tax' | 'jail' | 'holiday' | 'gojail' | 'spin' | 'mine';
/** name and pic point into PLACES; group is the colour set of a street. */
export interface Square { i: number; kind: Kind; price: number; place: string; group: number }
export interface Board { squares: Square[]; w: number; h: number; jail: number; groups: number[][]; /** What the streets of each set have in common, mostly their country. */ lands: [string, string, string][] }

export const WORLDS: World[] = ['classic', 'worldwide', 'wonders', 'wheel', 'valley'];
export const MAX_PLAYERS: Record<World, number> = { classic: 12, worldwide: 15, wonders: 12, wheel: 12, valley: 12 };
export const WORLD_NAMES: Record<World | 'karvon' | 'orbita', [string, string, string]> = {
  classic: ['Classic', 'Классика', 'Klassik'], worldwide: ['Mr. Worldwide', 'Мистер Мир', 'Janob Dunyo'], wonders: ['World Wonders', 'Чудеса света', 'Dunyo moʻjizalari'],
  wheel: ['Lucky Wheel', 'Колесо удачи', 'Omad gʻildiragi'], valley: ['Death Valley', 'Долина Смерти', 'Ajal vodiysi'], karvon: ['Karvon', 'Karvon', 'Karvon'], orbita: ['Orbita', 'Orbita', 'Orbita'],
};
export const worldName = (w: string, l: Lang) => (WORLD_NAMES[w as World] ?? WORLD_NAMES.classic)[{ en: 0, ru: 1, uz: 2 }[l]];

/** [English, Russian, Uzbek] */
export const PLACES: Record<string, [string, string, string]> = {
  khiva: ['Khiva', 'Хива', 'Xiva'], nukus: ['Nukus', 'Нукус', 'Nukus'], izmir: ['Izmir', 'Измир', 'Izmir'], ankara: ['Ankara', 'Анкара', 'Anqara'], istanbul: ['Istanbul', 'Стамбул', 'Istanbul'],
  naples: ['Naples', 'Неаполь', 'Neapol'], venice: ['Venice', 'Венеция', 'Venetsiya'], rome: ['Rome', 'Рим', 'Rim'], krakow: ['Krakow', 'Краков', 'Krakov'], gdansk: ['Gdansk', 'Гданьск', 'Gdansk'], warsaw: ['Warsaw', 'Варшава', 'Varshava'],
  bremen: ['Bremen', 'Бремен', 'Bremen'], munich: ['Munich', 'Мюнхен', 'Myunxen'], berlin: ['Berlin', 'Берлин', 'Berlin'], nice: ['Nice', 'Ницца', 'Nitsa'], lyon: ['Lyon', 'Лион', 'Lion'], paris: ['Paris', 'Париж', 'Parij'],
  kyoto: ['Kyoto', 'Киото', 'Kioto'], osaka: ['Osaka', 'Осака', 'Osaka'], tokyo: ['Tokyo', 'Токио', 'Tokio'], dubai: ['Dubai', 'Дубай', 'Dubay'], newyork: ['New York', 'Нью-Йорк', 'Nyu-York'],
  bukhara: ['Bukhara', 'Бухара', 'Buxoro'], tashkent: ['Tashkent', 'Ташкент', 'Toshkent'], alexandria: ['Alexandria', 'Александрия', 'Iskandariya'], aswan: ['Aswan', 'Асуан', 'Asvon'], cairo: ['Cairo', 'Каир', 'Qohira'],
  lucknow: ['Lucknow', 'Лакхнау', 'Laknau'], delhi: ['Delhi', 'Дели', 'Dehli'], mumbai: ['Mumbai', 'Мумбаи', 'Mumbay'], toledo: ['Toledo', 'Толедо', 'Toledo'], seville: ['Seville', 'Севилья', 'Sevilya'], granada: ['Granada', 'Гранада', 'Granada'],
  haarlem: ['Haarlem', 'Харлем', 'Harlem'], delft: ['Delft', 'Делфт', 'Delft'], amsterdam: ['Amsterdam', 'Амстердам', 'Amsterdam'], pisa: ['Pisa', 'Пиза', 'Piza'], genoa: ['Genoa', 'Генуя', 'Genuya'], milan: ['Milan', 'Милан', 'Milan'],
  rouen: ['Rouen', 'Руан', 'Ruan'], bordeaux: ['Bordeaux', 'Бордо', 'Bordo'], marseille: ['Marseille', 'Марсель', 'Marsel'], nagasaki: ['Nagasaki', 'Нагасаки', 'Nagasaki'], nikko: ['Nikko', 'Никко', 'Nikko'],
  oxford: ['Oxford', 'Оксфорд', 'Oksford'], edinburgh: ['Edinburgh', 'Эдинбург', 'Edinburg'], london: ['London', 'Лондон', 'London'], boston: ['Boston', 'Бостон', 'Boston'],
  bath: ['Bath', 'Бат', 'Bat'], salisbury: ['Salisbury', 'Солсбери', 'Solsberi'], luxor: ['Luxor', 'Луксор', 'Luksor'], giza: ['Giza', 'Гиза', 'Giza'], lima: ['Lima', 'Лима', 'Lima'], puno: ['Puno', 'Пуно', 'Puno'], cusco: ['Cusco', 'Куско', 'Kusko'],
  aqaba: ['Aqaba', 'Акаба', 'Aqaba'], madaba: ['Madaba', 'Мадаба', 'Madaba'], amman: ['Amman', 'Амман', 'Ammon'], jaipur: ['Jaipur', 'Джайпур', 'Jaypur'], agra: ['Agra', 'Агра', 'Agra'], samarkand: ['Samarkand', 'Самарканд', 'Samarqand'],
  luoyang: ['Luoyang', 'Лоян', 'Loyan'], xian: ['Xian', 'Сиань', 'Sian'], beijing: ['Beijing', 'Пекин', 'Pekin'],
  porto: ['Porto', 'Порту', 'Portu'], lisbon: ['Lisbon', 'Лиссабон', 'Lissabon'], dresden: ['Dresden', 'Дрезден', 'Drezden'], prague: ['Prague', 'Прага', 'Praga'], vienna: ['Vienna', 'Вена', 'Vena'], helsinki: ['Helsinki', 'Хельсинки', 'Xelsinki'],
  denver: ['Denver', 'Денвер', 'Denver'], copenhagen: ['Copenhagen', 'Копенгаген', 'Kopengagen'], stockholm: ['Stockholm', 'Стокгольм', 'Stokgolm'], brussels: ['Brussels', 'Брюссель', 'Bryussel'], ghent: ['Ghent', 'Гент', 'Gent'], antwerp: ['Antwerp', 'Антверпен', 'Antverpen'],
  chicago: ['Chicago', 'Чикаго', 'Chikago'], shanghai: ['Shanghai', 'Шанхай', 'Shanxay'], hongkong: ['Hong Kong', 'Гонконг', 'Gonkong'], singapore: ['Singapore', 'Сингапур', 'Singapur'],
  salt: ['Alkali', 'Солёная', 'Shoʻrxok'], badwater: ['Badwater', 'Бэдуотер', 'Beduoter'], mesquite: ['Mesquite', 'Мескит', 'Meskit'], hells: ['Hells Gate', 'Врата Ада', 'Doʻzax eshigi'], dunes: ['Dunes', 'Дюны', 'Qumtepa'],
  artists: ['Artists Drive', 'Путь красок', 'Ranglar yoʻli'], zabriskie: ['Zabriskie', 'Забриски', 'Zabriski'], mule: ['Twenty Mule', '20 мулов', '20 xachir'], ballarat: ['Ballarat', 'Балларат', 'Ballarat'], skidoo: ['Skidoo', 'Скиду', 'Skidu'], rhyolite: ['Rhyolite', 'Риолит', 'Riolit'],
  ubehebe: ['Ubehebe', 'Убехебе', 'Ubehebe'], borax: ['Borax', 'Боракс', 'Boraks'], keane: ['Keane', 'Кин', 'Kin'], echo: ['Echo Canyon', 'Каньон Эхо', 'Aks sado'], darwin: ['Darwin Falls', 'Дарвин', 'Darvin'], wildrose: ['Wildrose', 'Уайлдроз', 'Vayldroz'],
  titus: ['Titus', 'Титус', 'Titus'], mosaic: ['Mosaic', 'Мозаика', 'Mozaika'], golden: ['Golden', 'Золотой', 'Oltin'], furnace: ['Furnace', 'Фёрнес', 'Fernes'], dante: ['Dante', 'Данте', 'Dante'],
};
/** One wonder for each colour set of the World Wonders board: picture and name. */
export const WONDERS: { pic: string; n: [string, string, string] }[] = [
  { pic: 'stonehenge', n: ['Stonehenge', 'Стоунхендж', 'Stounxenj'] }, { pic: 'giza', n: ['The Sphinx', 'Сфинкс', 'Sfinks'] }, { pic: '', n: ['Machu Picchu', 'Мачу-Пикчу', 'Machu-Pikchu'] }, { pic: 'petra', n: ['Petra', 'Петра', 'Petra'] },
  { pic: 'taj', n: ['Taj Mahal', 'Тадж-Махал', 'Toj Mahal'] }, { pic: '', n: ['Registan', 'Регистан', 'Registon'] }, { pic: '', n: ['Great Wall', 'Великая стена', 'Buyuk devor'] }, { pic: '', n: ['Neuschwanstein', 'Нойшванштайн', 'Noyshvanshtayn'] }, { pic: 'colosseum', n: ['Colosseum', 'Колизей', 'Kolizey'] },
];

// S start, J jail, H holiday, G go to jail, A airport, U power, W water, C chance, T treasure, X tax, P spin, M mine, a digit is a street of that set
// (a stands for set number 10)
const PLAN = 'S0T0XA1CJ112U22A3T334CH44A5C55G66W677T7AC8X8';
const PLANS: Record<World, string> = {
  classic: PLAN, wonders: PLAN,
  wheel: 'S0T0XA1PJ112U22A3P334PH44A5P55G66W677T7AP8X8',
  valley: 'S0T0XA1CJ112U22A3M334CH44A5C55G66W677M7AC8X8',
  worldwide: 'S0T0XA1CJ112A22U33T3A44C45H55A66C6G77T78A8W89C99AaXa',
};
const STREETS: Record<World, string> = {
  classic: 'khiva nukus izmir ankara istanbul naples venice rome krakow gdansk warsaw toledo seville granada bremen munich berlin nice lyon paris kyoto osaka tokyo dubai newyork',
  wonders: 'bath salisbury luxor cairo giza lima puno cusco aqaba madaba amman jaipur delhi agra khiva bukhara samarkand luoyang xian beijing bremen munich berlin naples rome',
  wheel: 'porto lisbon dresden munich berlin toledo seville granada helsinki copenhagen stockholm brussels ghent antwerp boston denver chicago luoyang shanghai hongkong nagasaki kyoto tokyo london paris',
  valley: 'salt badwater mesquite hells dunes artists zabriskie mule ballarat skidoo rhyolite ubehebe borax keane bremen munich berlin echo darwin wildrose titus mosaic golden furnace dante',
  worldwide: 'bukhara tashkent alexandria aswan cairo lucknow delhi mumbai toledo seville granada haarlem amsterdam delft pisa genoa milan dresden munich berlin rouen bordeaux marseille nagasaki nikko tokyo oxford edinburgh london boston newyork',
};
const AIRPORTS: Record<World, string> = { classic: 'tashkent rome berlin tokyo', wonders: 'cairo amman delhi beijing', wheel: 'vienna stockholm chicago singapore', valley: 'badwater ballarat skidoo golden', worldwide: 'tashkent cairo delhi milan tokyo london' };
/** The country of each set; in Death Valley, where all the streets are in one desert, the kind of place. */
const C: Record<string, [string, string, string]> = {
  uz: ['Uzbekistan', 'Узбекистан', 'Oʻzbekiston'], tr: ['Turkey', 'Турция', 'Turkiya'], it: ['Italy', 'Италия', 'Italiya'], pl: ['Poland', 'Польша', 'Polsha'], es: ['Spain', 'Испания', 'Ispaniya'], de: ['Germany', 'Германия', 'Germaniya'], fr: ['France', 'Франция', 'Fransiya'], jp: ['Japan', 'Япония', 'Yaponiya'],
  big: ['UAE and USA', 'ОАЭ и США', 'BAA va AQSH'], eg: ['Egypt', 'Египет', 'Misr'], in: ['India', 'Индия', 'Hindiston'], nl: ['Netherlands', 'Нидерланды', 'Niderlandiya'], gb: ['United Kingdom', 'Великобритания', 'Buyuk Britaniya'], us: ['USA', 'США', 'AQSH'], pe: ['Peru', 'Перу', 'Peru'], jo: ['Jordan', 'Иордания', 'Iordaniya'], cn: ['China', 'Китай', 'Xitoy'],
  pt: ['Portugal', 'Португалия', 'Portugaliya'], no: ['Northern Europe', 'Северная Европа', 'Shimoliy Yevropa'], be: ['Belgium', 'Бельгия', 'Belgiya'], gf: ['UK and France', 'Англия и Франция', 'Angliya va Fransiya'], ce: ['Central Europe', 'Центральная Европа', 'Markaziy Yevropa'], as: ['Asian ports', 'Порты Азии', 'Osiyo portlari'],
  v0: ['Salt flats', 'Солончаки', 'Shoʻrxoklar'], v1: ['Sands', 'Пески', 'Qumlar'], v2: ['Painted hills', 'Цветные холмы', 'Rangli tepalar'], v3: ['Ghost towns', 'Города-призраки', 'Arvoh shaharlar'], v4: ['Old mines', 'Старые шахты', 'Eski konlar'], v5: ['Waterfalls and canyons', 'Водопады и каньоны', 'Sharshara va daralar'], v6: ['Narrow canyons', 'Узкие каньоны', 'Tor daralar'], v7: ['High views', 'Смотровые скалы', 'Baland qoyalar'],
};
const COUNTRIES: Record<World, string> = { classic: 'uz tr it pl es de fr jp big', wonders: 'gb eg pe jo in uz cn de it', wheel: 'pt de es no be us cn jp gf', valley: 'v0 v1 v2 v3 v4 de v5 v6 v7', worldwide: 'uz eg in es nl it de fr jp gb us' };
const SIDES = [[60, 60], [100, 100, 120], [140, 140, 160], [180, 180, 200], [220, 220, 240], [260, 260, 280], [300, 300, 320], [340, 340, 360], [380, 420]];
const WIDE = [...SIDES.slice(0, 8), [380, 380, 400], [420, 420, 450], [480, 500]];

/** The boards as they were before 2 January 2027 (7 squares across). Games that began on them are finished on them; nothing new is dealt here. */
const OLD = {
  plans: { classic: 'S0T0XAJ1C112U22A3T33H4C44AG55W566T6AC7X7', wonders: 'S0T0XAJ1C112U22A3T33H4C44AG55W566T6AC7X7', wheel: 'S0T0XAJ1P112U22A3P33H4P44AG55W566T6AP7X7', valley: 'S0T0XAJ1C112U22A3M33H4C44AG55W566M6AC7X7', worldwide: 'S0T0XAJ1C11A2U223T33A4C4H45A55G66T67A7W7C88A89X9' } as Record<World, string>,
  streets: {
    classic: 'khiva nukus izmir ankara istanbul naples venice rome krakow gdansk warsaw bremen munich berlin nice lyon paris kyoto osaka tokyo dubai newyork',
    wonders: 'bath salisbury luxor cairo giza lima puno cusco aqaba madaba amman jaipur delhi agra khiva bukhara samarkand luoyang xian beijing naples rome',
    wheel: 'porto lisbon dresden prague vienna helsinki copenhagen stockholm brussels ghent antwerp boston denver chicago shanghai hongkong singapore nagasaki kyoto tokyo london paris',
    valley: 'salt badwater mesquite hells dunes artists zabriskie mule ballarat skidoo rhyolite ubehebe borax keane echo darwin wildrose titus mosaic golden furnace dante',
    worldwide: 'bukhara tashkent alexandria aswan cairo lucknow delhi mumbai toledo seville granada haarlem amsterdam delft pisa genoa milan rouen bordeaux marseille nagasaki nikko tokyo oxford edinburgh london boston newyork',
  } as Record<World, string>,
  countries: { classic: 'uz tr it pl de fr jp big', wonders: 'gb eg pe jo in uz cn it', wheel: 'pt ce no be us as jp gf', valley: 'v0 v1 v2 v3 v4 v5 v6 v7', worldwide: 'uz eg in es nl it fr jp gb us' } as Record<World, string>,
  sides: [...SIDES.slice(0, 7), [350, 400]], wide: [...SIDES.slice(0, 7), [340, 340, 360], [380, 380, 400], [420, 450]],
};
/** Rent by price: empty, 1 to 4 houses, hotel. */
const RENT: Record<number, number[]> = {
  60: [4, 20, 60, 180, 320, 450], 100: [6, 30, 90, 270, 400, 550], 120: [8, 40, 100, 300, 450, 600], 140: [10, 50, 150, 450, 625, 750], 160: [12, 60, 180, 500, 700, 900], 180: [14, 70, 200, 550, 750, 950], 200: [16, 80, 220, 600, 800, 1000],
  220: [18, 90, 250, 700, 875, 1050], 240: [20, 100, 300, 750, 925, 1100], 260: [22, 110, 330, 800, 975, 1150], 280: [24, 120, 360, 850, 1025, 1200], 300: [26, 130, 390, 900, 1100, 1275], 320: [28, 150, 450, 1000, 1200, 1400],
  340: [32, 160, 470, 1050, 1250, 1450], 350: [35, 175, 500, 1100, 1300, 1500], 360: [36, 180, 520, 1150, 1350, 1550], 380: [40, 190, 550, 1250, 1500, 1750], 400: [50, 200, 600, 1400, 1700, 2000], 420: [55, 220, 650, 1500, 1800, 2150], 450: [60, 240, 700, 1600, 1950, 2300], 480: [65, 260, 750, 1700, 2050, 2400], 500: [70, 280, 800, 1800, 2150, 2500],
};
export const rentTable = (price: number) => RENT[price];
export const houseCost = (group: number) => 50 * (1 + Math.floor(group / 2));
export const AIR_PRICE = 200, UTIL_PRICE = 150;

const KINDS: Record<string, Kind> = { S: 'start', J: 'jail', H: 'holiday', G: 'gojail', A: 'air', U: 'power', W: 'water', C: 'chance', T: 'treasure', X: 'tax', P: 'spin', M: 'mine' };
function make(w: World, old: boolean): Board {
  const names = (old ? OLD.streets : STREETS)[w].split(' '), air = AIRPORTS[w].split(' '), prices = old ? (w === 'worldwide' ? OLD.wide : OLD.sides) : w === 'worldwide' ? WIDE : SIDES, groups: number[][] = prices.map(() => []);
  const squares = [...(old ? OLD.plans : PLANS)[w]].map((c, i): Square => {
    if (/[0-9a]/.test(c)) { const g = parseInt(c, 16); groups[g].push(i); return { i, kind: 'street', price: prices[g][groups[g].length - 1], place: names.shift()!, group: g }; }
    const kind = KINDS[c]; return { i, kind, price: kind === 'air' ? AIR_PRICE : kind === 'power' || kind === 'water' ? UTIL_PRICE : 0, place: kind === 'air' ? air.shift()! : '', group: -1 };
  });
  const wide = old ? 7 : 9;
  return { squares, w: wide, h: squares.length / 2 + 2 - wide, jail: squares.findIndex((s) => s.kind === 'jail'), groups, lands: (old ? OLD.countries : COUNTRIES)[w].split(' ').map((k) => C[k]) };
}
/** The layout of the boards dealt now. A game keeps the number it began with. */
export const LAYOUT = 2;
const made = new Map<string, Board>();
/** The board of a world, or of a game: a game that began on the old layout stays on it. */
export const board = (x: World | { world: World; layout?: number }): Board => { const w = typeof x === 'string' ? x : x.world, old = typeof x !== 'string' && x.layout !== LAYOUT, k = w + old; if (!made.has(k)) made.set(k, make(w, old)); return made.get(k)!; };
export const landOf = (b: Board, g: number, l: Lang) => b.lands[g]?.[{ en: 0, ru: 1, uz: 2 }[l]] ?? '';
/** Column and row of a square, clockwise from the top left corner, and the side it lies on. */
export function cell(b: Board, i: number): [number, number, 't' | 'r' | 'b' | 'l'] {
  const a = b.w - 1, c = b.h - 1;
  return i <= a ? [i, 0, 't'] : i < a + c ? [a, i - a, 'r'] : i <= 2 * a + c ? [2 * a + c - i, c, 'b'] : [0, 2 * (a + c) - i, 'l'];
}
export const placeOf = (key: string, l: Lang) => PLACES[key]?.[{ en: 0, ru: 1, uz: 2 }[l]] ?? '';
export const canOwn = (s: Square) => s.price > 0;
