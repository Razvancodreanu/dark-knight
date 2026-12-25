import * as THREE from 'three';

export type GameMode = 'campaign' | 'arena';
export type GamePhase = 'menu' | 'playing' | 'paused' | 'victory' | 'defeat';
export type GraphicsQuality = 'high' | 'medium' | 'low';

export interface GameSettings {
  masterVolume: number;       // 0..1
  musicVolume: number;        // 0..1
  mouseSensitivity: number;   // 0.3..2.5
  invertY: boolean;
  graphicsQuality: GraphicsQuality;
  showKeyHints: boolean;
  fov: number;                // 55..85
}

export interface KeyBindingInfo {
  category: 'Deplasare și Planare' | 'Luptă Freeflow' | 'Gadgeturi și Stealth' | 'Sistem și Cameră';
  action: string;
  keyboard: string[];
  gamepad: string;
  description: string;
}

export interface BuildingBox {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number; // Top surface Y (base is at Y = -30)
  isPlayable: boolean;
  hasParapet?: boolean;
}

export interface GrapplePoint {
  id: string;
  position: THREE.Vector3;
  landingPosition: THREE.Vector3;
  buildingId: string;
  label: string;
  mesh?: THREE.Object3D;
}

export interface DisruptorObjective {
  id: string;
  name: string;
  position: THREE.Vector3;
  radius: number;
  disarmed: boolean;
  progress: number; // 0..1
  mesh: THREE.Group;
  beaconLight: THREE.PointLight;
  ringMesh: THREE.Mesh;
}

export interface SmokeCloud {
  position: THREE.Vector3;
  radius: number;
  life: number;
  maxLife: number;
  group: THREE.Group;
}

export interface BatarangProjectile {
  mesh: THREE.Group;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  targetEnemyId: string | null;
  life: number;
  active: boolean;
}

export interface FloatingFX {
  mesh: THREE.Object3D;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  scaleRate: number;
  fadeMesh?: THREE.Mesh;
}

export type EnemyType = 'thug' | 'armored' | 'sniper' | 'boss';
export type EnemyState = 'patrol' | 'suspicious' | 'combat' | 'windup' | 'attacking' | 'stunned' | 'downed' | 'boss_charge' | 'boss_slam';

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  combo: number;
  maxCombo: number;
  comboTimer: number; // 0..1
  score: number;
  takedownReady: boolean;
  takedownProgress: number; // 0..1
  detectiveVision: boolean;
  isGliding: boolean;
  isCrouching: boolean;
  isGrappling: boolean;
  inSmoke: boolean;
  batarangCooldown: number; // 0..1 (0 = ready)
  smokeCooldown: number;    // 0..1 (0 = ready)
  grappleTarget: {
    screenX: number;
    screenY: number;
    label: string;
    distance: number;
  } | null;
  counterPrompt: boolean;
  silentTakedownTarget: boolean;
  disarmPrompt: {
    name: string;
    progress: number;
  } | null;
  objectiveTitle: string;
  objectiveSub: string;
  enemiesRemaining: number;
  waveNumber: number;
  boss: {
    name: string;
    health: number;
    maxHealth: number;
    enraged: boolean;
  } | null;
  alerts: string[];
  combatMusicIntensity: number;
  pointerLocked: boolean;
  mode: GameMode;
}
