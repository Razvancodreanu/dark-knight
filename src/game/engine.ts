import * as THREE from 'three';
import { GothamAudio } from './audio';
import { Batmobile } from './batmobile';
import { EnemyManager } from './enemies';
import { DarkKnightPlayer } from './player';
import {
  BatarangProjectile,
  EmpProjectile,
  FloatingFX,
  GameMap,
  GameMode,
  GamePhase,
  GameSettings,
  GrapplePoint,
  HudSnapshot,
  SmokeCloud,
} from './types';
import { GothamWorld } from './world';

export interface EngineCallbacks {
  onPhaseChange: (
    phase: GamePhase,
    summary?: { score: number; maxCombo: number; mode: GameMode; map: GameMap; wave: number }
  ) => void;
  onHudUpdate: (hud: HudSnapshot) => void;
}

export class GothamGameEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: GothamWorld;
  private player: DarkKnightPlayer;
  private batmobile: Batmobile;
  private enemies: EnemyManager;
  private audio: GothamAudio;
  private callbacks: EngineCallbacks;
  private settings: GameSettings;

  public phase: GamePhase = 'menu';
  public mode: GameMode = 'campaign';
  public map: GameMap = 'rooftops';
  public inBatmobile = false;

  // Camera orbit state
  private camYaw = 0;
  private camPitch = 0.24;
  private camDistance = 6.8;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private menuOrbitAngle = 0;

  // Combat & gadget state
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private score = 0;
  private takedownCharge = 0;
  private detectiveVision = false;
  private batarangCooldown = 0;
  private smokeCooldown = 0;
  private hitstopTimer = 0;
  private slowMoTimer = 0;

  // Mission / Wave progression
  private bossSpawned = false;
  private waveNumber = 1;
  private waveSpawnDelay = 0;
  private alerts: Array<{ text: string; timer: number }> = [];

  // Active projectiles & FX
  private batarangs: BatarangProjectile[] = [];
  private empShots: EmpProjectile[] = [];
  private smokeClouds: SmokeCloud[] = [];
  private fxList: FloatingFX[] = [];

  // Input state
  private keys = new Set<string>();
  private lastSpaceTap = 0;
  private pointerLocked = false;
  private isMouseDragging = false;
  private prevGamepadButtons: boolean[] = [];

  // Loop
  private rafId = 0;
  private lastTime = 0;
  private hudEmitAccum = 0;
  private currentGrappleCandidate: GrapplePoint | null = null;
  private counterAvailable = false;

  constructor(container: HTMLElement, settings: GameSettings, callbacks: EngineCallbacks) {
    this.settings = { ...settings };
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      settings.fov,
      window.innerWidth / window.innerHeight,
      0.15,
      400
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.graphicsQuality === 'low' ? 1 : 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    container.appendChild(this.renderer.domElement);

    this.audio = new GothamAudio();
    this.audio.applySettings(this.settings);

    this.world = new GothamWorld(this.scene, this.settings.graphicsQuality);
    this.player = new DarkKnightPlayer(this.scene);
    this.batmobile = new Batmobile(this.scene);
    this.enemies = new EnemyManager(this.scene);

    this.bindEvents();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public applySettings(newSettings: GameSettings): void {
    const qualityChanged = newSettings.graphicsQuality !== this.settings.graphicsQuality;
    this.settings = { ...newSettings };
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    this.audio.applySettings(this.settings);

    if (qualityChanged) {
      this.world.setQuality(this.settings.graphicsQuality);
      this.renderer.setPixelRatio(
        Math.min(window.devicePixelRatio, this.settings.graphicsQuality === 'low' ? 1 : 1.75)
      );
      this.renderer.shadowMap.enabled = this.settings.graphicsQuality !== 'low';
    }
  }

  public startGame(mode: GameMode, map: GameMap): void {
    this.audio.unlock();
    this.mode = mode;
    this.map = map;
    this.phase = 'playing';
    this.inBatmobile = false;
    this.clearDynamicEntities();

    this.world.loadMap(map);

    this.player.reset();
    this.player.refs.root.visible = true;
    if (map === 'streets') {
      // Spawn Batman on foot on Gotham Boulevard right next to the parked Batmobile!
      this.player.position.set(-1.6, 0.06, 25);
      this.player.refs.root.position.copy(this.player.position);
      this.batmobile.setActive(true, new THREE.Vector3(3.0, 0.04, 24));
    } else {
      this.player.position.set(0, 10.05, 11);
      this.player.refs.root.position.copy(this.player.position);
      this.batmobile.setActive(false);
    }

    this.camYaw = 0;
    this.camPitch = 0.22;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.score = 0;
    this.takedownCharge = 0;
    this.detectiveVision = false;
    this.batarangCooldown = 0;
    this.smokeCooldown = 0;
    this.bossSpawned = false;
    this.waveNumber = 1;
    this.waveSpawnDelay = 0;
    this.alerts = [];

    this.enemies.clearAll();

    if (mode === 'campaign') {
      this.world.resetDisruptors(true);
      if (map === 'streets') {
        this.spawnStreetCampaignEnemies();
        this.pushAlert('STRĂZILE DIN GOTHAM: Mergi pe jos sau apasă [G] pentru Batmobil! Distruge cele 3 baricade!');
      } else {
        this.spawnRooftopCampaignEnemies();
        this.pushAlert('ACOPERIȘURILE GOTHAM: Dezamorsează cele 3 dispozitive! Folosește [V] Detective Vision și [E] Grapple.');
      }
    } else {
      this.world.resetDisruptors(false);
      this.spawnArenaWave(1);
      this.pushAlert('MOD ARENA — VALUL 1: Supraviețuiește și construiește combo-ul Freeflow!');
    }

    this.callbacks.onPhaseChange('playing');
    this.requestPointerLock();
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.callbacks.onPhaseChange('playing');
    this.requestPointerLock();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.audio.updateBatmobileEngine(false, 0, false);
    this.exitPointerLock();
    this.callbacks.onPhaseChange('paused');
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.inBatmobile = false;
    this.audio.updateBatmobileEngine(false, 0, false);
    this.exitPointerLock();
    this.detectiveVision = false;
    this.callbacks.onPhaseChange('menu');
  }

  public requestPointerLock(): void {
    try {
      const maybePromise = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Ignore pointer lock rejection in sandboxed or unfocused contexts
        });
      }
    } catch {
      // ignore synchronous pointer lock rejections
    }
  }

  private exitPointerLock(): void {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
  }

  private clearDynamicEntities(): void {
    for (const b of this.batarangs) this.scene.remove(b.mesh);
    this.batarangs.length = 0;
    for (const e of this.empShots) this.scene.remove(e.mesh);
    this.empShots.length = 0;
    for (const s of this.smokeClouds) this.scene.remove(s.group);
    this.smokeClouds.length = 0;
    for (const f of this.fxList) this.scene.remove(f.mesh);
    this.fxList.length = 0;
  }

  private spawnRooftopCampaignEnemies(): void {
    this.enemies.spawnEnemy('thug', new THREE.Vector3(-6, 10, -4));
    this.enemies.spawnEnemy('thug', new THREE.Vector3(6, 10, -6));
    this.enemies.spawnEnemy('thug', new THREE.Vector3(31, 13.5, -1));
    this.enemies.spawnEnemy('armored', new THREE.Vector3(36, 13.5, -9));
    this.enemies.spawnEnemy('thug', new THREE.Vector3(-30, 14.5, -1));
    this.enemies.spawnEnemy('armored', new THREE.Vector3(-35, 14.5, -9));
    this.enemies.spawnEnemy('thug', new THREE.Vector3(19, 12, 26));
    this.enemies.spawnEnemy('thug', new THREE.Vector3(25, 12, 31));
    this.enemies.spawnEnemy('sniper', new THREE.Vector3(-18, 16, 25));
    this.enemies.spawnEnemy('sniper', new THREE.Vector3(0, 18, -28));
  }

  private spawnStreetCampaignEnemies(): void {
    // Street patrol near central crossroads
    this.enemies.spawnEnemy('thug', new THREE.Vector3(-6, 0.04, 4));
    this.enemies.spawnEnemy('thug', new THREE.Vector3(7, 0.04, -5));

    // Guards around North Boulevard Barricade
    this.enemies.spawnEnemy('thug', new THREE.Vector3(-5, 0.04, -46));
    this.enemies.spawnEnemy('armored', new THREE.Vector3(5, 0.04, -47));

    // Guards around East Park Row Barricade
    this.enemies.spawnEnemy('thug', new THREE.Vector3(44, 0.04, -5));
    this.enemies.spawnEnemy('armored', new THREE.Vector3(45, 0.04, 5));

    // Guards around West Monarch Barricade
    this.enemies.spawnEnemy('thug', new THREE.Vector3(-44, 0.04, -5));
    this.enemies.spawnEnemy('armored', new THREE.Vector3(-45, 0.04, 5));

    // Rooftop Snipers watching the street (great excuse to Grapple up or blast with Batmobile EMP!)
    this.enemies.spawnEnemy('sniper', new THREE.Vector3(24, 14, -24));
    this.enemies.spawnEnemy('sniper', new THREE.Vector3(-24, 15, -24));
  }

  private spawnArenaWave(wave: number): void {
    const baseY = this.map === 'streets' ? 0.04 : 10;
    const count = 3 + wave * 2;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const dist = 9 + (i % 3) * 2.5;
      const pos = new THREE.Vector3(Math.cos(ang) * dist, baseY, Math.sin(ang) * dist);
      const type = i % 4 === 3 && wave >= 2 ? 'armored' : 'thug';
      this.enemies.spawnEnemy(type, pos, true);
    }
    if (wave % 3 === 0) {
      this.enemies.spawnEnemy('boss', new THREE.Vector3(0, baseY, -11), true);
      this.audio.playBossRoar();
      this.pushAlert(`VALUL ${wave}: TITAN VENOM A INTRAT ÎN ARENĂ!`);
    }
  }

  private pushAlert(text: string): void {
    this.alerts.unshift({ text, timer: 4.5 });
    if (this.alerts.length > 3) this.alerts.pop();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', (e) => {
      if (this.phase === 'playing') e.preventDefault();
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    });
  }

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') {
        e.preventDefault();
        this.pauseGame();
        return;
      } else if (this.phase === 'paused') {
        e.preventDefault();
        this.resumeGame();
        return;
      }
    }

    if (this.phase !== 'playing') return;
    if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();

    const firstPress = !this.keys.has(e.code);
    this.keys.add(e.code);
    if (!firstPress) return;

    // G: Enter / Exit / Summon Batmobile (Streets map)
    if (e.code === 'KeyG') {
      this.handleBatmobileToggleOrSummon();
      return;
    }

    if (e.code === 'KeyV' || e.code === 'Tab') {
      this.toggleDetectiveVision();
      return;
    }

    // Driving-only shortcuts
    if (this.inBatmobile) {
      if (e.code === 'KeyJ') this.fireBatmobileEmp();
      return;
    }

    // On-foot shortcuts
    if (e.code === 'Space') {
      const now = performance.now();
      if (this.player.onGround && now - this.lastSpaceTap < 280) {
        this.performEvade();
      } else if (this.player.onGround) {
        this.player.velocity.y = 11.4;
        this.player.onGround = false;
        this.player.isCrouching = false;
      } else if (!this.player.isGrappling && !this.player.isGliding) {
        this.player.isGliding = true;
        this.audio.playCapeSpread();
      }
      this.lastSpaceTap = now;
    } else if (e.code === 'KeyE') {
      this.tryGrapple();
    } else if (e.code === 'KeyQ') {
      this.throwBatarang();
    } else if (e.code === 'KeyF') {
      this.deploySmokePellet();
    } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
      if (this.player.onGround) {
        this.player.isCrouching = !this.player.isCrouching;
      }
    } else if (e.code === 'AltLeft' || e.code === 'AltRight') {
      e.preventDefault();
      this.performEvade();
    } else if (e.code === 'KeyJ') {
      this.performStrike();
    } else if (e.code === 'KeyK') {
      this.performCounter();
    } else if (e.code === 'KeyR') {
      this.performSpecialOrInteract();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space' && this.player.isGliding) {
      this.player.isGliding = false;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    if (!this.pointerLocked && !this.isMouseDragging) return;

    const sens = 0.0024 * this.settings.mouseSensitivity;
    this.camYaw -= e.movementX * sens;
    const yMul = this.settings.invertY ? -1 : 1;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * sens * yMul, -0.42, 1.05);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    if ((e.target as HTMLElement).closest('button')) return;

    this.audio.unlock();
    if (!this.pointerLocked) {
      this.requestPointerLock();
    }

    if (e.button === 0) {
      this.isMouseDragging = true;
      if (this.inBatmobile) {
        this.fireBatmobileEmp();
      } else {
        this.performStrike();
      }
    } else if (e.button === 2 && !this.inBatmobile) {
      this.performCounter();
    } else if (e.button === 1 && !this.inBatmobile) {
      e.preventDefault();
      this.performSpecialOrInteract();
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.isMouseDragging = false;
  };

  private handleBatmobileToggleOrSummon(): void {
    if (!this.batmobile.isActive()) {
      this.pushAlert('Batmobilul este disponibil pe Planșa „Străzile din Gotham”!');
      return;
    }

    if (this.inBatmobile) {
      // Exit Batmobile cleanly onto the street (or Eject Boost up into Glide if holding Space!)
      this.inBatmobile = false;
      this.audio.updateBatmobileEngine(false, 0, false);
      const exitPos = this.batmobile.getExitPosition();
      this.player.position.copy(exitPos);
      this.player.velocity.set(0, 0, 0);
      this.player.yaw = this.batmobile.yaw;
      this.player.refs.root.visible = true;
      this.player.refs.root.position.copy(this.player.position);

      if (this.keys.has('Space')) {
        // Iconic Arkham Knight Batmobile Eject Launch!
        this.player.position.y += 1.6;
        this.player.velocity.set(-Math.sin(this.batmobile.yaw) * 14, 16.5, -Math.cos(this.batmobile.yaw) * 14);
        this.player.onGround = false;
        this.player.isGliding = true;
        this.audio.playCapeSpread();
        this.pushAlert('EJECT LAUNCH DIN BATMOBIL!');
      } else {
        this.pushAlert('Ai coborât din Batmobil — explorare pe jos.');
      }
      return;
    }

    // On foot: check distance to Batmobile
    const dist = this.player.position.distanceTo(this.batmobile.position);
    if (dist <= 6.2 && this.player.position.y < 3.0) {
      // Enter Batmobile!
      this.inBatmobile = true;
      this.batmobile.isSummoning = false;
      this.player.isGliding = false;
      this.player.isCrouching = false;
      this.player.isGrappling = false;
      this.player.refs.root.visible = false;
      this.camYaw = this.batmobile.yaw;
      this.audio.playBatmobileSummon();
      this.pushAlert('BATMOBIL ACTIVAT! [WASD] Condus • [Shift] Nitro • [Click Stânga] Tun EMP • [G] Coborâre');
    } else if (this.player.position.y > 4.5) {
      this.pushAlert('Coboară la nivelul străzii ca să chemi sau să urci în Batmobil!');
    } else {
      // Remote Summon Batmobile right to Batman!
      this.batmobile.triggerSummon(this.player.position);
      this.audio.playBatmobileSummon();
      this.pushAlert('BATMOBIL CHEMAT! Vine automat spre poziția ta...');
    }
  }

  private fireBatmobileEmp(): void {
    if (this.batmobile.empCooldown > 0) return;
    this.batmobile.empCooldown = 0.65;
    this.audio.playEmpCannon();
    this.addCameraShake(0.24, 0.16);

    const start = this.batmobile.getTurretMuzzleWorldPos();
    const aimDir = this.camera.getWorldDirection(new THREE.Vector3()).normalize();
    aimDir.y = THREE.MathUtils.clamp(aimDir.y, -0.18, 0.35);
    aimDir.normalize();

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#38e8ff' })
    );
    const glow = new THREE.PointLight('#38e8ff', 4.5, 10);
    mesh.add(glow);
    mesh.position.copy(start);
    this.scene.add(mesh);

    this.empShots.push({
      mesh,
      position: start.clone(),
      velocity: aimDir.multiplyScalar(54),
      life: 1.9,
    });
  }

  private toggleDetectiveVision(): void {
    this.detectiveVision = !this.detectiveVision;
    this.audio.playDetectiveToggle(this.detectiveVision);
  }

  private tryGrapple(): void {
    if (this.player.isGrappling || this.inBatmobile) return;
    if (!this.currentGrappleCandidate) return;

    const gp = this.currentGrappleCandidate;
    this.player.startGrapple(gp.position, gp.landingPosition);
    this.audio.playGrapple();
    this.addCameraShake(0.18, 0.12);
  }

  private performEvade(): void {
    const moveDir = this.getMoveInputVector();
    this.player.triggerEvade(moveDir);
    this.audio.playCapeSpread();
  }

  private performStrike(): void {
    if (this.player.isGrappling || this.player.isEvading) return;

    const stealthTarget = this.enemies.findSilentTakedownTarget(this.player.position);
    if (stealthTarget && (this.player.isCrouching || !this.player.onGround || stealthTarget.state === 'patrol')) {
      const dashPos = stealthTarget.position.clone().add(new THREE.Vector3(0, 0, 0.8));
      this.player.triggerAttack(dashPos);
      this.enemies.damageEnemy(stealthTarget, 999, 0, this.player.position, true);
      this.incrementCombo(2, 250);
      this.audio.playTakedown();
      this.spawnImpactSparks(stealthTarget.position.clone().add(new THREE.Vector3(0, 1.3, 0)), '#38bdf8', 14);
      this.addCameraShake(0.22, 0.25);
      this.pushAlert('SILENT TAKEDOWN! (+250)');
      return;
    }

    const aimDir = this.getAimHorizontalDir();
    const target = this.enemies.findBestFreeflowTarget(this.player.position, aimDir, 11.5);

    if (target) {
      const toTarget = target.position.clone().sub(this.player.position).setY(0);
      const dist = toTarget.length();
      const stopPos = dist > 1.7 ? target.position.clone().sub(toTarget.normalize().multiplyScalar(1.55)) : null;
      this.player.triggerAttack(stopPos);

      const damage = 22 + Math.min(this.combo, 12) * 1.4;
      const result = this.enemies.damageEnemy(target, damage, 0.55, this.player.position, false);

      if (result.blockedByArmor) {
        this.audio.playPunch(false, 1);
        this.spawnImpactSparks(target.position.clone().add(new THREE.Vector3(0, 1.3, 0)), '#f59e0b', 10);
        this.pushAlert('ARMURĂ GREA! Folosește [Q] Batarang sau [Click Dreapta] Contraatac!');
      } else {
        this.incrementCombo(1, result.killed ? 150 : 40);
        this.audio.playPunch(result.killed, this.combo);
        this.hitstopTimer = result.killed ? 0.065 : 0.032;
        this.addCameraShake(result.killed ? 0.24 : 0.11, result.killed ? 0.22 : 0.1);
        this.spawnImpactSparks(
          target.position.clone().add(new THREE.Vector3(0, 1.35, 0)),
          result.killed ? '#facc15' : '#60a5fa',
          result.killed ? 16 : 9
        );
        if (result.killed) {
          this.player.health = Math.min(this.player.maxHealth, this.player.health + 6);
        }
      }
    } else {
      this.player.triggerAttack(null);
      this.audio.playPunch(false, 1);
    }
  }

  private performCounter(): void {
    if (this.player.isGrappling) return;
    const attacker = this.enemies.getWindupAttackerNear(this.player.position, 8.2);
    if (attacker) {
      this.player.triggerCounter(attacker.position);
      const dmg = attacker.type === 'boss' ? 42 : 48;
      const res = this.enemies.damageEnemy(attacker, dmg, 1.8, this.player.position, true);
      this.incrementCombo(2, res.killed ? 280 : 120);
      this.audio.playCounter();
      this.hitstopTimer = 0.075;
      this.addCameraShake(0.28, 0.28);
      this.spawnImpactSparks(attacker.position.clone().add(new THREE.Vector3(0, 1.4, 0)), '#38e8ff', 18);
      this.pushAlert(res.killed ? 'CONTRAATAC K.O.! (+280)' : 'CONTRAATAC PERFECT! (+120)');
    } else {
      this.player.triggerCounter();
    }
  }

  private performSpecialOrInteract(): void {
    const activeDis = this.getNearbyDisruptor();
    if (activeDis && !activeDis.disarmed) {
      this.completeDisruptor(activeDis, 'DEZAMORSAT');
      return;
    }

    if (this.takedownCharge < 5) {
      this.pushAlert(`Special Takedown necesită Combo x5 (${Math.floor(this.takedownCharge)}/5)`);
      return;
    }

    const target = this.enemies.findBestFreeflowTarget(this.player.position, this.getAimHorizontalDir(), 12.5);
    if (!target) return;

    this.takedownCharge = 0;
    const dashPos = target.position.clone().add(new THREE.Vector3(0, 0, 1.2));
    this.player.triggerAttack(dashPos);
    this.player.invulnTimer = 0.8;

    const dmg = target.type === 'boss' ? 95 : 999;
    const res = this.enemies.damageEnemy(target, dmg, 2.0, this.player.position, true);
    this.incrementCombo(3, 400);
    this.player.health = Math.min(this.player.maxHealth, this.player.health + 15);
    this.audio.playTakedown();
    this.slowMoTimer = 0.42;
    this.addCameraShake(0.38, 0.42);
    this.spawnImpactSparks(target.position.clone().add(new THREE.Vector3(0, 1.4, 0)), '#facc15', 26);
    this.pushAlert(res.killed ? 'SPECIAL COMBO TAKEDOWN! (+400)' : 'LOVITURĂ DEVASTATOARE PE TITAN! (+400)');
  }

  private completeDisruptor(d: typeof this.world.disruptors[number], verb: string): void {
    this.world.markDisruptorDisarmed(d);
    this.score += 500;
    this.audio.playObjectiveComplete();
    this.spawnImpactSparks(d.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '#22c55e', 24);
    this.addCameraShake(0.28, 0.25);
    this.pushAlert(`${verb}: ${d.name} (+500)`);
    this.checkCampaignProgress();
  }

  private throwBatarang(): void {
    if (this.batarangCooldown > 0) return;
    this.batarangCooldown = 1.65;
    this.audio.playBatarang();

    const aimDir = this.getAimHorizontalDir();
    const target = this.enemies.findBestFreeflowTarget(this.player.position, aimDir, 32);

    const mesh = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.9,
      roughness: 0.2,
      emissive: '#38bdf8',
      emissiveIntensity: 0.5,
    });
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.16), mat);
    wingL.position.x = -0.18;
    wingL.rotation.y = 0.28;
    const wingR = wingL.clone();
    wingR.position.x = 0.18;
    wingR.rotation.y = -0.28;
    mesh.add(wingL, wingR, new THREE.PointLight('#38bdf8', 2.2, 6));

    const startPos = this.player.position.clone().add(new THREE.Vector3(0, 1.45, 0));
    const velocity = target
      ? target.position.clone().add(new THREE.Vector3(0, 1.3, 0)).sub(startPos).normalize().multiplyScalar(32)
      : this.camera.getWorldDirection(new THREE.Vector3()).normalize().multiplyScalar(32);

    mesh.position.copy(startPos);
    this.scene.add(mesh);

    this.batarangs.push({
      mesh,
      position: startPos,
      velocity,
      targetEnemyId: target?.id ?? null,
      life: 1.8,
      active: true,
    });
  }

  private deploySmokePellet(): void {
    if (this.smokeCooldown > 0) return;
    this.smokeCooldown = 9.0;
    this.audio.playSmoke();
    this.addCameraShake(0.2, 0.16);

    const group = new THREE.Group();
    const pos = this.player.position.clone().add(new THREE.Vector3(0, 0.5, 0));
    group.position.copy(pos);

    const puffMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      transparent: true,
      opacity: 0.62,
      roughness: 1,
      depthWrite: false,
    });
    for (let i = 0; i < 12; i++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 + Math.random() * 0.9, 1), puffMat.clone());
      puff.position.set((Math.random() - 0.5) * 3.8, Math.random() * 2.2, (Math.random() - 0.5) * 3.8);
      group.add(puff);
    }

    this.scene.add(group);
    const radius = 6.2;
    this.smokeClouds.push({ position: pos, radius, life: 6.5, maxLife: 6.5, group });

    const blinded = this.enemies.stunBySmoke(pos, radius);
    if (blinded > 0) {
      this.pushAlert(`BOMBĂ FUMIGENĂ! ${blinded} inamici dezorientați.`);
    }
  }

  private incrementCombo(hits: number, basePoints: number): void {
    this.combo += hits;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.comboTimer = 4.2;
    this.takedownCharge = Math.min(5, this.takedownCharge + hits);
    this.score += Math.round(basePoints * (1 + this.combo * 0.15));
  }

  private spawnImpactSparks(pos: THREE.Vector3, color: string, count: number): void {
    const geo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.fxList.push({
        mesh: m,
        fadeMesh: m,
        velocity: new THREE.Vector3((Math.random() - 0.5) * 10, 2.5 + Math.random() * 6, (Math.random() - 0.5) * 10),
        life: 0.38 + Math.random() * 0.25,
        maxLife: 0.6,
        scaleRate: -1.6,
      });
    }
  }

  private addCameraShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  private getAimHorizontalDir(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
  }

  private getMoveInputVector(): THREE.Vector3 {
    const forward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const move = new THREE.Vector3();

    if (this.keys.has('KeyW')) move.add(forward);
    if (this.keys.has('KeyS')) move.sub(forward);
    if (this.keys.has('KeyD')) move.add(right);
    if (this.keys.has('KeyA')) move.sub(right);

    const gp = navigator.getGamepads?.()[0];
    if (gp) {
      if (Math.abs(gp.axes[0]) > 0.18) move.addScaledVector(right, gp.axes[0]);
      if (Math.abs(gp.axes[1]) > 0.18) move.addScaledVector(forward, -gp.axes[1]);
    }
    if (move.lengthSq() > 1) move.normalize();
    return move;
  }

  private pollGamepadAndArrowCamera(dt: number): void {
    const keyTurn = 2.0 * this.settings.mouseSensitivity * dt;
    if (this.keys.has('ArrowLeft')) this.camYaw += keyTurn;
    if (this.keys.has('ArrowRight')) this.camYaw -= keyTurn;
    if (this.keys.has('ArrowUp')) this.camPitch = THREE.MathUtils.clamp(this.camPitch - keyTurn * 0.7, -0.42, 1.05);
    if (this.keys.has('ArrowDown')) this.camPitch = THREE.MathUtils.clamp(this.camPitch + keyTurn * 0.7, -0.42, 1.05);

    const gp = navigator.getGamepads?.()[0];
    if (!gp) return;

    const rx = Math.abs(gp.axes[2]) > 0.18 ? gp.axes[2] : 0;
    const ry = Math.abs(gp.axes[3]) > 0.18 ? gp.axes[3] : 0;
    const yMul = this.settings.invertY ? -1 : 1;
    this.camYaw -= rx * 2.5 * this.settings.mouseSensitivity * dt;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + ry * 1.8 * this.settings.mouseSensitivity * yMul * dt, -0.42, 1.05);

    const pressed = gp.buttons.map((b) => b.pressed);
    const justPressed = (idx: number) => Boolean(pressed[idx] && !this.prevGamepadButtons[idx]);

    if (justPressed(13)) this.handleBatmobileToggleOrSummon(); // D-Pad Down
    if (justPressed(12)) this.toggleDetectiveVision(); // D-Pad Up
    if (justPressed(9)) this.pauseGame(); // Start

    if (this.inBatmobile) {
      if (justPressed(2) || justPressed(5)) this.fireBatmobileEmp();
    } else {
      if (justPressed(0)) {
        if (this.player.onGround) {
          this.player.velocity.y = 11.4;
          this.player.onGround = false;
        } else {
          this.player.isGliding = !this.player.isGliding;
          this.audio.playCapeSpread();
        }
      }
      if (justPressed(2)) this.performStrike();
      if (justPressed(3)) this.performCounter();
      if (justPressed(1)) this.performSpecialOrInteract();
      if (justPressed(5)) this.tryGrapple();
      if (justPressed(4)) this.deploySmokePellet();
      if (justPressed(6)) this.throwBatarang();
      if (justPressed(7)) this.player.isCrouching = !this.player.isCrouching;
    }

    this.prevGamepadButtons = pressed;
  }

  private getNearbyDisruptor() {
    if (this.mode !== 'campaign') return null;
    for (const d of this.world.disruptors) {
      if (d.disarmed) continue;
      if (d.position.distanceTo(this.player.position) <= d.radius) {
        return d;
      }
    }
    return null;
  }

  private checkCampaignProgress(): void {
    if (this.mode !== 'campaign') return;
    const remainingDisruptors = this.world.disruptors.filter((d) => !d.disarmed).length;
    if (remainingDisruptors === 0 && !this.bossSpawned) {
      this.bossSpawned = true;
      const bossY = this.map === 'streets' ? 0.04 : 10;
      const bossZ = this.map === 'streets' ? -10 : -8;
      this.enemies.spawnEnemy('boss', new THREE.Vector3(0, bossY, bossZ), true);
      this.enemies.spawnEnemy('thug', new THREE.Vector3(-8, bossY, bossZ + 2), true);
      this.enemies.spawnEnemy('thug', new THREE.Vector3(8, bossY, bossZ + 2), true);
      this.audio.playBossRoar();
      this.addCameraShake(0.45, 0.5);
      this.pushAlert(
        this.map === 'streets'
          ? 'ALERTĂ MAXIMĂ: TITAN VENOM A BLOCAT INTERSECȚIA CENTRALĂ! Învinge-l!'
          : 'ALERTĂ MAXIMĂ: TITAN VENOM A SOSIT PE WAYNE TOWER PLAZA! Învinge-l!'
      );
    }
  }

  private updateBatmobileStep(dt: number): void {
    if (!this.batmobile.isActive()) return;

    const getSurf = (x: number, z: number) => this.world.getStreetSurface(x, z);
    const resolveCol = (pos: THREE.Vector3, r: number) => this.world.resolveWallCollisions(pos, r);

    if (this.inBatmobile) {
      let throttle = 0;
      if (this.keys.has('KeyW')) throttle += 1;
      if (this.keys.has('KeyS')) throttle -= 1;

      let steer = 0;
      if (this.keys.has('KeyD')) steer += 1;
      if (this.keys.has('KeyA')) steer -= 1;

      const gp = navigator.getGamepads?.()[0];
      if (gp) {
        if (Math.abs(gp.axes[0]) > 0.15) steer = gp.axes[0];
        if (gp.buttons[7]?.value > 0.1) throttle = gp.buttons[7].value;
        if (gp.buttons[6]?.value > 0.1) throttle = -gp.buttons[6].value;
      }

      const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Boolean(gp?.buttons[0]?.pressed);
      const handbrake = this.keys.has('Space') || Boolean(gp?.buttons[1]?.pressed);

      this.batmobile.updateDriving(dt, throttle, steer, boost, handbrake, this.camYaw, getSurf, resolveCol);

      // Keep Batman synced inside cockpit
      this.player.position.copy(this.batmobile.position).add(new THREE.Vector3(0, 0.8, 0));
      this.player.yaw = this.batmobile.yaw;

      // Smoothly align camera slightly behind Batmobile when steering unless user actively moves mouse
      if (Math.abs(this.batmobile.speed) > 4 && !this.isMouseDragging) {
        let diff = this.batmobile.yaw - this.camYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.camYaw += diff * Math.min(1, dt * 2.2);
      }

      this.audio.updateBatmobileEngine(true, Math.min(1, Math.abs(this.batmobile.speed) / 35), this.batmobile.isBoosting);

      // Non-lethal Arkham electric ram against enemies & barricades at speed!
      if (Math.abs(this.batmobile.speed) > 7.5) {
        for (const e of this.enemies.enemies) {
          if (e.state === 'downed') continue;
          if (e.position.distanceTo(this.batmobile.position) < (e.type === 'boss' ? 3.8 : 3.2)) {
            const dmg = e.type === 'boss' ? 35 : 999;
            const res = this.enemies.damageEnemy(e, dmg, 2.2, this.batmobile.position, true);
            this.batmobile.triggerRamFlash();
            this.audio.playElectricRam();
            this.addCameraShake(0.26, 0.2);
            this.spawnImpactSparks(e.position.clone().add(new THREE.Vector3(0, 1.2, 0)), '#38e8ff', 16);
            this.incrementCombo(1, res.killed ? 180 : 90);
            if (e.type === 'boss') {
              // Bounce back lightly on Titan impact
              this.batmobile.speed *= -0.45;
              this.pushAlert('IMPACT ELECTRIC PE TITAN VENOM!');
            }
          }
        }

        // Ramming gang barricades with Nitro destroys them instantly!
        if (this.batmobile.isBoosting || Math.abs(this.batmobile.speed) > 19) {
          for (const d of this.world.disruptors) {
            if (d.disarmed) continue;
            if (d.position.distanceTo(this.batmobile.position) < 4.4) {
              this.batmobile.triggerRamFlash();
              this.completeDisruptor(d, 'BARICADĂ SPULBERATĂ CU BATMOBILUL');
            }
          }
        }
      }
    } else {
      const arrived = this.batmobile.updateAutonomous(dt, getSurf, resolveCol);
      this.audio.updateBatmobileEngine(
        this.batmobile.isSummoning,
        Math.min(1, Math.abs(this.batmobile.speed) / 25),
        false
      );
      if (arrived) {
        this.pushAlert('Batmobilul a sosit! Apasă [G] pentru a urca.');
      }
    }
  }

  private updatePlayerPhysics(dt: number): void {
    const p = this.player;

    if (p.isGrappling) {
      p.grappleProgress += dt * 1.95;
      const t = Math.min(1, p.grappleProgress);
      const ease = 1 - Math.pow(1 - t, 3);
      const targetPos = t < 0.72 ? p.grappleAnchor : p.grappleLanding;
      p.position.lerpVectors(p.grappleStart, targetPos, ease);
      p.position.y += Math.sin(t * Math.PI) * 1.8;
      const dir = p.grappleAnchor.clone().sub(p.grappleStart);
      p.yaw = Math.atan2(-dir.x, -dir.z);

      if (t >= 1) {
        p.isGrappling = false;
        p.position.copy(p.grappleLanding);
        if (this.keys.has('Space')) {
          p.velocity.set(-Math.sin(this.camYaw) * 14, 11.5, -Math.cos(this.camYaw) * 14);
          p.isGliding = true;
          p.onGround = false;
          this.audio.playCapeSpread();
        } else {
          p.velocity.set(0, 0, 0);
          p.onGround = true;
        }
      }
      p.updateVisuals(dt, 14);
      return;
    }

    if (p.dashTarget && p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.position.lerp(p.dashTarget, Math.min(1, dt * 22));
      if (p.dashTimer <= 0) p.dashTarget = null;
    }

    let horizontalSpeed = 0;
    if (p.isEvading) {
      p.evadeTimer -= dt;
      p.velocity.x = p.evadeDir.x * 13.5;
      p.velocity.z = p.evadeDir.z * 13.5;
      horizontalSpeed = 13.5;
      if (p.evadeTimer <= 0) p.isEvading = false;
    } else {
      const move = this.getMoveInputVector();
      const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

      if (p.isGliding) {
        const glideDir = move.lengthSq() > 0.05 ? move : this.getAimHorizontalDir();
        const glideSpeed = 16.5;
        p.velocity.x = THREE.MathUtils.lerp(p.velocity.x, glideDir.x * glideSpeed, Math.min(1, dt * 4.5));
        p.velocity.z = THREE.MathUtils.lerp(p.velocity.z, glideDir.z * glideSpeed, Math.min(1, dt * 4.5));
        p.velocity.y = Math.max(-3.6, p.velocity.y - 6.0 * dt);
        p.yaw = Math.atan2(-p.velocity.x, -p.velocity.z);
        horizontalSpeed = Math.hypot(p.velocity.x, p.velocity.z);
      } else {
        const maxSpeed = p.isCrouching ? 4.4 : sprinting ? 11.4 : 7.8;
        const accel = p.onGround ? 14 : 6.5;
        p.velocity.x = THREE.MathUtils.lerp(p.velocity.x, move.x * maxSpeed, Math.min(1, dt * accel));
        p.velocity.z = THREE.MathUtils.lerp(p.velocity.z, move.z * maxSpeed, Math.min(1, dt * accel));
        horizontalSpeed = Math.hypot(p.velocity.x, p.velocity.z);

        if (move.lengthSq() > 0.04 && !p.isAttacking && !p.isCountering) {
          const targetYaw = Math.atan2(-move.x, -move.z);
          let diff = targetYaw - p.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          p.yaw += diff * Math.min(1, dt * 13);
        }
      }
    }

    if (!p.isGliding) p.velocity.y -= 26.5 * dt;

    p.position.x += p.velocity.x * dt;
    p.position.z += p.velocity.z * dt;
    this.world.resolveWallCollisions(p.position, 0.55);
    p.position.y += p.velocity.y * dt;

    const groundY = this.world.getGroundHeight(p.position.x, p.position.z, p.position.y + 0.65);
    if (groundY !== null && p.position.y <= groundY && p.velocity.y <= 0) {
      p.position.y = groundY;
      p.velocity.y = 0;
      p.onGround = true;
      p.isGliding = false;
    } else if (groundY === null || p.position.y > groundY + 0.25) {
      p.onGround = false;
    }

    if (!this.world.hasStreetFloor && p.position.y < 1.2) {
      const safe = this.world.getNearestSafeRooftop(p.position);
      p.startGrapple(safe.clone().add(new THREE.Vector3(0, 1.5, 0)), safe);
      this.audio.playGrapple();
      this.pushAlert('AUTO-GRAPPLE ACTIVAT! Înapoi pe acoperiș!');
    }

    const nearbyDis = this.getNearbyDisruptor();
    if (nearbyDis && this.keys.has('KeyR')) {
      nearbyDis.progress = Math.min(1, nearbyDis.progress + dt * 1.4);
      if (nearbyDis.progress >= 1) this.performSpecialOrInteract();
    }

    p.updateVisuals(dt, horizontalSpeed);
  }

  private updateProjectilesAndFX(dt: number): void {
    // Batarangs
    for (let i = this.batarangs.length - 1; i >= 0; i--) {
      const b = this.batarangs[i];
      b.life -= dt;
      b.mesh.rotation.y += dt * 26;

      if (b.targetEnemyId) {
        const tgt = this.enemies.enemies.find((e) => e.id === b.targetEnemyId && e.state !== 'downed');
        if (tgt) {
          const desired = tgt.position.clone().add(new THREE.Vector3(0, 1.35, 0)).sub(b.position).normalize().multiplyScalar(32);
          b.velocity.lerp(desired, Math.min(1, dt * 10));
        }
      }

      b.position.addScaledVector(b.velocity, dt);
      b.mesh.position.copy(b.position);

      let hit = false;
      for (const e of this.enemies.enemies) {
        if (e.state === 'downed') continue;
        if (e.position.clone().add(new THREE.Vector3(0, 1.2, 0)).distanceTo(b.position) < (e.type === 'boss' ? 1.8 : 1.15)) {
          const wasBossCharge = e.state === 'boss_charge';
          const res = this.enemies.damageEnemy(e, wasBossCharge ? 55 : 24, wasBossCharge ? 2.6 : 2.8, this.player.position, true);
          this.incrementCombo(1, wasBossCharge ? 220 : 80);
          this.audio.playPunch(true, this.combo);
          this.spawnImpactSparks(b.position, '#38bdf8', 14);
          if (wasBossCharge) this.pushAlert('ȘARJA TITANULUI OPRITĂ CU BATARANG!');
          else if (res.killed) this.pushAlert('BATARANG K.O.! (+80)');
          hit = true;
          break;
        }
      }

      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        this.batarangs.splice(i, 1);
      }
    }

    // Batmobile EMP Cannon shots
    for (let i = this.empShots.length - 1; i >= 0; i--) {
      const s = this.empShots[i];
      s.life -= dt;
      s.position.addScaledVector(s.velocity, dt);
      s.mesh.position.copy(s.position);

      let hit = false;

      // Check barricades / disruptors
      for (const d of this.world.disruptors) {
        if (d.disarmed) continue;
        if (d.position.clone().add(new THREE.Vector3(0, 1.3, 0)).distanceTo(s.position) < 3.6) {
          d.health = (d.health ?? 100) - 55;
          this.spawnImpactSparks(s.position, '#38e8ff', 18);
          this.audio.playElectricRam();
          if (d.health <= 0) {
            this.completeDisruptor(d, 'BARICADĂ DISTRUSĂ CU TUNUL EMP');
          } else {
            this.pushAlert(`LOVITURĂ EMP PE BARICADĂ! Încă un foc pentru distrugere!`);
          }
          hit = true;
          break;
        }
      }

      // Check enemies
      if (!hit) {
        for (const e of this.enemies.enemies) {
          if (e.state === 'downed') continue;
          if (e.position.clone().add(new THREE.Vector3(0, 1.3, 0)).distanceTo(s.position) < (e.type === 'boss' ? 2.4 : 1.7)) {
            const res = this.enemies.damageEnemy(e, e.type === 'boss' ? 50 : 75, 2.5, this.batmobile.position, true);
            this.spawnImpactSparks(s.position, '#38e8ff', 18);
            this.audio.playElectricRam();
            this.incrementCombo(1, res.killed ? 180 : 90);
            hit = true;
            break;
          }
        }
      }

      if (hit || s.life <= 0 || s.position.y < 0) {
        this.scene.remove(s.mesh);
        this.empShots.splice(i, 1);
      }
    }

    // Smoke clouds
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const s = this.smokeClouds[i];
      s.life -= dt;
      const pct = Math.max(0, s.life / s.maxLife);
      s.group.scale.setScalar(1 + (1 - pct) * 0.65);
      s.group.rotation.y += dt * 0.45;
      s.group.children.forEach((c) => {
        ((c as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = pct * 0.62;
      });
      if (s.life <= 0) {
        this.scene.remove(s.group);
        this.smokeClouds.splice(i, 1);
      }
    }

    // Sparks
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const f = this.fxList[i];
      f.life -= dt;
      f.velocity.y -= 14 * dt;
      f.mesh.position.addScaledVector(f.velocity, dt);
      if (f.fadeMesh) {
        (f.fadeMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, f.life / f.maxLife);
      }
      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        this.fxList.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'menu') {
      this.menuOrbitAngle += dt * 0.14;
      const r = 46;
      this.camera.position.set(
        Math.sin(this.menuOrbitAngle) * r,
        28 + Math.sin(this.menuOrbitAngle * 1.7) * 4,
        Math.cos(this.menuOrbitAngle) * r
      );
      this.camera.lookAt(0, 14, -12);
      return;
    }

    const targetFov = this.inBatmobile
      ? this.batmobile.isBoosting
        ? this.settings.fov + 14
        : this.settings.fov + 6
      : this.player.isGliding
        ? this.settings.fov + 11
        : this.player.isGrappling
          ? this.settings.fov + 8
          : this.slowMoTimer > 0
            ? this.settings.fov - 10
            : this.settings.fov;

    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
    this.camera.updateProjectionMatrix();

    const targetDist = this.inBatmobile
      ? this.batmobile.isBoosting
        ? 11.4
        : 9.8
      : this.player.isGliding
        ? 8.2
        : this.player.isCrouching
          ? 5.6
          : 6.7;
    this.camDistance = THREE.MathUtils.lerp(this.camDistance, targetDist, Math.min(1, dt * 6));

    const pivot = this.inBatmobile
      ? this.batmobile.position.clone().add(new THREE.Vector3(0, 2.2, 0))
      : this.player.position.clone().add(new THREE.Vector3(0, 1.75, 0));

    const offsetX = Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDistance;
    const offsetY = Math.sin(this.camPitch) * this.camDistance + (this.inBatmobile ? 1.45 : 0.85);
    const offsetZ = Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDistance;

    const desiredPos = pivot.clone().add(new THREE.Vector3(offsetX, offsetY, offsetZ));
    if (this.world.hasStreetFloor && desiredPos.y < 1.0) desiredPos.y = 1.0;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const s = this.shakeIntensity * (this.shakeTime * 3.5);
      desiredPos.x += (Math.random() - 0.5) * s;
      desiredPos.y += (Math.random() - 0.5) * s;
    }

    this.camera.position.lerp(desiredPos, Math.min(1, dt * 15));
    this.camera.lookAt(pivot);
  }

  private emitHudSnapshot(combatIntensity: number): void {
    let grappleHud: HudSnapshot['grappleTarget'] = null;
    if (!this.inBatmobile && this.currentGrappleCandidate && !this.player.isGrappling) {
      const projected = this.currentGrappleCandidate.position.clone().project(this.camera);
      if (projected.z < 1) {
        grappleHud = {
          screenX: (projected.x * 0.5 + 0.5) * window.innerWidth,
          screenY: (-projected.y * 0.5 + 0.5) * window.innerHeight,
          label: this.currentGrappleCandidate.label,
          distance: Math.round(this.currentGrappleCandidate.position.distanceTo(this.player.position)),
        };
      }
    }

    const living = this.enemies.getLivingEnemies();
    const boss = this.enemies.getBoss();
    const disarmedCount = this.world.disruptors.filter((d) => d.disarmed).length;
    const nearbyDis = this.inBatmobile ? null : this.getNearbyDisruptor();

    let objectiveTitle = '';
    let objectiveSub = '';
    if (this.mode === 'campaign') {
      if (!this.bossSpawned) {
        objectiveTitle =
          this.map === 'streets'
            ? `Distruge baricadele bandelor (${disarmedCount}/3)`
            : `Dezamorsează dispozitivele (${disarmedCount}/3)`;
        objectiveSub =
          this.map === 'streets'
            ? 'Folosește Batmobilul [G] (Tun EMP / Nitro) sau pe jos cu [R]!'
            : 'Urmărește fasciculele roșii sau apasă [V] Detective Vision';
      } else {
        objectiveTitle =
          this.map === 'streets'
            ? 'Învinge-l pe TITAN VENOM în intersecția centrală'
            : 'Învinge-l pe TITAN VENOM pe Wayne Plaza';
        objectiveSub =
          this.map === 'streets'
            ? 'Luptă Freeflow pe jos sau atacă-l cu Tunul EMP din Batmobil!'
            : 'Folosește [Q] Batarang la șarjă și [Click Dreapta] Contraatac!';
      }
    } else {
      objectiveTitle = `Arena Freeflow — Valul ${this.waveNumber}`;
      objectiveSub = `Inamici rămași: ${living.length}`;
    }

    let batmobilePrompt: string | null = null;
    if (this.batmobile.isActive()) {
      if (this.inBatmobile) {
        batmobilePrompt = null;
      } else if (this.batmobile.isSummoning) {
        batmobilePrompt = '🦇 BATMOBILUL VINE SPRE TINE...';
      } else if (this.player.position.y < 3.0) {
        const dist = this.player.position.distanceTo(this.batmobile.position);
        batmobilePrompt =
          dist <= 6.2
            ? '[G] URCĂ ÎN BATMOBIL'
            : `[G] CHEAMĂ BATMOBILUL (${Math.round(dist)}m)`;
      }
    }

    const playerInSmoke = this.smokeClouds.some((s) => s.position.distanceTo(this.player.position) < s.radius);

    this.callbacks.onHudUpdate({
      health: Math.ceil(this.player.health),
      maxHealth: this.player.maxHealth,
      combo: this.combo,
      maxCombo: this.maxCombo,
      comboTimer: Math.min(1, this.comboTimer / 4.2),
      score: this.score,
      takedownReady: this.takedownCharge >= 5,
      takedownProgress: this.takedownCharge / 5,
      detectiveVision: this.detectiveVision,
      isGliding: this.player.isGliding,
      isCrouching: this.player.isCrouching,
      isGrappling: this.player.isGrappling,
      inSmoke: playerInSmoke,
      batarangCooldown: Math.min(1, this.batarangCooldown / 1.65),
      smokeCooldown: Math.min(1, this.smokeCooldown / 9.0),
      grappleTarget: grappleHud,
      counterPrompt: !this.inBatmobile && this.counterAvailable,
      silentTakedownTarget: !this.inBatmobile && Boolean(this.enemies.findSilentTakedownTarget(this.player.position)),
      disarmPrompt: nearbyDis ? { name: nearbyDis.name, progress: nearbyDis.progress } : null,
      hasBatmobile: this.batmobile.isActive(),
      inBatmobile: this.inBatmobile,
      batmobileSpeedKmh: Math.round(Math.abs(this.batmobile.speed) * 4.2),
      batmobileBoost: this.batmobile.boostFuel,
      batmobileEmpCooldown: Math.min(1, this.batmobile.empCooldown / 0.65),
      batmobilePrompt,
      batmobileSummoning: this.batmobile.isSummoning,
      objectiveTitle,
      objectiveSub,
      enemiesRemaining: living.length,
      waveNumber: this.waveNumber,
      boss: boss
        ? { name: boss.name, health: Math.ceil(boss.health), maxHealth: boss.maxHealth, enraged: boss.enraged }
        : null,
      alerts: this.alerts.map((a) => a.text),
      combatMusicIntensity: combatIntensity,
      pointerLocked: this.pointerLocked,
      mode: this.mode,
      map: this.map,
    });
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.phase === 'paused' || this.phase === 'victory' || this.phase === 'defeat') {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.phase === 'menu') {
      this.world.update(rawDt, new THREE.Vector3(0, 14, 0), false);
      this.updateCamera(rawDt);
      this.audio.update(rawDt, 0, false);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    let dt = rawDt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      dt = rawDt * 0.35;
    }

    if (this.batarangCooldown > 0) this.batarangCooldown = Math.max(0, this.batarangCooldown - dt);
    if (this.smokeCooldown > 0) this.smokeCooldown = Math.max(0, this.smokeCooldown - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }
    for (let i = this.alerts.length - 1; i >= 0; i--) {
      this.alerts[i].timer -= rawDt;
      if (this.alerts[i].timer <= 0) this.alerts.splice(i, 1);
    }

    this.pollGamepadAndArrowCamera(dt);

    if (this.inBatmobile) {
      this.updateBatmobileStep(dt);
    } else {
      this.updatePlayerPhysics(dt);
      this.updateBatmobileStep(dt);
    }

    this.updateProjectilesAndFX(dt);

    const playerInSmoke = !this.inBatmobile && this.smokeClouds.some((s) => s.position.distanceTo(this.player.position) < s.radius);
    const enemyStatus = this.enemies.update(
      dt,
      this.player.position,
      this.player.isCrouching,
      playerInSmoke,
      this.detectiveVision,
      this.camera.position,
      this.smokeClouds,
      this.world,
      {
        onPlayerHit: (dmg) => {
          // Batmobile armor absorbs 65% of damage!
          const actualDmg = this.inBatmobile ? Math.ceil(dmg * 0.35) : dmg;
          const took = this.player.takeDamage(actualDmg);
          if (took) {
            if (!this.inBatmobile) {
              this.combo = 0;
              this.comboTimer = 0;
            }
            this.audio.playPlayerHurt();
            this.addCameraShake(0.28, 0.2);
            if (this.player.health <= 0) {
              this.phase = 'defeat';
              this.audio.updateBatmobileEngine(false, 0, false);
              this.exitPointerLock();
              this.callbacks.onPhaseChange('defeat', {
                score: this.score,
                maxCombo: this.maxCombo,
                mode: this.mode,
                map: this.map,
                wave: this.waveNumber,
              });
            }
          }
        },
        onBossRoar: () => this.audio.playBossRoar(),
        onAlertMessage: (msg) => this.pushAlert(msg),
      }
    );
    this.counterAvailable = enemyStatus.counterAvailable;

    if (!this.inBatmobile) {
      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      this.currentGrappleCandidate = this.world.findBestGrapplePoint(
        this.player.position,
        this.camera.position,
        camDir
      );
    } else {
      this.currentGrappleCandidate = null;
    }

    if (this.mode === 'campaign' && this.bossSpawned && !this.enemies.getBoss()) {
      this.score += 1500;
      this.audio.playObjectiveComplete();
      this.audio.updateBatmobileEngine(false, 0, false);
      this.phase = 'victory';
      this.exitPointerLock();
      this.callbacks.onPhaseChange('victory', {
        score: this.score,
        maxCombo: this.maxCombo,
        mode: this.mode,
        map: this.map,
        wave: this.waveNumber,
      });
    } else if (this.mode === 'arena') {
      if (this.enemies.getLivingEnemies().length === 0) {
        this.waveSpawnDelay += dt;
        if (this.waveSpawnDelay > 2.4) {
          this.waveSpawnDelay = 0;
          this.waveNumber++;
          this.player.health = Math.min(this.player.maxHealth, this.player.health + 25);
          this.audio.playObjectiveComplete();
          this.spawnArenaWave(this.waveNumber);
          this.pushAlert(`VALUL ${this.waveNumber} ÎNCEPE! (+25 Armură)`);
        }
      }
    }

    this.world.update(dt, this.player.position, this.detectiveVision, () => this.audio.playThunder());
    this.updateCamera(dt);

    const combatIntensity = enemyStatus.anyInCombat || this.combo > 0 || this.inBatmobile ? 1 : 0;
    this.audio.update(dt, combatIntensity, this.player.isGliding);

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.04) {
      this.emitHudSnapshot(combatIntensity);
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.dispose();
  }
}
