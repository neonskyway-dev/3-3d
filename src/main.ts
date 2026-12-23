import './style.css';
import { Game } from './core/Game';
import { loadAssets } from './core/Assets';

// ゲームの入口。画面（canvas）とUIの置き場所を渡して Game を起動するだけ。
const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;

// スマホでの拡大・スクロールなど、ゲームの邪魔になる動作を止める
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());

// 画像と3Dモデルを読み込んでからゲームを始める（読み込み中は進み具合を表示）
const loading = document.createElement('div');
loading.className = 'loading';
loading.innerHTML = '<div class="loading-title">午前3時の廃病院</div><div class="loading-bar"><i></i></div><div class="loading-text">読み込み中…</div>';
ui.appendChild(loading);
const bar = loading.querySelector('i') as HTMLElement;
loadAssets((r) => { bar.style.width = Math.round(r * 100) + '%'; }).then(() => {
  loading.remove();
  const game = new Game(canvas, ui);
  // デバッグ・自動テスト用に参照を残す
  (window as any).__game = game;
});
