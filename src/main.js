import { GameEngine } from './core/GameEngine.js';

const root = document.getElementById('app');
const engine = new GameEngine(root);
engine.boot();

// 便于调试
window.__game = engine;
