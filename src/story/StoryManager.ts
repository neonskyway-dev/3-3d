// ストーリーの進行管理。
// 「フラグ」（起きた出来事の記録）・持ち物・目的・ヒントを扱う。

export interface Objective {
  id: string;
  /** このフラグが立ったら達成 */
  done: (s: StoryManager) => boolean;
  text: string;
  hints: string[];
}

export const OBJECTIVES: Objective[] = [
  {
    id: 'o_phone', done: (s) => s.has('read_phone'),
    text: '悠真の手がかりを探す',
    hints: ['ロビーの近くに、最近誰かがいた痕跡があるはずだ。', '総合受付のカウンターを調べる。', '受付カウンターの上にスマートフォンが置かれている。'],
  },
  {
    id: 'o_stairs', done: (s) => s.hasItem('key_stairs') || s.has('visited_2'),
    text: '2階へ上がる方法を探す',
    hints: ['西階段には鍵がかかっている。鍵を管理していそうな部屋は？', '1階北側の「事務室」を調べる。', '事務室の机か棚に「階段室の鍵」がある。'],
  },
  {
    id: 'o_roster', done: (s) => s.has('read_roster') && s.hasItem('key_security'),
    text: '2階で看護部の記録を調べる',
    hints: ['西階段（1階北西）から2階へ。', '2階中央のナースステーションのカウンターを調べる。', 'ナースステーションに「勤務表」と「警備室の鍵」がある。両方必要だ。'],
  },
  {
    id: 'o_security', done: (s) => s.has('shutter_open'),
    text: '1階の警備室でシャッターを解除する',
    hints: ['警備室は1階、事務室の東隣。', '警備室のモニター卓を調べる。', '警備室のモニター卓を調べると、監視映像の確認とシャッター解除ができる。'],
  },
  {
    id: 'o_ped', done: (s) => s.hasItem('key_pediatric') || s.has('visited_4'),
    text: '3階を調べ、さらに上へ向かう手段を探す',
    hints: ['2階の西階段から3階へ。西階段はそこで行き止まりだ。上へは東階段を使う。', '4階の扉は施錠されている。3階南東の「麻酔科医局」を調べる。', '麻酔科医局に「小児病棟の鍵」がある。3階には音に反応する何かがいる。しゃがんで歩くこと。'],
  },
  {
    id: 'o_lab', done: (s) => s.has('code_sleeplab'),
    text: '4階の睡眠医学研究室に入る',
    hints: ['研究室は電子錠だ。番号の手がかりは4階の中にある。', '「佳澄の日誌」（403号室）と「被験体7番のカルテ」（ナースステーション）を照らし合わせる。', '番号は透の誕生日。3月17日 → 0317。'],
  },
  {
    id: 'o_director', done: (s) => s.has('read_kurose') && s.hasItem('card_b1'),
    text: '5階の院長室を調べる',
    hints: ['研究室で「院長室の鍵」を手に入れる。', '院長室は5階の北西。廊下の瓦礫は西側か南側から回り込む。', '院長室の机の上に「最終記録」と「地下カードキー」がある。'],
  },
  {
    id: 'o_b1', done: (s) => s.has('visited_-1'),
    text: '地下へ向かう',
    hints: ['地下への入口は1階の西階段。', '1階西階段の「下り」を調べ、カードキーを使う。', '東階段で1階まで下りれば、内側から鍵を開けて近道できる。'],
  },
  {
    id: 'o_power', done: (s) => s.has('power_on'),
    text: '地下の電源を復旧する',
    hints: ['電気室は地下の東端。手順書が資料保管庫（北東）にある。', 'ブレーカーの順番：主幹 → 換気 → 観察系 → 照明。', '地下の「這うもの」は音に反応する。しゃがんで歩けば気づかれない。'],
  },
  {
    id: 'o_yuma', done: (s) => s.has('final_choice'),
    text: '観察室へ',
    hints: ['観察室は地下の中央東。扉は南側の廊下に面している。', '悠真と話す前に、これまでに集めたものを思い出すこと。', '選択肢は、集めた資料・見た映像・持ち物によって変わる。'],
  },
  {
    id: 'o_escape', done: (s) => s.has('ended'),
    text: '悠真と正面玄関へ走れ',
    hints: ['西階段から1階へ。正面玄関はロビーの南。', '止まるな。', '追いつかれそうなら扉を閉めろ。'],
  },
];

export interface StorySave {
  flags: string[];
  items: string[];
  docs: string[];
  hintT: number;
  hintLv: number;
  deaths: number;
}

export class StoryManager {
  flags = new Set<string>();
  items = new Set<string>();
  docs: string[] = [];
  /** 現在の目的で経過した秒数（長く迷うとヒントが増える） */
  hintT = 0;
  hintLv = 0;
  deaths = 0;
  private lastObj = '';
  onObjective: (text: string) => void = () => {};
  onHint: () => void = () => {};

  has(f: string) { return this.flags.has(f); }
  set(f: string) { this.flags.add(f); }
  hasItem(i: string) { return this.items.has(i); }

  objective(): Objective | null {
    for (const o of OBJECTIVES) {
      if (o.id === 'o_escape' && !this.has('escape')) return null;
      if (!o.done(this)) return o;
    }
    return null;
  }

  /** 敵の強さの段階（0〜5）。物語の進行で上がる */
  stage(): number {
    if (this.has('escape')) return 5;
    if (this.has('visited_-1')) return 4;
    if (this.has('read_research') || this.has('read_kurose')) return 3;
    if (this.hasItem('key_pediatric') || this.has('visited_4')) return 2;
    if (this.has('cctv_seen')) return 1;
    return 0;
  }

  hints(): string[] {
    const o = this.objective();
    if (!o) return [];
    return o.hints.slice(0, this.hintLv);
  }

  update(dt: number) {
    const o = this.objective();
    const id = o?.id ?? '';
    if (id !== this.lastObj) {
      const first = this.lastObj === '';
      this.lastObj = id;
      if (!first) { this.hintT = 0; this.hintLv = 0; }
      if (o) this.onObjective(o.text);
    }
    if (!o) return;
    this.hintT += dt;
    // 4分迷うごと、または同じ目的で2回捕まるごとにヒントを1段階増やす
    const want = Math.min(3, Math.floor(this.hintT / 240));
    if (want > this.hintLv) {
      this.hintLv = want;
      this.onHint();
    }
  }

  /** 捕まったとき。繰り返し失敗するとヒントが早く出る */
  onDeath() {
    this.deaths++;
    this.hintT += 120;
  }

  save(): StorySave {
    return { flags: [...this.flags], items: [...this.items], docs: [...this.docs], hintT: this.hintT, hintLv: this.hintLv, deaths: this.deaths };
  }
  load(s: StorySave) {
    this.flags = new Set(s.flags);
    this.items = new Set(s.items);
    this.docs = [...s.docs];
    this.hintT = s.hintT;
    this.hintLv = s.hintLv;
    this.deaths = s.deaths;
    this.lastObj = this.objective()?.id ?? '';
  }
  reset() {
    this.flags.clear();
    this.items.clear();
    this.docs = [];
    this.hintT = 0; this.hintLv = 0; this.deaths = 0;
    this.lastObj = '';
  }
}
