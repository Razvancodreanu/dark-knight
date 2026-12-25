import { DEFAULT_SETTINGS, KEY_BINDINGS, saveSettings } from './settings';
import { GameMap, GameMode, GamePhase, GameSettings, GraphicsQuality, HudSnapshot } from './types';

export interface UiHandlers {
  onStartGame: (mode: GameMode, map: GameMap) => void;
  onPauseGame: () => void;
  onResumeGame: () => void;
  onReturnToMenu: () => void;
  onSettingsChanged: (settings: GameSettings) => void;
  onRequestPointerLock: () => void;
}

export class GothamUI {
  private settings: GameSettings;
  private handlers: UiHandlers;
  private currentPhase: GamePhase = 'menu';
  private optionsReturnPhase: 'menu' | 'paused' = 'menu';

  private mainMenuEl = document.getElementById('main-menu')!;
  private pauseMenuEl = document.getElementById('pause-menu')!;
  private optionsModalEl = document.getElementById('options-modal')!;
  private endScreenEl = document.getElementById('end-screen')!;
  private hudEl = document.getElementById('hud')!;
  private detectiveOverlayEl = document.getElementById('detective-overlay')!;

  private hpFillEl = document.getElementById('hud-hp-fill')!;
  private hpTextEl = document.getElementById('hud-hp-text')!;
  private scoreEl = document.getElementById('hud-score')!;
  private comboWrapEl = document.getElementById('hud-combo-wrap')!;
  private comboValueEl = document.getElementById('hud-combo-value')!;
  private comboBarEl = document.getElementById('hud-combo-bar')!;
  private takedownFillEl = document.getElementById('hud-takedown-fill')!;
  private takedownLabelEl = document.getElementById('hud-takedown-label')!;
  private objTitleEl = document.getElementById('hud-obj-title')!;
  private objSubEl = document.getElementById('hud-obj-sub')!;
  private alertsEl = document.getElementById('hud-alerts')!;
  private grappleReticleEl = document.getElementById('grapple-reticle')!;
  private grappleLabelEl = document.getElementById('grapple-label')!;
  private counterBannerEl = document.getElementById('counter-banner')!;
  private contextPromptEl = document.getElementById('context-prompt')!;
  private bossBarWrapEl = document.getElementById('boss-bar-wrap')!;
  private bossNameEl = document.getElementById('boss-name')!;
  private bossFillEl = document.getElementById('boss-hp-fill')!;
  private keyHintsBarEl = document.getElementById('hud-key-hints')!;
  private pointerBannerEl = document.getElementById('pointer-lock-hint')!;

  // Gadgets & Batmobile HUD
  private gadgetsOnFootEl = document.getElementById('hud-gadgets-foot')!;
  private batmobileHudEl = document.getElementById('hud-batmobile-dash')!;
  private batSpeedEl = document.getElementById('bat-speed-val')!;
  private batBoostFillEl = document.getElementById('bat-boost-fill')!;
  private batEmpStatusEl = document.getElementById('bat-emp-status')!;
  private batPromptEl = document.getElementById('batmobile-prompt')!;

  private slotBatarangEl = document.getElementById('slot-batarang')!;
  private slotSmokeEl = document.getElementById('slot-smoke')!;
  private slotDetectiveEl = document.getElementById('slot-detective')!;
  private slotGrappleEl = document.getElementById('slot-grapple')!;
  private slotBatmobileEl = document.getElementById('slot-batmobile')!;

  private statusBadgeEl = document.getElementById('hud-status-badge')!;

  private endTitleEl = document.getElementById('end-title')!;
  private endSubtitleEl = document.getElementById('end-subtitle')!;
  private endScoreEl = document.getElementById('end-score')!;
  private endComboEl = document.getElementById('end-combo')!;

  private lastMode: GameMode = 'campaign';
  private lastMap: GameMap = 'streets';

  constructor(settings: GameSettings, handlers: UiHandlers) {
    this.settings = { ...settings };
    this.handlers = handlers;

    this.renderKeyBindingsTable();
    this.syncOptionsInputs();
    this.bindButtons();
    this.setPhase('menu');
  }

  private renderKeyBindingsTable(): void {
    const container = document.getElementById('options-controls-list')!;
    const categories: Array<
      | 'Deplasare și Planare'
      | 'Luptă Freeflow'
      | 'Gadgeturi și Stealth'
      | 'Batmobil (Planșa Străzi)'
      | 'Sistem și Cameră'
    > = [
      'Deplasare și Planare',
      'Luptă Freeflow',
      'Gadgeturi și Stealth',
      'Batmobil (Planșa Străzi)',
      'Sistem și Cameră',
    ];

    container.innerHTML = categories
      .map((cat) => {
        const items = KEY_BINDINGS.filter((k) => k.category === cat);
        const rows = items
          .map(
            (item) => `
          <div class="key-row">
            <div class="key-action">
              <div class="key-action-title">${item.action}</div>
              <div class="key-action-desc">${item.description}</div>
            </div>
            <div class="key-badges">
              ${item.keyboard.map((k) => `<kbd class="kbd">${k}</kbd>`).join('<span class="kbd-sep">/</span>')}
            </div>
            <div class="key-gamepad">${item.gamepad}</div>
          </div>`
          )
          .join('');
        return `
        <div class="key-group">
          <h4 class="key-group-title">${cat}</h4>
          ${rows}
        </div>`;
      })
      .join('');
  }

  private bindButtons(): void {
    // Main Menu Map & Mode Buttons
    document.getElementById('btn-start-streets')!.addEventListener('click', () => {
      this.lastMode = 'campaign';
      this.lastMap = 'streets';
      this.handlers.onStartGame('campaign', 'streets');
    });
    document.getElementById('btn-start-rooftops')!.addEventListener('click', () => {
      this.lastMode = 'campaign';
      this.lastMap = 'rooftops';
      this.handlers.onStartGame('campaign', 'rooftops');
    });
    document.getElementById('btn-start-arena')!.addEventListener('click', () => {
      this.lastMode = 'arena';
      this.lastMap = 'rooftops';
      this.handlers.onStartGame('arena', 'rooftops');
    });
    document.getElementById('btn-menu-options')!.addEventListener('click', () => {
      this.openOptions('menu', 'controls');
    });

    // Pause Menu
    document.getElementById('btn-resume')!.addEventListener('click', () => this.handlers.onResumeGame());
    document.getElementById('btn-pause-options')!.addEventListener('click', () => {
      this.openOptions('paused', 'controls');
    });
    document.getElementById('btn-pause-restart')!.addEventListener('click', () => {
      this.handlers.onStartGame(this.lastMode, this.lastMap);
    });
    document.getElementById('btn-pause-menu')!.addEventListener('click', () => this.handlers.onReturnToMenu());

    // End Screen
    document.getElementById('btn-end-retry')!.addEventListener('click', () => {
      this.handlers.onStartGame(this.lastMode, this.lastMap);
    });
    document.getElementById('btn-end-menu')!.addEventListener('click', () => this.handlers.onReturnToMenu());

    // Options tabs
    document.getElementById('tab-btn-controls')!.addEventListener('click', () => this.switchOptionsTab('controls'));
    document.getElementById('tab-btn-settings')!.addEventListener('click', () => this.switchOptionsTab('settings'));
    document.getElementById('btn-options-close')!.addEventListener('click', () => this.closeOptions());
    document.getElementById('btn-options-reset')!.addEventListener('click', () => {
      this.settings = { ...DEFAULT_SETTINGS };
      saveSettings(this.settings);
      this.syncOptionsInputs();
      this.handlers.onSettingsChanged(this.settings);
    });

    // HUD Quick Options
    document.getElementById('btn-hud-options')!.addEventListener('click', () => {
      if (this.currentPhase === 'playing') {
        this.handlers.onPauseGame();
        this.openOptions('paused', 'controls');
      }
    });

    this.pointerBannerEl.addEventListener('click', () => {
      this.handlers.onRequestPointerLock();
    });

    // Settings controls
    const masterVol = document.getElementById('opt-master-vol') as HTMLInputElement;
    const musicVol = document.getElementById('opt-music-vol') as HTMLInputElement;
    const sens = document.getElementById('opt-mouse-sens') as HTMLInputElement;
    const fov = document.getElementById('opt-fov') as HTMLInputElement;
    const invertY = document.getElementById('opt-invert-y') as HTMLInputElement;
    const showHints = document.getElementById('opt-show-hints') as HTMLInputElement;
    const quality = document.getElementById('opt-quality') as HTMLSelectElement;

    const update = () => {
      this.settings = {
        masterVolume: Number(masterVol.value) / 100,
        musicVolume: Number(musicVol.value) / 100,
        mouseSensitivity: Number(sens.value) / 100,
        fov: Number(fov.value),
        invertY: invertY.checked,
        showKeyHints: showHints.checked,
        graphicsQuality: quality.value as GraphicsQuality,
      };
      this.updateSettingValueLabels();
      saveSettings(this.settings);
      this.handlers.onSettingsChanged(this.settings);
    };

    [masterVol, musicVol, sens, fov, invertY, showHints, quality].forEach((el) => {
      el.addEventListener('input', update);
      el.addEventListener('change', update);
    });
  }

  private syncOptionsInputs(): void {
    (document.getElementById('opt-master-vol') as HTMLInputElement).value = String(Math.round(this.settings.masterVolume * 100));
    (document.getElementById('opt-music-vol') as HTMLInputElement).value = String(Math.round(this.settings.musicVolume * 100));
    (document.getElementById('opt-mouse-sens') as HTMLInputElement).value = String(Math.round(this.settings.mouseSensitivity * 100));
    (document.getElementById('opt-fov') as HTMLInputElement).value = String(this.settings.fov);
    (document.getElementById('opt-invert-y') as HTMLInputElement).checked = this.settings.invertY;
    (document.getElementById('opt-show-hints') as HTMLInputElement).checked = this.settings.showKeyHints;
    (document.getElementById('opt-quality') as HTMLSelectElement).value = this.settings.graphicsQuality;
    this.updateSettingValueLabels();
  }

  private updateSettingValueLabels(): void {
    document.getElementById('val-master-vol')!.textContent = `${Math.round(this.settings.masterVolume * 100)}%`;
    document.getElementById('val-music-vol')!.textContent = `${Math.round(this.settings.musicVolume * 100)}%`;
    document.getElementById('val-mouse-sens')!.textContent = `${this.settings.mouseSensitivity.toFixed(2)}x`;
    document.getElementById('val-fov')!.textContent = `${this.settings.fov}°`;
    this.keyHintsBarEl.classList.toggle('hidden', !this.settings.showKeyHints);
  }

  public openOptions(returnTo: 'menu' | 'paused', initialTab: 'controls' | 'settings' = 'controls'): void {
    this.optionsReturnPhase = returnTo;
    this.mainMenuEl.classList.add('hidden');
    this.pauseMenuEl.classList.add('hidden');
    this.optionsModalEl.classList.remove('hidden');
    this.switchOptionsTab(initialTab);
  }

  private switchOptionsTab(tab: 'controls' | 'settings'): void {
    document.getElementById('tab-btn-controls')!.classList.toggle('active', tab === 'controls');
    document.getElementById('tab-btn-settings')!.classList.toggle('active', tab === 'settings');
    document.getElementById('tab-panel-controls')!.classList.toggle('hidden', tab !== 'controls');
    document.getElementById('tab-panel-settings')!.classList.toggle('hidden', tab !== 'settings');
  }

  private closeOptions(): void {
    this.optionsModalEl.classList.add('hidden');
    if (this.optionsReturnPhase === 'menu') {
      this.mainMenuEl.classList.remove('hidden');
    } else {
      this.pauseMenuEl.classList.remove('hidden');
    }
  }

  public setPhase(
    phase: GamePhase,
    summary?: { score: number; maxCombo: number; mode: GameMode; map: GameMap; wave: number }
  ): void {
    this.currentPhase = phase;
    this.mainMenuEl.classList.toggle('hidden', phase !== 'menu');
    this.pauseMenuEl.classList.toggle('hidden', phase !== 'paused');
    this.hudEl.classList.toggle('hidden', phase !== 'playing');
    this.endScreenEl.classList.toggle('hidden', phase !== 'victory' && phase !== 'defeat');
    this.optionsModalEl.classList.add('hidden');

    if (phase !== 'playing') {
      this.detectiveOverlayEl.classList.add('hidden');
    }

    if ((phase === 'victory' || phase === 'defeat') && summary) {
      this.endTitleEl.textContent = phase === 'victory' ? 'GOTHAM ESTE SALVAT!' : 'CAVALERUL A CĂZUT';
      this.endTitleEl.className = `end-title ${phase}`;
      this.endSubtitleEl.textContent =
        phase === 'victory'
          ? summary.map === 'streets'
            ? 'Ai eliberat străzile din Gotham cu Batmobilul și l-ai învins pe Titan Venom!'
            : 'Ai neutralizat dispozitivele și l-ai învins pe Titan Venom.'
          : summary.mode === 'arena'
            ? `Ai rezistat până la Valul ${summary.wave} în Arena Freeflow.`
            : 'Gotham încă are nevoie de tine. Ridică-te și reia misiunea!';
      this.endScoreEl.textContent = summary.score.toLocaleString('ro-RO');
      this.endComboEl.textContent = `x${summary.maxCombo}`;
    }
  }

  public updateHud(hud: HudSnapshot): void {
    const hpPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
    this.hpFillEl.style.width = `${hpPct}%`;
    this.hpFillEl.classList.toggle('low', hpPct < 30);
    this.hpTextEl.textContent = `${hud.health} / ${hud.maxHealth}`;
    this.scoreEl.textContent = hud.score.toLocaleString('ro-RO');

    if (hud.combo > 0) {
      this.comboWrapEl.classList.remove('hidden');
      this.comboValueEl.textContent = `x${hud.combo}`;
      this.comboValueEl.classList.toggle('freeflow', hud.combo >= 5);
      this.comboBarEl.style.width = `${hud.comboTimer * 100}%`;
    } else {
      this.comboWrapEl.classList.add('hidden');
    }

    this.takedownFillEl.style.width = `${hud.takedownProgress * 100}%`;
    this.takedownFillEl.classList.toggle('ready', hud.takedownReady);
    this.takedownLabelEl.textContent = hud.takedownReady ? '[R] SPECIAL TAKEDOWN GATA!' : 'SPECIAL TAKEDOWN';

    this.objTitleEl.textContent = hud.objectiveTitle;
    this.objSubEl.textContent = hud.objectiveSub;

    this.detectiveOverlayEl.classList.toggle('hidden', !hud.detectiveVision);
    this.slotDetectiveEl.classList.toggle('active', hud.detectiveVision);
    this.slotBatarangEl.classList.toggle('cooling', hud.batarangCooldown > 0.01);
    this.slotSmokeEl.classList.toggle('cooling', hud.smokeCooldown > 0.01);
    this.slotGrappleEl.classList.toggle('ready-glow', Boolean(hud.grappleTarget));
    this.slotBatmobileEl.classList.toggle('hidden', !hud.hasBatmobile);
    this.slotBatmobileEl.classList.toggle('ready-glow', hud.hasBatmobile && Boolean(hud.batmobilePrompt));

    // Toggle between On-Foot Gadgets and Batmobile Dashboard!
    this.gadgetsOnFootEl.classList.toggle('hidden', hud.inBatmobile);
    this.batmobileHudEl.classList.toggle('hidden', !hud.inBatmobile);

    if (hud.inBatmobile) {
      this.batSpeedEl.textContent = String(hud.batmobileSpeedKmh);
      this.batBoostFillEl.style.width = `${Math.round(hud.batmobileBoost * 100)}%`;
      this.batEmpStatusEl.textContent = hud.batmobileEmpCooldown > 0.05 ? 'REÎNCĂRCARE EMP...' : '[CLICK STÂNGA] TUN EMP GATA';
      this.batEmpStatusEl.classList.toggle('cooling', hud.batmobileEmpCooldown > 0.05);
    }

    // Batmobile summon/enter prompt when on foot
    if (hud.batmobilePrompt && !hud.inBatmobile) {
      this.batPromptEl.classList.remove('hidden');
      this.batPromptEl.textContent = hud.batmobilePrompt;
    } else {
      this.batPromptEl.classList.add('hidden');
    }

    const statusText = hud.inBatmobile
      ? 'LA VOLANUL BATMOBILULUI'
      : hud.inSmoke
        ? 'ASCUNS ÎN FUM'
        : hud.isGliding
          ? 'PLANARE CU PELERINA'
          : hud.isGrappling
            ? 'GRAPPLE ACTIV'
            : hud.isCrouching
              ? 'MOD STEALTH'
              : '';
    this.statusBadgeEl.textContent = statusText;
    this.statusBadgeEl.classList.toggle('hidden', !statusText);

    if (hud.grappleTarget) {
      this.grappleReticleEl.classList.remove('hidden');
      this.grappleReticleEl.style.left = `${hud.grappleTarget.screenX}px`;
      this.grappleReticleEl.style.top = `${hud.grappleTarget.screenY}px`;
      this.grappleLabelEl.textContent = `[E] ${hud.grappleTarget.label} (${hud.grappleTarget.distance}m)`;
    } else {
      this.grappleReticleEl.classList.add('hidden');
    }

    this.counterBannerEl.classList.toggle('hidden', !hud.counterPrompt);

    if (hud.disarmPrompt) {
      this.contextPromptEl.classList.remove('hidden');
      this.contextPromptEl.textContent = `[R] DEZAMORSEAZĂ: ${hud.disarmPrompt.name}`;
    } else if (hud.silentTakedownTarget) {
      this.contextPromptEl.classList.remove('hidden');
      this.contextPromptEl.textContent = '[CLICK STÂNGA] SILENT TAKEDOWN';
    } else {
      this.contextPromptEl.classList.add('hidden');
    }

    if (hud.boss) {
      this.bossBarWrapEl.classList.remove('hidden');
      this.bossNameEl.textContent = hud.boss.enraged ? `${hud.boss.name} (FURIE VENOM!)` : hud.boss.name;
      this.bossFillEl.style.width = `${Math.max(0, (hud.boss.health / hud.boss.maxHealth) * 100)}%`;
      this.bossFillEl.classList.toggle('enraged', hud.boss.enraged);
    } else {
      this.bossBarWrapEl.classList.add('hidden');
    }

    // Dynamic bottom key hints bar (adapts between Batmobile & On-Foot!)
    if (hud.inBatmobile) {
      this.keyHintsBarEl.innerHTML = `
        <span><kbd class="kbd sm">WASD</kbd> Condus</span>
        <span><kbd class="kbd sm">SHIFT</kbd> Nitro Boost</span>
        <span><kbd class="kbd sm">SPACE</kbd> Drift</span>
        <span><kbd class="kbd sm">LMB</kbd> Tun EMP</span>
        <span><kbd class="kbd sm">G</kbd> Coboară</span>
        <span><kbd class="kbd sm">SPACE+G</kbd> Eject Launch</span>
        <span><kbd class="kbd sm">V</kbd> Detective</span>
        <span><kbd class="kbd sm">ESC</kbd> Opțiuni</span>`;
    } else {
      this.keyHintsBarEl.innerHTML = `
        <span><kbd class="kbd sm">WASD</kbd> Mișcare</span>
        <span><kbd class="kbd sm">SPACE</kbd> Salt/Planare</span>
        <span><kbd class="kbd sm">E</kbd> Grapple</span>
        ${hud.hasBatmobile ? '<span><kbd class="kbd sm">G</kbd> Batmobil</span>' : ''}
        <span><kbd class="kbd sm">LMB</kbd> Atac</span>
        <span><kbd class="kbd sm">RMB</kbd> Contraatac</span>
        <span><kbd class="kbd sm">R</kbd> Takedown</span>
        <span><kbd class="kbd sm">Q</kbd> Batarang</span>
        <span><kbd class="kbd sm">F</kbd> Fum</span>
        <span><kbd class="kbd sm">V</kbd> Detective</span>
        <span><kbd class="kbd sm">ESC</kbd> Opțiuni</span>`;
    }

    this.alertsEl.innerHTML = hud.alerts.map((a) => `<div class="hud-alert">${a}</div>`).join('');
    this.pointerBannerEl.classList.toggle('hidden', hud.pointerLocked);
  }
}
