import { GameSettings, KeyBindingInfo } from './types';

const STORAGE_KEY = 'dark_knight_gotham_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.75,
  musicVolume: 0.55,
  mouseSensitivity: 1.0,
  invertY: false,
  graphicsQuality: 'high',
  showKeyHints: true,
  fov: 68,
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      masterVolume: clamp(parsed.masterVolume ?? DEFAULT_SETTINGS.masterVolume, 0, 1),
      musicVolume: clamp(parsed.musicVolume ?? DEFAULT_SETTINGS.musicVolume, 0, 1),
      mouseSensitivity: clamp(parsed.mouseSensitivity ?? DEFAULT_SETTINGS.mouseSensitivity, 0.3, 2.5),
      invertY: Boolean(parsed.invertY ?? DEFAULT_SETTINGS.invertY),
      graphicsQuality: (['high', 'medium', 'low'].includes(parsed.graphicsQuality ?? '')
        ? parsed.graphicsQuality
        : DEFAULT_SETTINGS.graphicsQuality) as GameSettings['graphicsQuality'],
      showKeyHints: parsed.showKeyHints ?? DEFAULT_SETTINGS.showKeyHints,
      fov: clamp(parsed.fov ?? DEFAULT_SETTINGS.fov, 55, 85),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const KEY_BINDINGS: KeyBindingInfo[] = [
  // Deplasare și Planare
  {
    category: 'Deplasare și Planare',
    action: 'Mișcare (Înainte / Înapoi / Stânga / Dreapta)',
    keyboard: ['W', 'A', 'S', 'D'],
    gamepad: 'Stick Stâng',
    description: 'Deplasare pe acoperișuri și în luptă',
  },
  {
    category: 'Deplasare și Planare',
    action: 'Sprint / Alergare rapidă',
    keyboard: ['Shift'],
    gamepad: 'L3 / A (ținere)',
    description: 'Crește viteza de alergare pe acoperișuri',
  },
  {
    category: 'Deplasare și Planare',
    action: 'Salt / Planare cu pelerina (în aer)',
    keyboard: ['Space'],
    gamepad: 'A / Cross',
    description: 'Apasă pentru salt; apasă și ține în aer pentru a plana cu pelerina',
  },
  {
    category: 'Deplasare și Planare',
    action: 'Grapple Gun (Cârlig de agățare)',
    keyboard: ['E'],
    gamepad: 'RB / R1',
    description: 'Te trage rapid pe gargui și margini înalte; ține Space la final pentru boost',
  },
  {
    category: 'Deplasare și Planare',
    action: 'Furișare / Mod Stealth',
    keyboard: ['C', 'Ctrl'],
    gamepad: 'RT / R2',
    description: 'Mișcare silențioasă în spatele inamicilor pentru Silent Takedown',
  },
  {
    category: 'Deplasare și Planare',
    action: 'Esquivă / Rostogolire (Evade)',
    keyboard: ['Alt', 'Dublu Space'],
    gamepad: 'Dublu A',
    description: 'Evită atacurile grele și undele de șoc ale Boss-ului fără a pierde combo-ul',
  },

  // Luptă Freeflow
  {
    category: 'Luptă Freeflow',
    action: 'Atac Freeflow (Strike) / Silent Takedown',
    keyboard: ['Click Stânga', 'J'],
    gamepad: 'X / Square',
    description: 'Sare fluid spre inamicul țintit și leagă lovituri în combo',
  },
  {
    category: 'Luptă Freeflow',
    action: 'Contraatac (Counter)',
    keyboard: ['Click Dreapta', 'K'],
    gamepad: 'Y / Triangle',
    description: 'Apasă când apare fulgerul albastru deasupra inamicului pentru parry',
  },
  {
    category: 'Luptă Freeflow',
    action: 'Special Combo Takedown / Dezamorsare',
    keyboard: ['R', 'Click Mijloc'],
    gamepad: 'B / Circle',
    description: 'Lovitură finală devastatoare la Combo x5+ (și interacțiune cu obiectivele)',
  },

  // Gadgeturi și Stealth
  {
    category: 'Gadgeturi și Stealth',
    action: 'Batarang',
    keyboard: ['Q'],
    gamepad: 'LT / L2',
    description: 'Aruncă Batarang — amețește inamici, sparge garda și oprește șarja Boss-ului',
  },
  {
    category: 'Gadgeturi și Stealth',
    action: 'Bombă Fumigenă (Smoke Pellet)',
    keyboard: ['F'],
    gamepad: 'LB / L1',
    description: 'Creează un nor dens de fum care orbește inamicii și rupe linia vizuală',
  },
  {
    category: 'Gadgeturi și Stealth',
    action: 'Detective Vision (Viziune Tactică)',
    keyboard: ['V', 'Tab'],
    gamepad: 'D-Pad Sus',
    description: 'Evidențiază inamicii prin pereți, punctele Grapple și obiectivele',
  },

  // Batmobil (Planșa Străzi)
  {
    category: 'Batmobil (Planșa Străzi)',
    action: 'Urcă / Coboară sau Cheamă Batmobilul',
    keyboard: ['G'],
    gamepad: 'D-Pad Jos / LB+RB',
    description: 'Urcă când ești lângă el, coboară când conduci, sau cheamă-l automat la tine pe stradă',
  },
  {
    category: 'Batmobil (Planșa Străzi)',
    action: 'Condus Batmobil (Accelerație / Frână / Viraj)',
    keyboard: ['W', 'A', 'S', 'D'],
    gamepad: 'Stick Stâng / RT+LT',
    description: 'Condu pe bulevardele din Gotham; șocul electric neletal aruncă inamicii din drum',
  },
  {
    category: 'Batmobil (Planșa Străzi)',
    action: 'Afterburner / Nitro Boost',
    keyboard: ['Shift'],
    gamepad: 'A / Cross',
    description: 'Activează turbina cu flacără albastră pentru viteză maximă și sărituri pe rampe',
  },
  {
    category: 'Batmobil (Planșa Străzi)',
    action: 'Frână de mână / Drift (în Batmobil)',
    keyboard: ['Space'],
    gamepad: 'B / Circle',
    description: 'Viraje strânse și drift rapid pe asfaltul umed din Gotham',
  },
  {
    category: 'Batmobil (Planșa Străzi)',
    action: 'Tun Immobilizer EMP (în Batmobil)',
    keyboard: ['Click Stânga', 'J'],
    gamepad: 'X / RB',
    description: 'Trage proiectile EMP care distrug baricadele blindate și amețesc inamicii / Boss-ul',
  },

  // Sistem și Cameră
  {
    category: 'Sistem și Cameră',
    action: 'Control Cameră',
    keyboard: ['Mouse', 'Săgeți'],
    gamepad: 'Stick Drept',
    description: 'Click în joc pentru blocare mouse (Pointer Lock) și rotire fluidă 360°',
  },
  {
    category: 'Sistem și Cameră',
    action: 'Pauză / Meniu & Opțiuni',
    keyboard: ['Esc', 'P'],
    gamepad: 'Start / Options',
    description: 'Deschide meniul de pauză, setările și lista de taste',
  },
];
