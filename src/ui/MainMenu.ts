import { el } from '../util';
import { HELP_HTML } from './Screens';

/** タイトル画面 */
export class MainMenu {
  root: HTMLElement;
  private contBtn: HTMLButtonElement;
  private endings: HTMLElement;

  constructor(ui: HTMLElement, actions: { start: () => void; cont: () => void }) {
    this.root = el('div', 'screen menu', ui);
    el('div', 'clock', this.root, 'AM 03:00');
    el('h1', '', this.root, '午前3時の廃病院');
    el('div', 'sub', this.root, 'ABANDONED HOSPITAL AT 3 A.M.');
    const mk = (label: string, fn: () => void) => {
      const b = el('button', 'btn', this.root, label);
      b.addEventListener('click', fn);
      return b;
    };
    mk('はじめから', actions.start);
    this.contBtn = mk('つづきから', actions.cont);
    const help = el('div', 'screen', ui);
    const hp = el('div', 'panel help', help);
    el('h2', '', hp, '操作説明');
    el('div', '', hp).innerHTML = HELP_HTML;
    el('div', 'muted', hp).innerHTML =
      '・敵に捕まるとゲームオーバー。最後に記録した地点から再開する。<br>・赤い「記録ノート」を調べるとセーブできる。<br>・ロッカーに隠れられる。見られている最中に隠れても無駄。<br>・背の高い影は、こちらが見ている間は動かないことがある。<br>・這うものは目が見えない。音を立てないこと。<br>・迷ったら「メモ」を開く。時間が経つとヒントが増える。';
    const hb = el('button', 'btn small', hp, '閉じる');
    hb.style.marginTop = '12px';
    hb.addEventListener('click', () => help.classList.remove('on'));
    mk('操作説明', () => help.classList.add('on'));
    this.endings = el('div', 'note', this.root);
    el('div', 'note', this.root).innerHTML = 'ヘッドホン推奨　／　暗い部屋でのプレイ推奨<br>この作品はフィクションです。';
  }

  show(v: boolean, hasSave = false, endings = 0) {
    this.root.classList.toggle('on', v);
    this.contBtn.disabled = !hasSave;
    this.endings.textContent = endings > 0 ? `回収したエンディング　${endings} / 5` : '';
  }
}
