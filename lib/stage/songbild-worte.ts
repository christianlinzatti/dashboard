/**
 * Welche Wörter ein Bild ergeben (lib/stage/songbild.ts). `*` am Ende: auch Zusammensetzungen („sternen*“ trifft „Sternenhimmel“).
 * Mehrdeutiges fehlt mit Absicht: „see“ (englisch: sehen), „sea“ hinter „que“ (spanisch: sei), „star“ (Rockstar), „stelle“ (die Stelle), „love“
 * (in jedem zweiten Song), „été“ (gewesen), „playa“ (im Rap: Spieler), „ice“ (im Rap: Schmuck), „Wein“ („ich wein'“), „rum“ (herum),
 * „Glas“ („Herz aus Glas“), „call“ („call it love“), „reine“ (französisch Königin, deutsch „reine Liebe“).
 */
export const orte = ["huegel", "meer", "strand", "stadt", "berge", "wald", "wueste", "strasse", "haus", "tanzflaeche"] as const;
/** Die Reihenfolge ist die Nummer im Shader (`uHimmel`): Neues hinten anfügen */
export const himmelArten = [
  "nacht",
  "sonne",
  "mond",
  "sterne",
  "regen",
  "schnee",
  "gewitter",
  "feuer",
  "wolken",
  "feuerwerk",
  "regenbogen",
] as const;
export const zeichenArten = [
  "keins",
  "herz",
  "voegel",
  "blumen",
  "flugzeug",
  "zug",
  "schiff",
  "auto",
  "paar",
  "uhr",
  "telefon",
  "krone",
  "ballons",
  "diamant",
  "glaeser",
  "schmetterling",
] as const;
export type Ort = (typeof orte)[number];
export type Himmel = (typeof himmelArten)[number];
export type Zeichen = (typeof zeichenArten)[number];

export const ORT_WORTE: Partial<Record<Ort, string>> = {
  meer:
    "meer meere meeres* ozean* welle wellen hafen* küste küsten fluss flüsse ufer ocean* sea seas wave waves tide harbor harbour river* " +
    "shore coast mar océano olas río mer océan vagues mare 海 波",
  strand: "strand strände sand insel* palme palmen beach* island* palm isla plage île spiaggia isola 島 浜",
  stadt:
    "stadt städte stadtlicht* großstadt* innenstadt skyline neonlicht* neonnacht* hochhaus* hochhäuser city cities town downtown neon rooftop* " +
    "skyscraper* ciudad ville città manhattan berlin paris london tokyo 街 都会 東京",
  berge: "berg berge bergen gipfel alpen tal täler mountain* valley* montaña* montagne* 山",
  wald: "wald wälder wäldern baum bäume bäumen dschungel forest* woods tree trees jungle bosque selva forêt foresta 森",
  wueste: "wüste* sahara desert* dune dunes desierto désert deserto 砂漠",
  strasse:
    "straße straßen strasse strassen landstraße* autobahn* asphalt rückspiegel* street* road* highway* freeway* boulevard* avenue calle carretera " +
    "camino rue strada 道",
  haus: "haus häuser zuhause daheim heim heimweg fenster house houses home hometown window windows casa maison 家",
  // steht hinten: bei Gleichstand geht der genannte Ort vor („Wir tanzen am Strand“)
  tanzflaeche:
    "tanzfläche* tanz tanze tanzt tanzen tanzten disco* diskothek* club clubs party partys dancefloor* dance dances dancing danced " +
    "discoteca* baila bailar bailando baile danser dansez ballare ballando ダンス 踊",
};

export const HIMMEL_WORTE: Partial<Record<Himmel, string>> = {
  sonne:
    "sonne sonnen* horizont morgenrot abendrot sonnenaufgang* sonnenuntergang* sun sunshine sunlight sunrise sunset* horizon summer sommer* " +
    "sol verano soleil sole 太陽 夏",
  mond: "mond mondlicht mondschein vollmond moon moonlight luna lune 月",
  sterne:
    "stern sterne sternen* sternschnuppe* weltall galaxie* stars starlight starry galaxy universe cosmos estrella* étoile* 星",
  regen: "regen regnet rain rains raining rainy raindrop* lluvia pluie pioggia 雨",
  schnee: "schnee* schneit winter* eis eisig* snow* winter nieve invierno neige hiver neve inverno 雪 冬",
  gewitter:
    "gewitter* blitz blitze donner donnert donnern sturm stürme storm* thunder* lightning hurricane tormenta tempête orage tempesta 嵐",
  feuer:
    "feuer* flamme* funke funken* brennt brennen verbrannt* glut fire fires flame* burn burning burns ember* fuego llamas feu fuoco 火 炎",
  wolken: "wolke* cloud* heaven* nube nubes nuage* nuvole 雲",
  feuerwerk: "feuerwerk* silvester* firework* sparkler* fuegos artifice",
  regenbogen: "regenbogen* rainbow* arcoíris arcobaleno 虹",
};

export const ZEICHEN_WORTE: Partial<Record<Zeichen, string>> = {
  herz: "herz herzen herzschlag* herzklopfen heart hearts heartbeat* corazón cœur coeur cuore 心",
  voegel:
    "vogel vögel vögeln flügel flügeln fliegen bird* wings fly flying adler eagle pájaro* alas volar oiseau* ailes voler uccelli volare 鳥 翼",
  blumen: "blume* rose rosen blüte* garten flower* roses garden* flor flores jardín fleur* jardin fiore fiori 花 桜",
  flugzeug: "flugzeug* flieger airplane* plane jet avión avion aereo 飛行機",
  zug: "zug züge bahnhof* gleis* bahn train trains railroad* railway* tren estación gare treno 電車",
  schiff: "schiff* boot boote segel* kapitän* ship ships boat* sail sailing sailor* captain barco velero bateau* nave 船",
  auto: "auto autos motor wagen fahren fährt fahr car cars drive driving cadillac chevy wheels coche carro voiture macchina 車",
  paar: "zusammen gemeinsam zweisam* together juntos ensemble insieme 二人",
  uhr: "uhr uhren uhrzeit* mitternacht* clock clocks midnight reloj medianoche horloge minuit orologio mezzanotte 時計",
  telefon: "telefon* handy anruf* phone phones telephone* payphone* cellphone* hotline* teléfono téléphone telefono 電話",
  krone: "krone kronen könig könige königs königin königinnen crown* king kings queen queens rey reina roi regina 王",
  ballons: "luftballon* ballon* balloon* globo globos palloncin* 風船",
  diamant: "diamant* diamond* juwel* jewel* 宝石",
  glaeser:
    "rotwein* weißwein* bier biere whisky whiskey champagner* schampus sekt wodka vodka tequila cocktail* prost wine beer drink drinks " +
    "champagne cheers vino cerveza copas birra 酒 乾杯",
  schmetterling: "schmetterling* butterfly butterflies mariposa* papillon* farfalla farfalle 蝶",
};
