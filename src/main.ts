import './styles/style.css';
import { Game } from './game/Game';

(window as unknown as { __JUNGLE_ESCAPE_BOOTED__?: boolean }).__JUNGLE_ESCAPE_BOOTED__ = true;

const container = document.getElementById('game-canvas-container');
if (!container) {
  throw new Error('Missing #game-canvas-container element.');
}

const game = new Game(container);

window.addEventListener('beforeunload', () => {
  game.dispose();
});
