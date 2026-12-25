import * as THREE from 'three';
import { BuildingBox, DisruptorObjective, GraphicsQuality, GrapplePoint } from './types';
import {
  createBatSignalTexture,
  createBuildingFacadeTexture,
  createClockFaceTexture,
  createNeonSignTexture,
  createRooftopTexture,
} from './textures';

export class GothamWorld {
  public readonly group = new THREE.Group();
  public readonly buildings: BuildingBox[] = [];
  public readonly grapplePoints: GrapplePoint[] = [];
  public readonly disruptors: DisruptorObjective[] = [];

  private rainPoints!: THREE.Points;
  private rainPositions!: Float32Array;
  private rainCount = 2600;
  private batSignalBeam!: THREE.Mesh;
  private batSignalDisc!: THREE.Mesh;
  private moonLight!: THREE.DirectionalLight;
  private ambientLight!: THREE.HemisphereLight;
  private lightningLight!: THREE.DirectionalLight;
  private lightningTimer = 7;
  private lightningFlash = 0;

  private normalFogColor = new THREE.Color('#09101d');
  private detectiveFogColor = new THREE.Color('#04152c');
  private normalBgColor = new THREE.Color('#060b14');
  private detectiveBgColor = new THREE.Color('#020c1d');
  private scene: THREE.Scene;

  private grappleGlowMeshes: THREE.Mesh[] = [];
  private beacons: THREE.Mesh[] = [];
  private time = 0;

  constructor(scene: THREE.Scene, quality: GraphicsQuality) {
    this.scene = scene;
    scene.add(this.group);
    scene.background = this.normalBgColor.clone();
    scene.fog = new THREE.FogExp2(this.normalFogColor.getHex(), 0.0115);

    this.setupLights();
    this.buildSkyAndBatSignal();
    this.buildPlayableDistrict();
    this.buildBackgroundSkyline();
    this.buildRain(quality);
  }

  private setupLights(): void {
    this.ambientLight = new THREE.HemisphereLight('#4f74a8', '#111622', 0.85);
    this.scene.add(this.ambientLight);

    this.moonLight = new THREE.DirectionalLight('#9cc2ff', 1.45);
    this.moonLight.position.set(45, 78, 30);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.set(2048, 2048);
    this.moonLight.shadow.camera.near = 10;
    this.moonLight.shadow.camera.far = 200;
    const d = 65;
    this.moonLight.shadow.camera.left = -d;
    this.moonLight.shadow.camera.right = d;
    this.moonLight.shadow.camera.top = d;
    this.moonLight.shadow.camera.bottom = -d;
    this.moonLight.shadow.bias = -0.0005;
    this.scene.add(this.moonLight);

    // Subtle warm city underglow from streets below
    const cityUnderLight = new THREE.PointLight('#ff8440', 2.4, 140, 1.4);
    cityUnderLight.position.set(0, -8, 0);
    this.group.add(cityUnderLight);

    // Occasional storm lightning flash
    this.lightningLight = new THREE.DirectionalLight('#d8ecff', 0);
    this.lightningLight.position.set(-40, 90, -50);
    this.scene.add(this.lightningLight);
  }

  private buildSkyAndBatSignal(): void {
    // Full moon glowing through Gotham mist
    const moonGeo = new THREE.SphereGeometry(12, 24, 24);
    const moonMat = new THREE.MeshBasicMaterial({ color: '#dbe8ff', fog: false });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(95, 118, -145);
    this.group.add(moon);

    // Bat-Signal projected on dark storm clouds
    const batTex = createBatSignalTexture();
    const discGeo = new THREE.PlaneGeometry(54, 54);
    const discMat = new THREE.MeshBasicMaterial({
      map: batTex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.batSignalDisc = new THREE.Mesh(discGeo, discMat);
    this.batSignalDisc.position.set(-42, 92, -125);
    this.batSignalDisc.lookAt(0, 14, 0);
    this.group.add(this.batSignalDisc);

    // Volumetric spotlight beam rising from the Clock Tower roof toward Bat-Signal
    const beamGeo = new THREE.CylinderGeometry(18, 1.4, 130, 20, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffeaa8',
      transparent: true,
      opacity: 0.085,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.batSignalBeam = new THREE.Mesh(beamGeo, beamMat);
    this.batSignalBeam.position.set(-21, 56, -77);
    this.batSignalBeam.rotation.x = -0.68;
    this.batSignalBeam.rotation.z = 0.28;
    this.group.add(this.batSignalBeam);
  }

  private buildPlayableDistrict(): void {
    const roofTex = createRooftopTexture();
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: 0.42,
      metalness: 0.25,
      color: '#aeb9cc',
    });

    const playableSpecs: Array<BuildingBox & { tint: string; neon?: { text: string; color: string; side: 'N' | 'S' | 'E' | 'W' } }> = [
      {
        id: 'wayne_plaza',
        name: 'Wayne Tower Plaza',
        x: 0,
        z: 0,
        width: 34,
        depth: 34,
        height: 10,
        isPlayable: true,
        hasParapet: true,
        tint: '#9fd0ff',
      },
      {
        id: 'clock_tower',
        name: 'Turnul cu Ceas Gotham',
        x: 0,
        z: -32,
        width: 24,
        depth: 18,
        height: 18,
        isPlayable: true,
        hasParapet: true,
        tint: '#ffd891',
      },
      {
        id: 'ace_east',
        name: 'Ace Chemicals Est',
        x: 33,
        z: -4,
        width: 22,
        depth: 26,
        height: 13.5,
        isPlayable: true,
        hasParapet: true,
        tint: '#7ef7b2',
        neon: { text: 'ACE CHEMICALS', color: '#39ff88', side: 'W' },
      },
      {
        id: 'monarch_west',
        name: 'Monarch Theatre Vest',
        x: -33,
        z: -5,
        width: 22,
        depth: 26,
        height: 14.5,
        isPlayable: true,
        hasParapet: true,
        tint: '#ffad70',
        neon: { text: 'MONARCH THEATRE', color: '#ff4d6d', side: 'E' },
      },
      {
        id: 'iceberg_se',
        name: 'Iceberg Lounge',
        x: 21,
        z: 28,
        width: 20,
        depth: 16,
        height: 12,
        isPlayable: true,
        hasParapet: true,
        tint: '#8be8ff',
        neon: { text: 'ICEBERG LOUNGE', color: '#38d9ff', side: 'N' },
      },
      {
        id: 'lookout_sw',
        name: 'Turnul de Veghe Sud-Vest',
        x: -20,
        z: 27,
        width: 16,
        depth: 14,
        height: 16,
        isPlayable: true,
        hasParapet: true,
        tint: '#ffd28e',
      },
      // Skybridge connecting Wayne Plaza <-> Ace Chemicals
      {
        id: 'bridge_east',
        name: 'Pasarela Est',
        x: 19.5,
        z: -2,
        width: 6,
        depth: 5.5,
        height: 10.3,
        isPlayable: true,
        hasParapet: false,
        tint: '#8aa4c8',
      },
      // Skybridge connecting Wayne Plaza <-> Monarch Theatre
      {
        id: 'bridge_west',
        name: 'Pasarela Vest',
        x: -19.5,
        z: -2,
        width: 6,
        depth: 5.5,
        height: 10.3,
        isPlayable: true,
        hasParapet: false,
        tint: '#8aa4c8',
      },
      // High spire pedestal behind clock tower
      {
        id: 'clock_spire',
        name: 'Vârful Turnului cu Ceas',
        x: 0,
        z: -39,
        width: 9,
        depth: 7,
        height: 26.5,
        isPlayable: true,
        hasParapet: true,
        tint: '#ffe1a6',
      },
    ];

    playableSpecs.forEach((b, idx) => {
      this.buildings.push(b);
      const baseBottom = -35;
      const totalH = b.height - baseBottom;
      const facadeTex = createBuildingFacadeTexture(b.tint, '#141a26', idx + 1);
      facadeTex.repeat.set(Math.max(1, Math.round(b.width / 12)), Math.max(2, Math.round(totalH / 16)));

      const wallMat = new THREE.MeshStandardMaterial({
        map: facadeTex,
        roughness: 0.72,
        metalness: 0.18,
      });

      const bodyGeo = new THREE.BoxGeometry(b.width, totalH, b.depth);
      const materials = [wallMat, wallMat, roofMat, wallMat, wallMat, wallMat];
      const mesh = new THREE.Mesh(bodyGeo, materials);
      mesh.position.set(b.x, baseBottom + totalH / 2, b.z);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      this.group.add(mesh);

      if (b.hasParapet) {
        this.addGothicParapetAndProps(b);
      }

      if (b.neon) {
        this.addNeonSign(b, b.neon.text, b.neon.color, b.neon.side);
      }
    });

    // Special Wayne Plaza central helipad / Bat emblem floor ring
    this.addWaynePlazaDetails();

    // Giant glowing Clock Face on Clock Tower facing south toward Wayne Plaza
    const clockTex = createClockFaceTexture();
    const clockMesh = new THREE.Mesh(
      new THREE.CircleGeometry(4.4, 32),
      new THREE.MeshBasicMaterial({ map: clockTex })
    );
    clockMesh.position.set(0, 22.2, -35.42);
    this.group.add(clockMesh);

    const clockLight = new THREE.PointLight('#ffca6a', 3.2, 34, 1.5);
    clockLight.position.set(0, 22.5, -33.2);
    this.group.add(clockLight);

    // Add strategic Gargoyle / Ledge Grapple Points across all rooftops
    this.registerGrapplePoints();

    // Add 3 Tactical Disruptor Objectives for Campaign Mode
    this.createDisruptors();
  }

  private addWaynePlazaDetails(): void {
    const ringGeo = new THREE.RingGeometry(6.8, 7.5, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#3b82f6',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 10.04, 0);
    this.group.add(ring);

    // 4 Corner Floodlights on Wayne Plaza
    const corners = [
      [-14, -14],
      [14, -14],
      [-14, 14],
      [14, 14],
    ];
    const poleMat = new THREE.MeshStandardMaterial({ color: '#242c3b', metalness: 0.7, roughness: 0.3 });
    const lampMat = new THREE.MeshBasicMaterial({ color: '#cbe3ff' });

    for (const [cx, cz] of corners) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 4.2, 8), poleMat);
      pole.position.set(cx, 12.1, cz);
      pole.castShadow = true;
      this.group.add(pole);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.3, 0.45), lampMat);
      lamp.position.set(cx, 14.1, cz);
      lamp.lookAt(0, 10, 0);
      this.group.add(lamp);
    }

    const plazaLight = new THREE.PointLight('#6aa8ff', 2.6, 48, 1.5);
    plazaLight.position.set(0, 16, 0);
    this.group.add(plazaLight);
  }

  private addGothicParapetAndProps(b: BuildingBox): void {
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#232b3a',
      roughness: 0.6,
      metalness: 0.35,
    });
    const h = 0.65;
    const t = 0.45;
    const y = b.height + h / 2;

    // 4 low roof edge ledges (low enough to jump/vault over easily)
    const edges: Array<[number, number, number, number]> = [
      [b.x, b.z - b.depth / 2 + t / 2, b.width, t],
      [b.x, b.z + b.depth / 2 - t / 2, b.width, t],
      [b.x - b.width / 2 + t / 2, b.z, t, b.depth],
      [b.x + b.width / 2 - t / 2, b.z, t, b.depth],
    ];
    for (const [ex, ez, ew, ed] of edges) {
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(ew, h, ed), trimMat);
      ledge.position.set(ex, y, ez);
      ledge.receiveShadow = true;
      ledge.castShadow = true;
      this.group.add(ledge);
    }

    // Corner Gothic stone pillars
    const pillarGeo = new THREE.BoxGeometry(1.1, 1.9, 1.1);
    const sx = b.width / 2 - 0.55;
    const sz = b.depth / 2 - 0.55;
    for (const dx of [-sx, sx]) {
      for (const dz of [-sz, sz]) {
        const pillar = new THREE.Mesh(pillarGeo, trimMat);
        pillar.position.set(b.x + dx, b.height + 0.95, b.z + dz);
        pillar.castShadow = true;
        this.group.add(pillar);
      }
    }

    // Decorative AC units / vents on non-plaza rooftops
    if (b.id !== 'wayne_plaza' && b.width >= 16) {
      const acMat = new THREE.MeshStandardMaterial({ color: '#2b3446', roughness: 0.55, metalness: 0.5 });
      const ac = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, 2.2), acMat);
      ac.position.set(b.x + b.width * 0.25, b.height + 0.8, b.z - b.depth * 0.22);
      ac.castShadow = true;
      ac.receiveShadow = true;
      this.group.add(ac);
    }
  }

  private addNeonSign(b: BuildingBox, text: string, color: string, side: 'N' | 'S' | 'E' | 'W'): void {
    const tex = createNeonSignTexture(text, color);
    const signGeo = new THREE.PlaneGeometry(11.5, 2.9);
    const signMat = new THREE.MeshBasicMaterial({ map: tex });
    const sign = new THREE.Mesh(signGeo, signMat);

    const frameMat = new THREE.MeshStandardMaterial({ color: '#141923', metalness: 0.7, roughness: 0.4 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(12, 3.2, 0.45), frameMat);

    const holder = new THREE.Group();
    sign.position.z = 0.25;
    holder.add(frame, sign);

    const y = b.height + 2.4;
    if (side === 'W') {
      holder.position.set(b.x - b.width / 2 + 0.6, y, b.z);
      holder.rotation.y = -Math.PI / 2;
    } else if (side === 'E') {
      holder.position.set(b.x + b.width / 2 - 0.6, y, b.z);
      holder.rotation.y = Math.PI / 2;
    } else if (side === 'N') {
      holder.position.set(b.x, y, b.z - b.depth / 2 + 0.6);
      holder.rotation.y = Math.PI;
    } else {
      holder.position.set(b.x, y, b.z + b.depth / 2 - 0.6);
    }

    const glow = new THREE.PointLight(color, 3.0, 26, 1.6);
    glow.position.set(0, 0, 2.5);
    holder.add(glow);

    this.group.add(holder);
  }

  private registerGrapplePoints(): void {
    const specs: Array<{ id: string; buildingId: string; label: string; pos: [number, number, number]; land: [number, number, number] }> = [
      // Clock Tower perches
      { id: 'gp_clock_l', buildingId: 'clock_tower', label: 'Gargui Turnul cu Ceas', pos: [-8, 18.9, -23.3], land: [-7, 18, -25.5] },
      { id: 'gp_clock_r', buildingId: 'clock_tower', label: 'Gargui Turnul cu Ceas', pos: [8, 18.9, -23.3], land: [7, 18, -25.5] },
      { id: 'gp_spire', buildingId: 'clock_spire', label: 'Vârful Turnului', pos: [0, 27.3, -35.6], land: [0, 26.5, -38.5] },
      // Ace Chemicals
      { id: 'gp_ace_w', buildingId: 'ace_east', label: 'Margine Ace Chemicals', pos: [22.4, 14.3, -8], land: [25, 13.5, -8] },
      { id: 'gp_ace_s', buildingId: 'ace_east', label: 'Gargui Ace Chemicals', pos: [28, 14.3, 8.6], land: [28, 13.5, 5.5] },
      // Monarch Theatre
      { id: 'gp_mon_e', buildingId: 'monarch_west', label: 'Margine Monarch Theatre', pos: [-22.4, 15.3, -9], land: [-25, 14.5, -9] },
      { id: 'gp_mon_s', buildingId: 'monarch_west', label: 'Gargui Monarch Theatre', pos: [-28, 15.3, 7.6], land: [-28, 14.5, 4.5] },
      // Iceberg Lounge
      { id: 'gp_ice_n', buildingId: 'iceberg_se', label: 'Acoperiș Iceberg Lounge', pos: [17, 12.8, 20.4], land: [18, 12, 23] },
      // Lookout SW
      { id: 'gp_look_n', buildingId: 'lookout_sw', label: 'Turnul de Veghe', pos: [-16, 16.9, 20.4], land: [-18, 16, 23.5] },
      // Wayne Plaza ledges (for quick return)
      { id: 'gp_wayne_n', buildingId: 'wayne_plaza', label: 'Wayne Plaza Nord', pos: [0, 10.9, -16.5], land: [0, 10, -13] },
      { id: 'gp_wayne_s', buildingId: 'wayne_plaza', label: 'Wayne Plaza Sud', pos: [0, 10.9, 16.5], land: [0, 10, 13] },
      { id: 'gp_wayne_e', buildingId: 'wayne_plaza', label: 'Wayne Plaza Est', pos: [16.5, 10.9, 5], land: [13, 10, 5] },
      { id: 'gp_wayne_w', buildingId: 'wayne_plaza', label: 'Wayne Plaza Vest', pos: [-16.5, 10.9, 5], land: [-13, 10, 5] },
    ];

    const gargoyleMat = new THREE.MeshStandardMaterial({
      color: '#30394b',
      roughness: 0.55,
      metalness: 0.4,
    });

    for (const s of specs) {
      // Sculpted stylized stone gargoyle perch
      const gGroup = new THREE.Group();
      gGroup.position.set(s.pos[0], s.pos[1], s.pos[2]);

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 1.3), gargoyleMat);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 0.9), gargoyleMat);
      wingL.position.set(-0.62, 0.35, -0.1);
      wingL.rotation.z = 0.38;
      const wingR = wingL.clone();
      wingR.position.x = 0.62;
      wingR.rotation.z = -0.38;

      const glowMarker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.68,
        })
      );
      glowMarker.position.y = 0.95;
      this.grappleGlowMeshes.push(glowMarker);

      gGroup.add(base, wingL, wingR, glowMarker);
      this.group.add(gGroup);

      this.grapplePoints.push({
        id: s.id,
        buildingId: s.buildingId,
        label: s.label,
        position: new THREE.Vector3(...s.pos),
        landingPosition: new THREE.Vector3(...s.land),
        mesh: gGroup,
      });
    }
  }

  private createDisruptors(): void {
    const locations: Array<{ id: string; name: string; pos: [number, number, number] }> = [
      { id: 'dis_ace', name: 'Disruptor Chimic — Ace Chemicals', pos: [34, 13.5, -5] },
      { id: 'dis_monarch', name: 'Emițător Bruiaj — Monarch Theatre', pos: [-34, 14.5, -5] },
      { id: 'dis_iceberg', name: 'Bombă Sonoră — Iceberg Lounge', pos: [22, 12.0, 29] },
    ];

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#1f2633',
      roughness: 0.35,
      metalness: 0.75,
    });

    for (const loc of locations) {
      const grp = new THREE.Group();
      grp.position.set(loc.pos[0], loc.pos[1], loc.pos[2]);

      const crate = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 1.5, 8), bodyMat);
      crate.position.y = 0.75;
      crate.castShadow = true;
      grp.add(crate);

      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 12, 12),
        new THREE.MeshBasicMaterial({ color: '#ff3b3b' })
      );
      core.name = 'core';
      core.position.y = 1.68;
      grp.add(core);

      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(1.7, 2.0, 32),
        new THREE.MeshBasicMaterial({
          color: '#ff4444',
          transparent: true,
          opacity: 0.7,
          side: THREE.DoubleSide,
        })
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.08;
      grp.add(ringMesh);

      const beaconLight = new THREE.PointLight('#ff3b3b', 4.5, 18, 1.6);
      beaconLight.position.y = 2.4;
      grp.add(beaconLight);

      // Tall vertical holographic beacon beam (easily spotted from rooftops)
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.32, 18, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#ff3b3b',
          transparent: true,
          opacity: 0.25,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      beam.name = 'beam';
      beam.position.y = 9.5;
      grp.add(beam);

      this.group.add(grp);

      this.disruptors.push({
        id: loc.id,
        name: loc.name,
        position: new THREE.Vector3(...loc.pos),
        radius: 3.1,
        disarmed: false,
        progress: 0,
        mesh: grp,
        beaconLight,
        ringMesh,
      });
    }
  }

  public resetDisruptors(visible: boolean): void {
    for (const d of this.disruptors) {
      d.disarmed = false;
      d.progress = 0;
      d.mesh.visible = visible;
      d.beaconLight.color.set('#ff3b3b');
      d.beaconLight.intensity = visible ? 4.5 : 0;
      (d.ringMesh.material as THREE.MeshBasicMaterial).color.set('#ff4444');
      const core = d.mesh.getObjectByName('core') as THREE.Mesh | undefined;
      if (core) (core.material as THREE.MeshBasicMaterial).color.set('#ff3b3b');
      const beam = d.mesh.getObjectByName('beam') as THREE.Mesh | undefined;
      if (beam) {
        beam.visible = visible;
        (beam.material as THREE.MeshBasicMaterial).color.set('#ff3b3b');
      }
    }
  }

  public markDisruptorDisarmed(d: DisruptorObjective): void {
    d.disarmed = true;
    d.progress = 1;
    d.beaconLight.color.set('#22c55e');
    d.beaconLight.intensity = 2.0;
    (d.ringMesh.material as THREE.MeshBasicMaterial).color.set('#22c55e');
    const core = d.mesh.getObjectByName('core') as THREE.Mesh | undefined;
    if (core) (core.material as THREE.MeshBasicMaterial).color.set('#22c55e');
    const beam = d.mesh.getObjectByName('beam') as THREE.Mesh | undefined;
    if (beam) beam.visible = false;
  }

  private buildBackgroundSkyline(): void {
    const tints = ['#ffd792', '#82c5ff', '#ff9b70', '#8ef2c4'];
    const sharedMats = tints.map((tint, i) => {
      const tex = createBuildingFacadeTexture(tint, '#0d121d', 50 + i);
      tex.repeat.set(2, 5);
      return new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.85,
        metalness: 0.12,
      });
    });

    const spireMat = new THREE.MeshStandardMaterial({ color: '#141a26', roughness: 0.7 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff2e44' });

    const ringCount = 46;
    for (let i = 0; i < ringCount; i++) {
      const angle = (i / ringCount) * Math.PI * 2 + (i % 2) * 0.05;
      const dist = 78 + (i % 5) * 18 + Math.sin(i * 3.7) * 9;
      const w = 14 + (i % 4) * 5;
      const d = 14 + ((i + 2) % 4) * 5;
      const h = 55 + ((i * 19) % 75);

      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      const bMesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        sharedMats[i % sharedMats.length]
      );
      bMesh.position.set(x, h / 2 - 42, z);
      this.group.add(bMesh);

      // Gothic spire + red aircraft beacon on taller skyscrapers
      if (i % 3 === 0) {
        const spireH = 14 + (i % 3) * 6;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(w * 0.24, spireH, 4), spireMat);
        spire.position.set(x, h - 42 + spireH / 2, z);
        this.group.add(spire);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.6, 6, 6), beaconMat);
        beacon.position.set(x, h - 42 + spireH + 0.5, z);
        this.group.add(beacon);
        this.beacons.push(beacon);
      }
    }

    // Deep Gotham dark street canyon mist plane below
    const abyss = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 460),
      new THREE.MeshBasicMaterial({ color: '#040811' })
    );
    abyss.rotation.x = -Math.PI / 2;
    abyss.position.y = -32;
    this.group.add(abyss);
  }

  private buildRain(quality: GraphicsQuality): void {
    this.rainCount = quality === 'high' ? 2800 : quality === 'medium' ? 1400 : 500;
    const geo = new THREE.BufferGeometry();
    this.rainPositions = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.rainPositions[i * 3 + 1] = Math.random() * 48;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));

    const mat = new THREE.PointsMaterial({
      color: '#a8c8f0',
      size: 0.24,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(geo, mat);
    this.group.add(this.rainPoints);
  }

  public setQuality(quality: GraphicsQuality): void {
    this.group.remove(this.rainPoints);
    this.rainPoints.geometry.dispose();
    (this.rainPoints.material as THREE.Material).dispose();
    this.buildRain(quality);

    this.moonLight.castShadow = quality !== 'low';
  }

  /**
   * Returns highest walkable rooftop surface beneath (x, z) that is <= currentY + stepUp.
   * Returns null if over the city abyss.
   */
  public getGroundHeight(x: number, z: number, currentY: number, stepUp = 1.15): number | null {
    let best: number | null = null;
    for (const b of this.buildings) {
      if (!b.isPlayable) continue;
      const halfW = b.width / 2;
      const halfD = b.depth / 2;
      if (x >= b.x - halfW && x <= b.x + halfW && z >= b.z - halfD && z <= b.z + halfD) {
        if (b.height <= currentY + stepUp) {
          if (best === null || b.height > best) {
            best = b.height;
          }
        }
      }
    }
    return best;
  }

  /**
   * Resolves horizontal wall collisions against higher buildings so you can't clip into skyscraper walls.
   */
  public resolveWallCollisions(pos: THREE.Vector3, radius: number): void {
    for (const b of this.buildings) {
      if (!b.isPlayable) continue;
      // Only collide horizontally if player's feet are significantly below this building's roof
      if (pos.y >= b.height - 0.9) continue;

      const minX = b.x - b.width / 2 - radius;
      const maxX = b.x + b.width / 2 + radius;
      const minZ = b.z - b.depth / 2 - radius;
      const maxZ = b.z + b.depth / 2 + radius;

      if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
        const dl = Math.abs(pos.x - minX);
        const dr = Math.abs(maxX - pos.x);
        const dt = Math.abs(pos.z - minZ);
        const db = Math.abs(maxZ - pos.z);
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) pos.x = minX;
        else if (m === dr) pos.x = maxX;
        else if (m === dt) pos.z = minZ;
        else pos.z = maxZ;
      }
    }
  }

  /**
   * Finds the most intuitive grapple point in front of the camera within range.
   */
  public findBestGrapplePoint(
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    cameraForward: THREE.Vector3
  ): GrapplePoint | null {
    let best: GrapplePoint | null = null;
    let bestScore = -Infinity;

    for (const gp of this.grapplePoints) {
      const toGp = gp.position.clone().sub(playerPos);
      const dist = toGp.length();
      if (dist < 4.5 || dist > 46) continue;

      const camDirToGp = gp.position.clone().sub(cameraPos).normalize();
      const align = camDirToGp.dot(cameraForward);
      if (align < 0.62) continue;

      // Prefer points slightly above or across gaps, well-aligned with camera reticle
      const heightBonus = gp.position.y > playerPos.y + 1.0 ? 0.35 : 0;
      const score = align * 2.2 - dist * 0.02 + heightBonus;
      if (score > bestScore) {
        bestScore = score;
        best = gp;
      }
    }
    return best;
  }

  public getNearestSafeRooftop(pos: THREE.Vector3): THREE.Vector3 {
    let best = new THREE.Vector3(0, 10.2, 8);
    let bestDist = Infinity;
    for (const gp of this.grapplePoints) {
      const d = gp.landingPosition.distanceToSquared(pos);
      if (d < bestDist) {
        bestDist = d;
        best = gp.landingPosition.clone();
      }
    }
    return best;
  }

  public update(dt: number, focusPos: THREE.Vector3, detectiveVision: boolean, onThunder?: () => void): void {
    this.time += dt;

    // Smoothly shift atmosphere for Detective Vision
    const targetFog = detectiveVision ? this.detectiveFogColor : this.normalFogColor;
    const targetBg = detectiveVision ? this.detectiveBgColor : this.normalBgColor;
    (this.scene.fog as THREE.FogExp2).color.lerp(targetFog, Math.min(1, dt * 7));
    (this.scene.background as THREE.Color).lerp(targetBg, Math.min(1, dt * 7));
    this.ambientLight.color.lerp(new THREE.Color(detectiveVision ? '#1e6fff' : '#4f74a8'), Math.min(1, dt * 6));
    this.moonLight.intensity = THREE.MathUtils.lerp(this.moonLight.intensity, detectiveVision ? 0.7 : 1.45, Math.min(1, dt * 6));

    // Gentle Bat-Signal shimmer
    this.batSignalDisc.rotation.z = Math.sin(this.time * 0.35) * 0.05;
    (this.batSignalBeam.material as THREE.MeshBasicMaterial).opacity = 0.075 + Math.sin(this.time * 1.4) * 0.015;

    // Animate grapple markers
    for (let i = 0; i < this.grappleGlowMeshes.length; i++) {
      const m = this.grappleGlowMeshes[i];
      m.rotation.y += dt * 2.2;
      m.position.y = 0.95 + Math.sin(this.time * 3 + i) * 0.14;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = detectiveVision ? 0.98 : 0.48;
      mat.color.set(detectiveVision ? '#00f0ff' : '#38bdf8');
      m.scale.setScalar(detectiveVision ? 1.45 : 1.0);
    }

    // Blink skyscraper aviation beacons
    const blink = Math.sin(this.time * 3.1) > 0.35;
    for (const b of this.beacons) {
      b.visible = blink;
    }

    // Pulse disruptor rings
    for (const d of this.disruptors) {
      if (!d.mesh.visible || d.disarmed) continue;
      const s = 1 + Math.sin(this.time * 5.2) * 0.12;
      d.ringMesh.scale.setScalar(s);
    }

    // Storm lightning flash every 12..22 seconds
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 13 + Math.random() * 12;
      this.lightningFlash = 1.0;
      onThunder?.();
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
      this.lightningLight.intensity = this.lightningFlash * (this.lightningFlash > 0.55 ? 4.5 : 1.5);
    } else {
      this.lightningLight.intensity = 0;
    }

    // Update falling rain centered around player/camera focus
    const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const fallSpeed = 34 * dt;
    const windX = 4.2 * dt;
    for (let i = 0; i < this.rainCount; i++) {
      const ix = i * 3;
      arr[ix] += windX;
      arr[ix + 1] -= fallSpeed;

      if (arr[ix + 1] < focusPos.y - 14) {
        arr[ix] = focusPos.x + (Math.random() - 0.5) * 86;
        arr[ix + 1] = focusPos.y + 24 + Math.random() * 16;
        arr[ix + 2] = focusPos.z + (Math.random() - 0.5) * 86;
      }
    }
    posAttr.needsUpdate = true;
  }
}
