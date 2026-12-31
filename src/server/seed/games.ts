import type { Category, Game, GamePackage, LocalizedText, Platform } from "@/lib/game";
import { parseBahtToSatang } from "@/lib/pricing";

const MOBILE: readonly Platform[] = ["MOBILE"];
const PC: readonly Platform[] = ["PC"];
const MOBILE_PC: readonly Platform[] = ["MOBILE", "PC"];
const MOBILE_CONSOLE: readonly Platform[] = ["MOBILE", "CONSOLE"];
const PC_CONSOLE: readonly Platform[] = ["PC", "CONSOLE"];
const ALL: readonly Platform[] = ["MOBILE", "PC", "CONSOLE"];

function same(text: string): LocalizedText {
  return { th: text, en: text };
}

/** "1,200 Crystals" -> "1200-crystals" */
function packageId(name: string): string {
  return name.toLowerCase().replaceAll(",", "").replaceAll(" ", "-");
}

function pack(name: string, baht: string, soldOut = false): GamePackage {
  return { id: packageId(name), name, price: parseBahtToSatang(baht), soldOut };
}

const tiers = [
  { amount: "60", multiplier: 1 },
  { amount: "125", multiplier: 2 },
  { amount: "320", multiplier: 5 },
  { amount: "660", multiplier: 10 },
  { amount: "1,400", multiplier: 20 },
] as const;

/** แพ็กเกจมาตรฐานของเกมที่โจทย์และดีไซน์ไม่ได้กำหนดราคาไว้ */
function standardPackages(currency: string, startingBaht: string): GamePackage[] {
  const base = parseBahtToSatang(startingBaht);
  return tiers.map(({ amount, multiplier }) => {
    const name = `${amount} ${currency}`;
    return { id: packageId(name), name, price: base * multiplier, soldOut: false };
  });
}

function describe(name: LocalizedText, tagline: LocalizedText, currency: string): LocalizedText {
  return {
    th: `<p><b>${name.th}</b> ${tagline.th}</p><ul><li><b>${currency}</b> ใช้ซื้อไอเทมในเกม</li><li>เตรียม Player ID ให้พร้อมก่อนเติม</li></ul>`,
    en: `<p><b>${name.en}</b> ${tagline.en}</p><ul><li>Use <b>${currency}</b> to buy in-game items</li><li>Have your Player ID ready before you top up</li></ul>`,
  };
}

interface GameSeed {
  slug: string;
  name: LocalizedText;
  tagline: LocalizedText;
  category: Category;
  platforms: readonly Platform[];
  currency: string;
  packages: readonly GamePackage[];
  descriptionHtml?: LocalizedText;
}

/** เกมที่ไม่มีข้อกำหนดพิเศษ */
function basic(
  slug: string,
  name: string | LocalizedText,
  category: Category,
  gamePlatforms: readonly Platform[],
  currency: string,
  startingBaht: string,
  th: string,
  en: string,
): GameSeed {
  return {
    slug,
    name: typeof name === "string" ? same(name) : name,
    tagline: { th, en },
    category,
    platforms: gamePlatforms,
    currency,
    packages: standardPackages(currency, startingBaht),
  };
}

/** เรียงจากนิยมมากไปน้อย */
const seeds: readonly GameSeed[] = [
  {
    slug: "starfall-legends",
    name: same("Starfall Legends"),
    tagline: {
      th: "คือเกม RPG ที่ให้คุณรวมทีมนักผจญภัยออกตามหาดวงดาวที่ร่วงหล่น",
      en: "is an RPG where you gather a team of adventurers to find the fallen stars",
    },
    category: "RPG",
    platforms: MOBILE_PC,
    currency: "Crystals",
    // ราคาทั้ง 9 รายการกำหนดไว้ในโจทย์
    packages: [
      pack("80 Crystals", "84.60"),
      pack("100 Crystals", "99.99"),
      pack("Weekly Pass", "100.00"),
      pack("160 Crystals", "150.00"),
      pack("220 Crystals", "199.99"),
      pack("Monthly Pass", "200.00"),
      pack("400 Crystals", "349.00"),
      pack("1,200 Crystals", "999.00"),
      pack("3,800 Crystals", "2990.00", true),
    ],
    descriptionHtml: {
      th: '<p><b>Starfall Legends</b> คือเกม RPG ที่ให้คุณรวมทีมนักผจญภัยออกตามหาดวงดาวที่ร่วงหล่น</p><ul><li><b>Crystals</b> ใช้ซื้อไอเทมและอัญเชิญตัวละครในเกม</li><li>เตรียม Player ID ให้พร้อมก่อนเติม</li><li>ใช้ได้ทั้งบน Mobile และ PC</li></ul><p><a href="https://example.com/starfall-legends">เว็บไซต์ทางการของเกม</a></p>',
      en: '<p><b>Starfall Legends</b> is an RPG where you gather a team of adventurers to find the fallen stars</p><ul><li>Use <b>Crystals</b> to buy items and summon characters</li><li>Have your Player ID ready before you top up</li><li>Works on both Mobile and PC</li></ul><p><a href="https://example.com/starfall-legends">Official website</a></p>',
    },
  },
  {
    slug: "pixel-kingdom",
    name: same("Pixel Kingdom"),
    tagline: {
      th: "เกมผจญภัยสร้างอาณาจักรพิกเซลในแบบของคุณ",
      en: "is an adventure about building your own pixel kingdom",
    },
    category: "SANDBOX",
    platforms: ALL,
    currency: "Gems",
    packages: [
      pack("35 Gems", "35.00"),
      pack("80 Gems", "79.00"),
      pack("160 Gems", "150.00"),
      pack("320 Gems", "299.00"),
      pack("700 Gems", "629.00"),
    ],
    // ข้อความจากโจทย์ข้อ 4 ห้ามแก้ มีไว้ทดสอบการกัน XSS
    descriptionHtml: same(
      `<p>สร้าง<b>อาณาจักร</b>ของคุณ</p><img src=x onerror="alert('xss')"><a href="javascript:alert(1)">โปรโมชัน</a>`,
    ),
  },
  {
    // ชื่อยาวมาก มีไว้ทดสอบการตัดคำไทยตามโจทย์
    ...basic(
      "starlight-realm-conqueror",
      {
        th: "ตำนานนักรบผู้พิชิตดินแดนแห่งแสงดาวและห้วงมิติอันไร้ที่สิ้นสุด ภาคปฐมบทแห่งการกลับมาของราชันย์ผู้ถูกลืม",
        en: "Conqueror of the Starlight Realm: Return of the Forgotten King",
      },
      "RPG",
      MOBILE,
      "Runes",
      "59.00",
      "ผจญภัยในดินแดนแห่งแสงดาวเพื่อทวงบัลลังก์คืน",
      "follows a lost king on an adventure to reclaim the throne",
    ),
  },
  basic("cloud-harbor", "Cloud Harbor", "SANDBOX", MOBILE_PC, "Feathers", "49.00", "ผจญภัยและสร้างท่าเรือลอยฟ้าของคุณเอง", "is an adventure where you build a harbor in the sky"),
  basic("emberwood-saga", "Emberwood Saga", "RPG", MOBILE_CONSOLE, "Embers", "99.00", "ออกผจญภัยในป่าที่ไฟไม่เคยดับ", "is an adventure through a forest that never stops burning"),
  {
    slug: "blockreef",
    name: same("Blockreef"),
    tagline: {
      th: "ผจญภัยใต้ทะเลและต่อบล็อกสร้างแนวปะการัง",
      en: "is an undersea adventure about building reefs from blocks",
    },
    category: "SANDBOX",
    platforms: MOBILE,
    currency: "Pearls",
    packages: [
      pack("25 Pearls", "29.00"),
      pack("40 Pearls", "45.00"),
      pack("80 Pearls", "84.60"),
      pack("200 Pearls", "199.00"),
      pack("550 Pearls", "499.00"),
    ],
  },
  basic("moonlit-couriers", "Moonlit Couriers", "RPG", MOBILE_PC, "Stamps", "65.00", "ผจญภัยส่งจดหมายข้ามเมืองในคืนพระจันทร์เต็มดวง", "is an adventure about delivering letters by moonlight"),
  basic("tiny-terraform", "Tiny Terraform", "SANDBOX", MOBILE_PC, "Seeds", "45.00", "ผจญภัยในอวกาศและปลูกดาวดวงเล็กให้มีชีวิต", "is a space adventure about bringing a tiny planet to life"),
  basic("arena-of-tides", "Arena of Tides", "MOBA", MOBILE, "Shells", "39.00", "ศึก 5 ต่อ 5 กลางสมรภูมิน้ำขึ้นน้ำลง", "is a 5v5 battle on a map shaped by the tide"),
  basic("neon-breach", "Neon Breach", "FPS", PC, "Credits", "120.00", "เกมยิงเชิงกลยุทธ์ในเมืองแสงนีออน", "is a tactical shooter in a neon city"),
  basic("rift-champions", "Rift Champions", "MOBA", PC, "Sigils", "89.00", "เลือกแชมเปียนแล้วบุกทำลายฐานของศัตรู", "lets you pick a champion and break the enemy base"),
  basic("frontline-zero", "Frontline Zero", "FPS", PC_CONSOLE, "Tags", "150.00", "สงครามทีมใหญ่ 32 ต่อ 32", "is large-scale 32v32 team warfare"),
  basic("naga-chronicles", { th: "พงศาวดารพญานาค", en: "Naga Chronicles" }, "RPG", MOBILE, "Scales", "55.00", "ผจญภัยตามรอยตำนานลุ่มน้ำโขง", "is an adventure through the legends of the Mekong"),
  basic("desert-drift", "Desert Drift", "FPS", ALL, "Fuel", "75.00", "ยิงและขับฝ่าพายุทราย", "mixes shooting and driving through sandstorms"),
  basic("lotus-duel", { th: "ศึกบัวสวรรค์", en: "Lotus Duel" }, "MOBA", MOBILE, "Petals", "35.00", "ดวลฮีโร่ในสวนบัวลอยฟ้า", "is a hero duel in a floating lotus garden"),
  basic("clockwork-valley", "Clockwork Valley", "SANDBOX", PC, "Gears", "69.00", "สร้างหมู่บ้านจากเฟืองและไอน้ำ", "is about building a village from gears and steam"),
  basic("frostbound-oath", "Frostbound Oath", "RPG", PC_CONSOLE, "Shards", "129.00", "รักษาคำสาบานในดินแดนน้ำแข็ง", "is about keeping an oath in a frozen land"),
  basic("orbit-strikers", "Orbit Strikers", "FPS", MOBILE_PC, "Ions", "59.00", "ยิงกันในสภาพไร้แรงโน้มถ่วง", "is a zero-gravity shooter"),
  basic("jungle-titans", "Jungle Titans", "MOBA", MOBILE_PC, "Totems", "42.00", "ปลุกไททันประจำทีมในป่าลึก", "lets each team wake a titan deep in the jungle"),
  basic("floating-market-tycoon", { th: "เถ้าแก่ตลาดน้ำ", en: "Floating Market Tycoon" }, "SANDBOX", MOBILE, "Coins", "29.00", "สร้างตลาดน้ำในฝันและค้าขายกับเพื่อน", "is about building a dream floating market with friends"),
  basic("velvet-heist", "Velvet Heist", "FPS", PC, "Chips", "110.00", "วางแผนปล้นแล้วหนีให้ทัน", "is about planning a heist and getting away"),
  basic("aurora-tactics", "Aurora Tactics", "RPG", ALL, "Prisms", "79.00", "วางหมากใต้แสงเหนือ", "is turn-based strategy under the northern lights"),
  basic("iron-monsoon", "Iron Monsoon", "FPS", PC_CONSOLE, "Bolts", "140.00", "หุ่นรบปะทะกันกลางพายุฝน", "is mech combat in a monsoon"),
  basic("paper-dynasty", "Paper Dynasty", "RPG", MOBILE, "Ink", "49.00", "ราชวงศ์กระดาษที่พับเรื่องราวได้", "is the tale of a dynasty folded from paper"),
  basic("spirit-lanes", "Spirit Lanes", "MOBA", PC, "Wisps", "85.00", "สามเลน สองทีม หนึ่งวิญญาณผู้พิทักษ์", "has three lanes, two teams and one guardian spirit"),
  basic("mushroom-metro", "Mushroom Metro", "SANDBOX", MOBILE_CONSOLE, "Spores", "39.00", "วางรางรถไฟในเมืองเห็ด", "is about laying railways through a mushroom city"),
  basic("crimson-harbor", "Crimson Harbor", "FPS", ALL, "Rounds", "95.00", "ชิงท่าเรือให้ได้ก่อนรุ่งสาง", "is a race to capture the harbor before dawn"),
  basic("garuda-ascent", { th: "ครุฑเหินฟ้า", en: "Garuda Ascent" }, "RPG", MOBILE_PC, "Plumes", "62.00", "ผจญภัยเหนือเมฆกับพญาครุฑ", "is an adventure above the clouds with the Garuda"),
  basic("sugar-siege", "Sugar Siege", "MOBA", MOBILE, "Candies", "32.00", "บุกปราสาทขนมหวาน", "is a siege on a castle made of candy"),
  basic("hollow-signal", "Hollow Signal", "RPG", PC, "Echoes", "135.00", "ตามหาต้นตอของสัญญาณลึกลับ", "is a search for the source of a strange signal"),
  basic("canyon-crafters", "Canyon Crafters", "SANDBOX", ALL, "Bricks", "55.00", "สร้างเมืองบนหน้าผาไปกับเพื่อน", "is about building a cliffside town with friends"),
  basic("glass-sentinels", "Glass Sentinels", "MOBA", PC_CONSOLE, "Lenses", "99.00", "ทีมผู้พิทักษ์ที่เปราะบางแต่ร้ายกาจ", "pits teams of fragile but deadly guardians"),
];

export const seedGames: readonly Game[] = seeds.map((seed, index) => ({
  slug: seed.slug,
  name: seed.name,
  tagline: seed.tagline,
  category: seed.category,
  platforms: seed.platforms,
  popularity: seeds.length - index,
  descriptionHtml: seed.descriptionHtml ?? describe(seed.name, seed.tagline, seed.currency),
  packages: seed.packages,
}));

const gamesBySlug = new Map(seedGames.map((game) => [game.slug, game]));

export function findSeedGame(slug: string): Game | undefined {
  return gamesBySlug.get(slug);
}
