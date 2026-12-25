import './style.css';
import { GothamGameEngine } from './game/engine';
import { loadSettings } from './game/settings';
import { GothamUI } from './game/ui';

const root = document.getElementById('game-root')!;
const initialSettings = loadSettings();

let engine!: GothamGameEngine;

const ui = new GothamUI(initialSettings, {
  onStartGame: (mode, map) => engine.startGame(mode, map),
  onPauseGame: () => engine.pauseGame(),
  onResumeGame: () => engine.resumeGame(),
  onReturnToMenu: () => engine.returnToMenu(),
  onSettingsChanged: (newSettings) => engine.applySettings(newSettings),
  onRequestPointerLock: () => engine.requestPointerLock(),
});

engine = new GothamGameEngine(root, initialSettings, {
  onPhaseChange: (phase, summary) => ui.setPhase(phase, summary),
  onHudUpdate: (hud) => ui.updateHud(hud),
});
