// 病院内に置かれるアイテムの一覧。
// floor = 階（-1 は地下）、room = FloorData の部屋の文字。
// 置き場所（机の上・棚など）は部屋の家具から自動で決まる。

export type ItemKind = 'doc' | 'key' | 'battery' | 'tape' | 'thing' | 'save';

export interface ItemDef {
  id: string;
  floor: number;
  room: string;
  kind: ItemKind;
  /** doc: 文書ID / key・thing・tape: 持ち物ID */
  ref?: string;
  /** 取っても消えない（壁の銘板など） */
  fixed?: boolean;
  /** 進行に必須（光って見つけやすくする） */
  must?: boolean;
}

export const KEY_NAMES: Record<string, string> = {
  key_stairs: '階段室の鍵',
  key_security: '警備室の鍵',
  key_entrance: '正面玄関の鍵',
  key_icu: 'ＩＣＵの鍵',
  key_pediatric: '小児病棟の鍵',
  key_locker: '更衣ロッカーの鍵',
  key_director: '院長室の鍵',
  key_407: '407号室の鍵',
  card_b1: '地下カードキー',
  musicbox: 'オルゴール',
  tape1: 'ビデオテープ「記録03」',
  tape2: 'ビデオテープ「記録07」',
  tape3: 'ビデオテープ「最終」',
};

let n = 0;
const bat = (floor: number, room: string): ItemDef => ({ id: `bat${n++}`, floor, room, kind: 'battery' });
const doc = (ref: string, floor: number, room: string, must = false, fixed = false): ItemDef => ({ id: ref, floor, room, kind: 'doc', ref, must, fixed });
const key = (ref: string, floor: number, room: string, must = true): ItemDef => ({ id: ref, floor, room, kind: 'key', ref, must });
const save = (floor: number, room: string): ItemDef => ({ id: `save${floor}${room}`, floor, room, kind: 'save' });

export const ITEMS: ItemDef[] = [
  // ---- 1F ----
  doc('d_phone', 1, '1', true),
  save(1, '1'),
  doc('d_plaque', 1, '2', false, true),
  doc('d_news', 1, '2'),
  doc('d_closure', 1, 'h'),
  key('key_stairs', 1, 'h'),
  doc('d_exam', 1, 'a'),
  doc('d_pharm_memo', 1, 'b'),
  doc('d_er', 1, 'e'),
  doc('d_guardlog', 1, 'i'),
  key('key_entrance', 1, 'i', false),
  doc('d_meds', 1, 'g'),
  key('key_icu', 1, 'g', false),
  doc('d_cafeteria', 1, 'y'),
  { id: 'lockbox', floor: 1, room: 'k', kind: 'thing', ref: 'lockbox', fixed: true },
  bat(1, 'c'), bat(1, 'g'), bat(1, 'g'), bat(1, 'v'), bat(1, 'p'), bat(1, 'x'), bat(1, 'k'),
  // ---- 2F ----
  doc('d_roster', 2, '1', true),
  key('key_security', 2, '1'),
  save(2, '1'),
  doc('d_patient203', 2, 'c'),
  doc('d_nurse_note', 2, 'i'),
  doc('d_ward207', 2, 'g'),
  doc('d_duty', 2, 'o'),
  doc('d_ward211', 2, 'm'),
  bat(2, 'a'), bat(2, 'e'), bat(2, 'h'), bat(2, 'k'), bat(2, 'w'), bat(2, 'y'),
  // ---- 3F ----
  doc('d_or_record', 3, 'a', true),
  doc('d_or2', 3, 'b'),
  doc('d_anesth', 3, 'x', true),
  key('key_pediatric', 3, 'x'),
  doc('d_patho', 3, 'y'),
  doc('d_subjects', 3, 'h'),
  { id: 'tape1', floor: 3, room: 'h', kind: 'tape', ref: 'tape1' },
  doc('d_family', 3, 'u'),
  save(3, '1'),
  bat(3, 'i'), bat(3, 'o'), bat(3, 'v'), bat(3, 'w'), bat(3, 'g'), bat(3, 'k'),
  // ---- 4F ----
  doc('d_chart7', 4, '1', true),
  key('key_locker', 4, '1', false),
  save(4, '1'),
  doc('d_diary', 4, 'c', true),
  doc('d_drawing', 4, 'h'),
  doc('d_class', 4, 'o'),
  doc('d_research', 4, 'i', true),
  key('key_director', 4, 'i'),
  { id: 'tape2', floor: 4, room: 'i', kind: 'tape', ref: 'tape2' },
  doc('d_toru_note', 4, 'f'),
  { id: 'musicbox', floor: 4, room: 'f', kind: 'thing', ref: 'musicbox', must: true },
  doc('d_mirror', 4, 'k'),
  bat(4, 'a'), bat(4, 'e'), bat(4, 'u'), bat(4, 'x'), bat(4, 'y'), bat(4, 'p'),
  // ---- 5F ----
  doc('d_kurose_final', 5, 'a', true),
  key('card_b1', 5, 'a'),
  { id: 'tape3', floor: 5, room: 'a', kind: 'tape', ref: 'tape3' },
  doc('d_secretary', 5, 'b'),
  doc('d_minutes', 5, 'c'),
  doc('d_missing', 5, 'g'),
  doc('d_paper', 5, 'h'),
  doc('d_doctor', 5, 'i'),
  doc('d_special', 5, 'o'),
  key('key_407', 5, 'o', false),
  save(5, '1'),
  bat(5, 'u'), bat(5, 'v'), bat(5, 'x'), bat(5, 'd'), bat(5, 'k'), bat(5, 'm'),
  // ---- B1 ----
  doc('d_b1_protocol', -1, 'c', true),
  doc('d_morgue', -1, 'a'),
  doc('d_autopsy', -1, 'b'),
  doc('d_cell', -1, 'd'),
  doc('d_lastnight', -1, 'e'),
  doc('d_yuma_note', -1, 'h', true),
  save(-1, 'h'),
  bat(-1, 'g'), bat(-1, 'l'), bat(-1, 'k'), bat(-1, 'm'), bat(-1, 'j'), bat(-1, 'c'),
];
