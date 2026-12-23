// 病院の各階の「設計図」。
// 1文字 = 2m四方のマス。
//   '#' = 何もない（壁の中）   '.' = 廊下   ':' = 瓦礫でふさがれた廊下
//   小文字 = 部屋（同じ文字が1つの部屋）   大文字 = その部屋のドアがあるマス
//   数字 = 廊下とつながった開けた区画（受付・ナースステーションなど）

export const CELL = 2;
export const WALL_H = 3;
export const WALL_T = 0.16;
export const GRID_W = 28;
export const GRID_H = 16;

export type RoomType =
  | 'corridor' | 'ward' | 'exam' | 'office' | 'storage' | 'or' | 'icu' | 'lab' | 'nurse'
  | 'reception' | 'waiting' | 'toilet' | 'stairs' | 'elevator' | 'security' | 'pharmacy'
  | 'lounge' | 'morgue' | 'cells' | 'electric' | 'boiler' | 'observe' | 'director'
  | 'library' | 'locker' | 'play' | 'xray' | 'shop' | 'meeting' | 'autopsy' | 'archive'
  | 'machine' | 'laundry' | 'mirror' | 'final';

export type LockDef =
  | { key: string }
  | { code: string; id: string }
  | { flag: string; msg: string }
  | { inside: true }
  | { jam: string };

export interface RoomDef {
  name: string;
  type: RoomType;
  lock?: LockDef;
  /** 照明の強制指定 */
  light?: 'on' | 'flicker' | 'off';
}

export interface StairLink {
  up?: number;
  down?: number;
  upBlock?: string; // 通れない理由（文字列）
  downBlock?: string;
  upFlag?: string; // このフラグが立つまで通れない
  upFlagMsg?: string;
  downFlag?: string;
  downFlagMsg?: string;
}

export interface FloorDef {
  id: number; // -1 = 地下1階
  label: string;
  theme: 'normal' | 'surgery' | 'basement';
  /** 生きている照明の割合 */
  power: number;
  map: string[];
  rooms: Record<string, RoomDef>;
  stairs: Record<string, StairLink>;
  /** ガラス壁にする部屋の組 */
  glass?: [string, string][];
}

const N7 = 'aaaabbbbccccddddeeeeffffgggg';
const N7D = 'aAaabBbbcCccdDddeEeefFffgGgg';
const DOTS = '............................';

const F1: FloorDef = {
  id: 1, label: '1F', theme: 'normal', power: 0.16,
  map: [
    N7, N7, N7D, DOTS,
    '.sSshhhHhhhh..iiiIiiiijJkkk.',
    '.ssshhhhhhhh..iiiiiiiijjkkk.',
    '.ssshhhhhhhh..iiiiiiiikkkkk.',
    '.nnnhhhhhhhh..iiiiiiiikkkkK.',
    '.nnn11111111..22222222ppkkk.',
    '.Nnn11111111..22222222ppttt.',
    '.nnn11111111..22222222ppttt.',
    '.nnn11111111..22222222pPtTt.',
    DOTS,
    'uUuuvVvvwWww....xXxxyYyyzZzz',
    'uuuuvvvvwwww....xxxxyyyyzzzz',
    'uuuuvvvvwwww....xxxxyyyyzzzz',
  ],
  rooms: {
    a: { name: '第1診察室', type: 'exam' },
    b: { name: '第2診察室', type: 'exam' },
    c: { name: '第3診察室', type: 'exam' },
    d: { name: '処置室', type: 'exam' },
    e: { name: '救急処置室', type: 'icu' },
    f: { name: 'X線撮影室', type: 'xray' },
    g: { name: '薬局', type: 'pharmacy', lock: { code: '1967', id: 'pharmacy' } },
    h: { name: '事務室', type: 'office' },
    i: { name: '警備室', type: 'security', lock: { key: 'key_security' } },
    j: { name: 'エレベーター', type: 'elevator', lock: { jam: '電源が入っていない。動かない。' } },
    k: { name: '職員更衣室', type: 'locker' },
    n: { name: 'トイレ', type: 'toilet' },
    p: { name: '売店', type: 'shop' },
    s: { name: '西階段', type: 'stairs', lock: { key: 'key_stairs' } },
    t: { name: '東階段', type: 'stairs', lock: { inside: true } },
    '1': { name: '総合受付', type: 'reception', light: 'flicker' },
    '2': { name: '待合ロビー', type: 'waiting' },
    u: { name: '検査室', type: 'lab' },
    v: { name: '採血室', type: 'exam' },
    w: { name: 'リハビリ室', type: 'lounge' },
    x: { name: '相談室', type: 'office' },
    y: { name: '食堂', type: 'lounge' },
    z: { name: '救急受付', type: 'office' },
  },
  stairs: {
    s: { up: 2, down: -1, downFlag: 'b1_open', downFlagMsg: '地下へのシャッターが下りている。横にカードリーダーがある。' },
    t: { up: 2 },
  },
};

const CORE_A = [
  '.sSshhhHhhhh..iiiIiiiijJkkk.',
  '.ssshhhhhhhh..iiiiiiiijjkkk.',
  '.ssshhhhhhhh..iiiiiiiikkkkk.',
  '.nnnhhhhhhhh..iiiiiiiikkkkK.',
  '.nnn11111111..ooooooooppkkk.',
  '.Nnn11111111..Ooooooooppttt.',
  '.nnn11111111..ooooooooppttt.',
  '.nnn11111111..oooooooopPtTt.',
];
const CORE_B = CORE_A.map((r, i) => (i < 3 ? '.###' + r.slice(4) : r));
const S7D = 'uUuuvVvvwWwwmMmmxXxxyYyyzZzz';
const S7 = 'uuuuvvvvwwwwmmmmxxxxyyyyzzzz';

const F2: FloorDef = {
  id: 2, label: '2F', theme: 'normal', power: 0.14,
  map: [N7, N7, N7D, DOTS, ...CORE_A, DOTS, S7D, S7, S7],
  rooms: {
    a: { name: '201号室', type: 'ward' },
    b: { name: '202号室', type: 'ward' },
    c: { name: '203号室', type: 'ward' },
    d: { name: '204号室', type: 'ward' },
    e: { name: '205号室', type: 'ward' },
    f: { name: '206号室', type: 'ward' },
    g: { name: '207号室', type: 'ward' },
    h: { name: '談話室', type: 'lounge' },
    i: { name: '処置室', type: 'exam' },
    j: { name: 'エレベーター', type: 'elevator', lock: { jam: '電源が入っていない。動かない。' } },
    k: { name: 'リネン室', type: 'storage' },
    n: { name: 'トイレ', type: 'toilet' },
    o: { name: '当直室', type: 'office' },
    p: { name: '配膳室', type: 'storage' },
    s: { name: '西階段', type: 'stairs' },
    t: { name: '東階段', type: 'stairs', lock: { inside: true } },
    '1': { name: 'ナースステーション', type: 'nurse', light: 'flicker' },
    u: { name: '208号室', type: 'ward' },
    v: { name: '209号室', type: 'ward' },
    w: { name: '210号室', type: 'ward' },
    m: { name: '211号室', type: 'ward' },
    x: { name: '212号室', type: 'ward' },
    y: { name: '213号室', type: 'ward' },
    z: { name: '汚物処理室', type: 'laundry' },
  },
  stairs: {
    s: { up: 3, down: 1, upFlag: 'shutter_open', upFlagMsg: '防火シャッターが下りている。「夜間は警備室で操作」と書かれている。' },
    t: { up: 3, down: 1 },
  },
};

const F3: FloorDef = {
  id: 3, label: '3F', theme: 'surgery', power: 0.1,
  map: [
    'aaaaaaaabbbbbbbbccccddddgggg',
    'aaaaaaaabbbbbbbbccccddddgggg',
    'aaaAaaaabbbbBbbbcCccdDddgGgg',
    '...............:............',
    ...CORE_A, DOTS, S7D, S7, S7,
  ],
  rooms: {
    a: { name: '第1手術室', type: 'or' },
    b: { name: '第2手術室', type: 'or' },
    c: { name: '洗浄室', type: 'laundry' },
    d: { name: '滅菌室', type: 'storage' },
    g: { name: '機材庫', type: 'storage' },
    h: { name: 'ＩＣＵ', type: 'icu', lock: { key: 'key_icu' } },
    i: { name: '中央材料室', type: 'storage' },
    j: { name: 'エレベーター', type: 'elevator', lock: { jam: '電源が入っていない。動かない。' } },
    k: { name: '回復室', type: 'ward' },
    n: { name: '更衣室', type: 'locker' },
    o: { name: '手術準備室', type: 'exam' },
    p: { name: 'リネン室', type: 'storage' },
    s: { name: '西階段', type: 'stairs' },
    t: { name: '東階段', type: 'stairs' },
    '1': { name: 'ＩＣＵ詰所', type: 'nurse' },
    u: { name: '家族待合室', type: 'lounge' },
    v: { name: '医師控室', type: 'office' },
    w: { name: '薬品保管室', type: 'pharmacy' },
    m: { name: '検査室', type: 'lab' },
    x: { name: '麻酔科医局', type: 'office' },
    y: { name: '病理検査室', type: 'lab' },
    z: { name: '器材庫', type: 'storage' },
  },
  stairs: {
    s: { down: 2, upBlock: '上の階段は崩れた天井でふさがっている。' },
    t: { up: 4, down: 2 },
  },
};

const F4: FloorDef = {
  id: 4, label: '4F', theme: 'normal', power: 0.1,
  map: [N7, N7, N7D, DOTS, ...CORE_B, DOTS, S7D, S7, S7],
  glass: [['i', 'k']],
  rooms: {
    a: { name: '401号室', type: 'ward' },
    b: { name: '402号室', type: 'ward' },
    c: { name: '403号室', type: 'ward' },
    d: { name: '405号室', type: 'ward' },
    e: { name: '406号室', type: 'ward' },
    f: { name: '407号室', type: 'ward', lock: { key: 'key_407' } },
    g: { name: '408号室', type: 'ward' },
    h: { name: 'プレイルーム', type: 'play' },
    i: { name: '睡眠医学研究室', type: 'lab', lock: { code: '0317', id: 'sleeplab' } },
    j: { name: 'エレベーター', type: 'elevator', lock: { jam: '電源が入っていない。動かない。' } },
    k: { name: '観察室', type: 'mirror' },
    n: { name: 'トイレ', type: 'toilet' },
    o: { name: '院内学級', type: 'play' },
    p: { name: '配膳室', type: 'storage' },
    t: { name: '東階段', type: 'stairs', lock: { key: 'key_pediatric' } },
    '1': { name: 'ナースステーション', type: 'nurse', light: 'flicker' },
    u: { name: '409号室', type: 'ward' },
    v: { name: '410号室', type: 'ward' },
    w: { name: '411号室', type: 'ward' },
    m: { name: '浴室', type: 'laundry' },
    x: { name: '面談室', type: 'office' },
    y: { name: '処置室', type: 'exam' },
    z: { name: 'リネン室', type: 'storage' },
  },
  stairs: { t: { up: 5, down: 3 } },
};

const F5: FloorDef = {
  id: 5, label: '5F', theme: 'normal', power: 0.08,
  map: [
    'aaaaaaaabbbbccccccccddddgggg',
    'aaaaaaaabbbbccccccccddddgggg',
    'aaaAaaaabBbbcccCccccdDddgGgg',
    '........:...................',
    ...CORE_B, DOTS, S7D, S7, S7,
  ],
  rooms: {
    a: { name: '院長室', type: 'director', lock: { key: 'key_director' } },
    b: { name: '秘書室', type: 'office' },
    c: { name: '会議室', type: 'meeting' },
    d: { name: '応接室', type: 'lounge' },
    g: { name: '資料室', type: 'archive' },
    h: { name: '図書室', type: 'library' },
    i: { name: '医局', type: 'office' },
    j: { name: 'エレベーター', type: 'elevator', lock: { jam: '電源が入っていない。動かない。' } },
    k: { name: '当直室', type: 'ward' },
    n: { name: 'トイレ', type: 'toilet' },
    o: { name: '特別病室', type: 'ward' },
    p: { name: '給湯室', type: 'storage' },
    t: { name: '東階段', type: 'stairs' },
    '1': { name: 'ラウンジ', type: 'waiting' },
    u: { name: '副院長室', type: 'office' },
    v: { name: '経理課', type: 'office' },
    w: { name: '看護部長室', type: 'office' },
    m: { name: '電算室', type: 'machine' },
    x: { name: '第1研究員室', type: 'office' },
    y: { name: '第2研究員室', type: 'lab' },
    z: { name: '屋上階段', type: 'storage', lock: { jam: '扉は溶接されている。' } },
  },
  stairs: { t: { down: 4, upBlock: '屋上への扉は溶接されている。' } },
};

const B1: FloorDef = {
  id: -1, label: 'B1', theme: 'basement', power: 0.05,
  map: [
    '####aaaaaa#bbbbbb#cccccccc##',
    '####aaaaaa#bbbbbb#cccccccc##',
    '####aaAaaa#bbBbbb#cccCcccc##',
    '#.........................##',
    '#sSs#.dddddddd.eeeeeeee.ffff',
    '#sss#.dddddddd.eeeeeeee.ffff',
    '#sss#.dddddddD.Eeeeeeee.Ffff',
    '#####.dddddddd.eeeeeeee.ffff',
    'ggggg.hhhhhhhh.iiiiiiii.ffff',
    'ggggG.hhhhhhhH.iiiiiiii.####',
    'ggggg.hhhhhhhh.iiiiiiii.jjjj',
    'ggggg.hhhhhhhh.iiiiIiii.jjjj',
    '#.......................Jjjj',
    '#kkKkkkllLlll.mmmmMmmmmm####',
    '#kkkkkkllllll.mmmmmmmmmm####',
    '#kkkkkkllllll.mmmmmmmmmm####',
  ],
  rooms: {
    a: { name: '霊安室', type: 'morgue' },
    b: { name: '解剖室', type: 'autopsy' },
    c: { name: '資料保管庫', type: 'archive' },
    d: { name: '第1収容室', type: 'cells' },
    e: { name: '第2収容室', type: 'cells' },
    f: { name: '電気室', type: 'electric' },
    g: { name: 'ボイラー室', type: 'boiler' },
    h: { name: '記録準備室', type: 'security' },
    i: { name: '観察室', type: 'final', lock: { flag: 'power_on', msg: '電子錠だ。電源が来ていない。' } },
    j: { name: '廃棄物庫', type: 'storage' },
    k: { name: '洗濯室', type: 'laundry' },
    l: { name: '倉庫', type: 'storage' },
    m: { name: '機械室', type: 'machine' },
    s: { name: '西階段', type: 'stairs' },
  },
  stairs: { s: { up: 1, downBlock: 'これより下はない。' } },
};

export const FLOORS: FloorDef[] = [B1, F1, F2, F3, F4, F5];
export const floorDef = (id: number): FloorDef => FLOORS.find((f) => f.id === id)!;

for (const f of FLOORS) {
  if (f.map.length !== GRID_H) console.error('floor rows', f.label, f.map.length);
  f.map.forEach((r, i) => {
    if (r.length !== GRID_W) console.error('floor row width', f.label, i, r.length);
  });
}
