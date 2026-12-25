import * as THREE from 'three';
import {
  BuildingBox,
  DisruptorObjective,
  GameMap,
  GraphicsQuality,
  GrapplePoint,
  StreetRamp,
} from './types';
import {
  createAsphaltRoadTexture,
  createBatSignalTexture,
  createBuildingFacadeTexture,
  createClockFaceTexture,
  createNeonSignTexture,
  createRooftopTexture,
} from './textures';

export class GothamWorld {
  public readonly group = new THREE.Group();
  public readonly mapGroup = new THREE.Group();
  public readonly buildings: BuildingBox[] = [];
  public readonly grapplePoints: GrapplePoint[] = [];
  public readonly disruptors: DisruptorObjective[] = [];
  public readonly ramps: StreetRamp[] = [];
  public currentMap: GameMap = 'rooftops';
  public hasStreetFloor = false;
  public streetBound = 84;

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
    this.group.add(this.mapGroup);
    scene.background = this.normalBgColor.clone();
    scene.fog = new THREE.FogExp2(this.normalFogColor.getHex(), 0.0105);

    this.setupLights();
    this.buildSkyAndBatSignal();
    this.buildBackgroundSkyline();
    this.buildRain(quality);
    this.loadMap('rooftops');
  }

  private setupLights(): void {
    this.ambientLight = new THREE.HemisphereLight('#4f74a8', '#111622', 0.9);
    this.scene.add(this.ambientLight);

    this.moonLight = new THREE.DirectionalLight('#9cc2ff', 1.45);
    this.moonLight.position.set(45, 78, 30);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.set(2048, 2048);
    this.moonLight.shadow.camera.near = 10;
    this.moonLight.shadow.camera.far = 230;
    const d = 88;
    this.moonLight.shadow.camera.left = -d;
    this.moonLight.shadow.camera.right = d;
    this.moonLight.shadow.camera.top = d;
    this.moonLight.shadow.camera.bottom = -d;
    this.moonLight.shadow.bias = -0.0005;
    this.scene.add(this.moonLight);

    const cityUnderLight = new THREE.PointLight('#ff8440', 2.2, 160, 1.4);
    cityUnderLight.position.set(0, 12, 0);
    this.group.add(cityUnderLight);

    this.lightningLight = new THREE.DirectionalLight('#d8ecff', 0);
    this.lightningLight.position.set(-40, 90, -50);
    this.scene.add(this.lightningLight);
  }

  private buildSkyAndBatSignal(): void {
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(12, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#dbe8ff', fog: false })
    );
    moon.position.set(110, 122, -165);
    this.group.add(moon);

    const batTex = createBatSignalTexture();
    this.batSignalDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 58),
      new THREE.MeshBasicMaterial({
        map: batTex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    this.batSignalDisc.position.set(-42, 95, -135);
    this.batSignalDisc.lookAt(0, 14, 0);
    this.group.add(this.batSignalDisc);

    this.batSignalBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(19, 1.4, 138, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ffeaa8',
        transparent: true,
        opacity: 0.085,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.batSignalBeam.position.set(-21, 58, -82);
    this.batSignalBeam.rotation.x = -0.68;
    this.batSignalBeam.rotation.z = 0.28;
    this.group.add(this.batSignalBeam);
  }

  public loadMap(map: GameMap): void {
    this.currentMap = map;
    this.clearMapGroup();

    if (map === 'rooftops') {
      this.hasStreetFloor = false;
      this.buildRooftopsDistrict();
    } else {
      this.hasStreetFloor = true;
      this.buildStreetsDistrict();
    }
  }

  private clearMapGroup(): void {
    while (this.mapGroup.children.length > 0) {
      this.mapGroup.remove(this.mapGroup.children[0]);
    }
    this.buildings.length = 0;
    this.grapplePoints.length = 0;
    this.disruptors.length = 0;
    this.ramps.length = 0;
    this.grappleGlowMeshes.length = 0;
  }

  // =========================================================================
  // MAP 1: GOTHAM ROOFTOPS (Parkour, Glide, Grapple, Rooftop Assault)
  // =========================================================================
  private buildRooftopsDistrict(): void {
    const roofTex = createRooftopTexture();
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: 0.42,
      metalness: 0.25,
      color: '#aeb9cc',
    });

    const playableSpecs: Array<
      BuildingBox & { tint: string; neon?: { text: string; color: string; side: 'N' | 'S' | 'E' | 'W' } }
    > = [
      { id: 'wayne_plaza', name: 'Wayne Tower Plaza', x: 0, z: 0, width: 34, depth: 34, height: 10, isPlayable: true, hasParapet: true, tint: '#9fd0ff' },
      { id: 'clock_tower', name: 'Turnul cu Ceas Gotham', x: 0, z: -32, width: 24, depth: 18, height: 18, isPlayable: true, hasParapet: true, tint: '#ffd891' },
      { id: 'ace_east', name: 'Ace Chemicals Est', x: 33, z: -4, width: 22, depth: 26, height: 13.5, isPlayable: true, hasParapet: true, tint: '#7ef7b2', neon: { text: 'ACE CHEMICALS', color: '#39ff88', side: 'W' } },
      { id: 'monarch_west', name: 'Monarch Theatre Vest', x: -33, z: -5, width: 22, depth: 26, height: 14.5, isPlayable: true, hasParapet: true, tint: '#ffad70', neon: { text: 'MONARCH THEATRE', color: '#ff4d6d', side: 'E' } },
      { id: 'iceberg_se', name: 'Iceberg Lounge', x: 21, z: 28, width: 20, depth: 16, height: 12, isPlayable: true, hasParapet: true, tint: '#8be8ff', neon: { text: 'ICEBERG LOUNGE', color: '#38d9ff', side: 'N' } },
      { id: 'lookout_sw', name: 'Turnul de Veghe Sud-Vest', x: -20, z: 27, width: 16, depth: 14, height: 16, isPlayable: true, hasParapet: true, tint: '#ffd28e' },
      { id: 'bridge_east', name: 'Pasarela Est', x: 19.5, z: -2, width: 6, depth: 5.5, height: 10.3, isPlayable: true, hasParapet: false, tint: '#8aa4c8' },
      { id: 'bridge_west', name: 'Pasarela Vest', x: -19.5, z: -2, width: 6, depth: 5.5, height: 10.3, isPlayable: true, hasParapet: false, tint: '#8aa4c8' },
      { id: 'clock_spire', name: 'Vârful Turnului cu Ceas', x: 0, z: -39, width: 9, depth: 7, height: 26.5, isPlayable: true, hasParapet: true, tint: '#ffe1a6' },
    ];

    playableSpecs.forEach((b, idx) => {
      this.addBuildingMesh(b, -35, roofMat, b.tint, idx + 1, b.neon);
    });

    this.addWaynePlazaDetails();

    // Giant Clock Face
    const clockMesh = new THREE.Mesh(
      new THREE.CircleGeometry(4.4, 32),
      new THREE.MeshBasicMaterial({ map: createClockFaceTexture() })
    );
    clockMesh.position.set(0, 22.2, -35.42);
    this.mapGroup.add(clockMesh);

    const clockLight = new THREE.PointLight('#ffca6a', 3.2, 34, 1.5);
    clockLight.position.set(0, 22.5, -33.2);
    this.mapGroup.add(clockLight);

    this.registerGrappleSpecs([
      { id: 'gp_clock_l', buildingId: 'clock_tower', label: 'Gargui Turnul cu Ceas', pos: [-8, 18.9, -23.3], land: [-7, 18, -25.5] },
      { id: 'gp_clock_r', buildingId: 'clock_tower', label: 'Gargui Turnul cu Ceas', pos: [8, 18.9, -23.3], land: [7, 18, -25.5] },
      { id: 'gp_spire', buildingId: 'clock_spire', label: 'Vârful Turnului', pos: [0, 27.3, -35.6], land: [0, 26.5, -38.5] },
      { id: 'gp_ace_w', buildingId: 'ace_east', label: 'Margine Ace Chemicals', pos: [22.4, 14.3, -8], land: [25, 13.5, -8] },
      { id: 'gp_ace_s', buildingId: 'ace_east', label: 'Gargui Ace Chemicals', pos: [28, 14.3, 8.6], land: [28, 13.5, 5.5] },
      { id: 'gp_mon_e', buildingId: 'monarch_west', label: 'Margine Monarch Theatre', pos: [-22.4, 15.3, -9], land: [-25, 14.5, -9] },
      { id: 'gp_mon_s', buildingId: 'monarch_west', label: 'Gargui Monarch Theatre', pos: [-28, 15.3, 7.6], land: [-28, 14.5, 4.5] },
      { id: 'gp_ice_n', buildingId: 'iceberg_se', label: 'Acoperiș Iceberg Lounge', pos: [17, 12.8, 20.4], land: [18, 12, 23] },
      { id: 'gp_look_n', buildingId: 'lookout_sw', label: 'Turnul de Veghe', pos: [-16, 16.9, 20.4], land: [-18, 16, 23.5] },
      { id: 'gp_wayne_n', buildingId: 'wayne_plaza', label: 'Wayne Plaza Nord', pos: [0, 10.9, -16.5], land: [0, 10, -13] },
      { id: 'gp_wayne_s', buildingId: 'wayne_plaza', label: 'Wayne Plaza Sud', pos: [0, 10.9, 16.5], land: [0, 10, 13] },
      { id: 'gp_wayne_e', buildingId: 'wayne_plaza', label: 'Wayne Plaza Est', pos: [16.5, 10.9, 5], land: [13, 10, 5] },
      { id: 'gp_wayne_w', buildingId: 'wayne_plaza', label: 'Wayne Plaza Vest', pos: [-16.5, 10.9, 5], land: [-13, 10, 5] },
    ]);

    this.createDisruptors([
      { id: 'dis_ace', name: 'Disruptor Chimic — Ace Chemicals', pos: [34, 13.5, -5], isBarricade: false },
      { id: 'dis_monarch', name: 'Emițător Bruiaj — Monarch Theatre', pos: [-34, 14.5, -5], isBarricade: false },
      { id: 'dis_iceberg', name: 'Bombă Sonoră — Iceberg Lounge', pos: [22, 12.0, 29], isBarricade: false },
    ]);
  }

  // =========================================================================
  // MAP 2: GOTHAM STREETS (Walk on Foot + Summon/Drive Batmobile + Rooftop Grapple)
  // =========================================================================
  private buildStreetsDistrict(): void {
    const roofTex = createRooftopTexture();
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: 0.45,
      metalness: 0.22,
      color: '#9aa8bd',
    });

    // Base dark wet Gotham sidewalk/ground plane at y = 0
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#151a24',
      roughness: 0.52,
      metalness: 0.2,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(210, 210), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    this.mapGroup.add(ground);

    // Main North-South Gotham Boulevard (wet asphalt with yellow center lines)
    const roadTexNS = createAsphaltRoadTexture();
    roadTexNS.repeat.set(1, 9);
    const roadMatNS = new THREE.MeshStandardMaterial({
      map: roadTexNS,
      roughness: 0.28,
      metalness: 0.35,
    });
    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(24, 174), roadMatNS);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(0, 0.02, 0);
    roadNS.receiveShadow = true;
    this.mapGroup.add(roadNS);

    // Main East-West Park Row Avenue
    const roadTexEW = createAsphaltRoadTexture();
    roadTexEW.repeat.set(1, 9);
    const roadMatEW = new THREE.MeshStandardMaterial({
      map: roadTexEW,
      roughness: 0.28,
      metalness: 0.35,
    });
    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(24, 174), roadMatEW);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.rotation.z = Math.PI / 2;
    roadEW.position.set(0, 0.03, 0);
    roadEW.receiveShadow = true;
    this.mapGroup.add(roadEW);

    // Outer perimeter ring roads so Batmobile can loop all around the 4 blocks!
    const ringRoadPositions: Array<[number, number, number, number, boolean]> = [
      [0, -68, 160, 16, true],
      [0, 68, 160, 16, true],
      [-68, 0, 16, 152, false],
      [68, 0, 16, 152, false],
    ];
    const ringMat = new THREE.MeshStandardMaterial({ color: '#11161f', roughness: 0.3, metalness: 0.32 });
    for (const [rx, rz, rw, rd] of ringRoadPositions) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), ringMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(rx, 0.015, rz);
      strip.receiveShadow = true;
      this.mapGroup.add(strip);
    }

    // Central Intersection Plaza Ring
    const centerRing = new THREE.Mesh(
      new THREE.RingGeometry(9.2, 10.0, 48),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.3, side: THREE.DoubleSide })
    );
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.set(0, 0.05, 0);
    this.mapGroup.add(centerRing);

    // 4 Walkable/Grappleable Gothic City Blocks framing the main crossroads
    const streetBlocks: Array<
      BuildingBox & { tint: string; neon?: { text: string; color: string; side: 'N' | 'S' | 'E' | 'W' } }
    > = [
      { id: 'block_ne', name: 'GCPD & Wayne Bank', x: 38, z: -38, width: 38, depth: 38, height: 14, isPlayable: true, hasParapet: true, tint: '#8fc8ff', neon: { text: 'GCPD PRECINCT', color: '#38bdf8', side: 'W' } },
      { id: 'block_nw', name: 'Monarch Theatre Block', x: -38, z: -38, width: 38, depth: 38, height: 15, isPlayable: true, hasParapet: true, tint: '#ffad70', neon: { text: 'MONARCH THEATRE', color: '#ff4d6d', side: 'E' } },
      { id: 'block_se', name: 'Ace Chemicals Depot', x: 38, z: 38, width: 38, depth: 38, height: 13, isPlayable: true, hasParapet: true, tint: '#7ef7b2', neon: { text: 'ACE CHEMICALS', color: '#39ff88', side: 'W' } },
      { id: 'block_sw', name: 'Iceberg Lounge District', x: -38, z: 38, width: 38, depth: 38, height: 12.5, isPlayable: true, hasParapet: true, tint: '#8be8ff', neon: { text: 'ICEBERG LOUNGE', color: '#38d9ff', side: 'E' } },
    ];

    streetBlocks.forEach((b, idx) => {
      // Sidewalk plinth around each city block
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(b.width + 6, 0.24, b.depth + 6),
        new THREE.MeshStandardMaterial({ color: '#242c3b', roughness: 0.72 })
      );
      curb.position.set(b.x, 0.12, b.z);
      curb.receiveShadow = true;
      this.mapGroup.add(curb);

      this.addBuildingMesh(b, 0, roofMat, b.tint, 20 + idx, b.neon);
    });

    // Streetlamps lining the main boulevards (warm sodium/amber pools on wet asphalt!)
    this.addStreetLamps();

    // 2 Stunt Jump Ramps on Gotham Boulevard for Batmobile Nitro Jumps!
    this.addStreetRamp({ x: -5, z: -26, width: 5.5, length: 9, height: 2.1, dirZ: -1 });
    this.addStreetRamp({ x: 5, z: 24, width: 5.5, length: 9, height: 2.1, dirZ: 1 });

    // Low perimeter Gothic stone barriers along street edges (x = ±85, z = ±85)
    const wallMat = new THREE.MeshStandardMaterial({ color: '#1b2230', roughness: 0.65, metalness: 0.3 });
    const perims: Array<[number, number, number, number]> = [
      [0, -85, 174, 2.2],
      [0, 85, 174, 2.2],
      [-85, 0, 2.2, 174],
      [85, 0, 2.2, 174],
    ];
    for (const [px, pz, pw, pd] of perims) {
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(pw, 3.2, pd), wallMat);
      barrier.position.set(px, 1.6, pz);
      this.mapGroup.add(barrier);
    }

    // Grapple points so you can leap straight from the street onto any city block rooftop!
    this.registerGrappleSpecs([
      { id: 'sg_ne_w', buildingId: 'block_ne', label: 'Acoperiș GCPD', pos: [19.4, 14.8, -28], land: [22.5, 14, -28] },
      { id: 'sg_ne_s', buildingId: 'block_ne', label: 'Gargui GCPD Sud', pos: [28, 14.8, -19.4], land: [28, 14, -22.5] },
      { id: 'sg_nw_e', buildingId: 'block_nw', label: 'Acoperiș Monarch', pos: [-19.4, 15.8, -28], land: [-22.5, 15, -28] },
      { id: 'sg_nw_s', buildingId: 'block_nw', label: 'Gargui Monarch Sud', pos: [-28, 15.8, -19.4], land: [-28, 15, -22.5] },
      { id: 'sg_se_w', buildingId: 'block_se', label: 'Acoperiș Ace Depot', pos: [19.4, 13.8, 28], land: [22.5, 13, 28] },
      { id: 'sg_sw_e', buildingId: 'block_sw', label: 'Acoperiș Iceberg', pos: [-19.4, 13.3, 28], land: [-22.5, 12.5, 28] },
    ]);

    // 3 Street Gang Barricades / Armored Transporters (destroy via Batmobile EMP / Ram OR disarm on foot with R!)
    this.createDisruptors([
      { id: 'bar_north', name: 'Baricadă Blindată — Bulevardul Nord', pos: [0, 0, -52], isBarricade: true },
      { id: 'bar_east', name: 'Transportor Chimic — Park Row Est', pos: [50, 0, 0], isBarricade: true },
      { id: 'bar_west', name: 'Baricadă Tactică — Monarch Vest', pos: [-50, 0, 0], isBarricade: true },
    ]);
  }

  private addStreetLamps(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1f2735', metalness: 0.7, roughness: 0.35 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe1a6' });
    const coords: Array<[number, number, boolean]> = [
      [-14, -48, true],
      [14, -48, false],
      [-14, -18, true],
      [14, -18, false],
      [-14, 18, true],
      [14, 18, false],
      [-14, 48, true],
      [14, 48, false],
      [-46, -14, true],
      [46, -14, false],
      [-46, 14, true],
      [46, 14, false],
    ];

    for (const [lx, lz, addLight] of coords) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 7.2, 8), poleMat);
      pole.position.set(lx, 3.6, lz);
      this.mapGroup.add(pole);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.45), bulbMat);
      head.position.set(lx, 7.2, lz);
      this.mapGroup.add(head);

      if (addLight) {
        const pt = new THREE.PointLight('#ffb86c', 6.5, 26, 1.5);
        pt.position.set(lx, 6.7, lz);
        this.mapGroup.add(pt);
      }
    }
  }

  private addStreetRamp(ramp: StreetRamp): void {
    this.ramps.push(ramp);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(ramp.length, 0);
    shape.lineTo(ramp.length, ramp.height);
    shape.closePath();

    const extrude = new THREE.ExtrudeGeometry(shape, { depth: ramp.width, bevelEnabled: false });
    extrude.translate(-ramp.length / 2, 0, -ramp.width / 2);

    const mesh = new THREE.Mesh(
      extrude,
      new THREE.MeshStandardMaterial({ color: '#273142', roughness: 0.5, metalness: 0.55 })
    );
    mesh.position.set(ramp.x, 0, ramp.z);
    // Rotate so ramp climbs along dirZ
    mesh.rotation.y = ramp.dirZ === -1 ? Math.PI / 2 : -Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.mapGroup.add(mesh);

    // Glowing cyan arrow edge strips on ramp
    const stripMat = new THREE.MeshBasicMaterial({ color: '#38e8ff' });
    const lip = new THREE.Mesh(new THREE.BoxGeometry(ramp.width, 0.14, 0.25), stripMat);
    lip.position.set(ramp.x, ramp.height + 0.04, ramp.z + (ramp.dirZ * ramp.length) / 2);
    this.mapGroup.add(lip);
  }

  private addBuildingMesh(
    b: BuildingBox,
    baseBottom: number,
    roofMat: THREE.Material,
    tint: string,
    seed: number,
    neon?: { text: string; color: string; side: 'N' | 'S' | 'E' | 'W' }
  ): void {
    this.buildings.push(b);
    const totalH = b.height - baseBottom;
    const facadeTex = createBuildingFacadeTexture(tint, '#141a26', seed);
    facadeTex.repeat.set(Math.max(1, Math.round(b.width / 12)), Math.max(2, Math.round(totalH / 14)));

    const wallMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      roughness: 0.72,
      metalness: 0.18,
    });

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.width, totalH, b.depth), [
      wallMat,
      wallMat,
      roofMat,
      wallMat,
      wallMat,
      wallMat,
    ]);
    mesh.position.set(b.x, baseBottom + totalH / 2, b.z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    this.mapGroup.add(mesh);

    if (b.hasParapet) this.addGothicParapetAndProps(b);
    if (neon) this.addNeonSign(b, neon.text, neon.color, neon.side);
  }

  private addWaynePlazaDetails(): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(6.8, 7.5, 48),
      new THREE.MeshBasicMaterial({ color: '#3b82f6', transparent: true, opacity: 0.38, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 10.04, 0);
    this.mapGroup.add(ring);

    const poleMat = new THREE.MeshStandardMaterial({ color: '#242c3b', metalness: 0.7, roughness: 0.3 });
    const lampMat = new THREE.MeshBasicMaterial({ color: '#cbe3ff' });
    for (const [cx, cz] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 4.2, 8), poleMat);
      pole.position.set(cx, 12.1, cz);
      pole.castShadow = true;
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.3, 0.45), lampMat);
      lamp.position.set(cx, 14.1, cz);
      lamp.lookAt(0, 10, 0);
      this.mapGroup.add(pole, lamp);
    }

    const plazaLight = new THREE.PointLight('#6aa8ff', 2.6, 48, 1.5);
    plazaLight.position.set(0, 16, 0);
    this.mapGroup.add(plazaLight);
  }

  private addGothicParapetAndProps(b: BuildingBox): void {
    const trimMat = new THREE.MeshStandardMaterial({ color: '#232b3a', roughness: 0.6, metalness: 0.35 });
    const h = 0.65;
    const t = 0.45;
    const y = b.height + h / 2;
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
      this.mapGroup.add(ledge);
    }

    const pillarGeo = new THREE.BoxGeometry(1.1, 1.9, 1.1);
    const sx = b.width / 2 - 0.55;
    const sz = b.depth / 2 - 0.55;
    for (const dx of [-sx, sx]) {
      for (const dz of [-sz, sz]) {
        const pillar = new THREE.Mesh(pillarGeo, trimMat);
        pillar.position.set(b.x + dx, b.height + 0.95, b.z + dz);
        pillar.castShadow = true;
        this.mapGroup.add(pillar);
      }
    }
  }

  private addNeonSign(b: BuildingBox, text: string, color: string, side: 'N' | 'S' | 'E' | 'W'): void {
    const tex = createNeonSignTexture(text, color);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.9), new THREE.MeshBasicMaterial({ map: tex }));
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(12, 3.2, 0.45),
      new THREE.MeshStandardMaterial({ color: '#141923', metalness: 0.7, roughness: 0.4 })
    );

    const holder = new THREE.Group();
    sign.position.z = 0.25;
    holder.add(frame, sign);

    const y = this.hasStreetFloor ? 8.2 : b.height + 2.4;
    if (side === 'W') {
      holder.position.set(b.x - b.width / 2 - 0.35, y, b.z);
      holder.rotation.y = -Math.PI / 2;
    } else if (side === 'E') {
      holder.position.set(b.x + b.width / 2 + 0.35, y, b.z);
      holder.rotation.y = Math.PI / 2;
    } else if (side === 'N') {
      holder.position.set(b.x, y, b.z - b.depth / 2 - 0.35);
      holder.rotation.y = Math.PI;
    } else {
      holder.position.set(b.x, y, b.z + b.depth / 2 + 0.35);
    }

    const glow = new THREE.PointLight(color, 3.2, 26, 1.6);
    glow.position.set(0, 0, 2.5);
    holder.add(glow);
    this.mapGroup.add(holder);
  }

  private registerGrappleSpecs(
    specs: Array<{ id: string; buildingId: string; label: string; pos: [number, number, number]; land: [number, number, number] }>
  ): void {
    const gargoyleMat = new THREE.MeshStandardMaterial({ color: '#30394b', roughness: 0.55, metalness: 0.4 });
    for (const s of specs) {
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
        new THREE.OctahedronGeometry(0.35, 0),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.68 })
      );
      glowMarker.position.y = 0.95;
      this.grappleGlowMeshes.push(glowMarker);

      gGroup.add(base, wingL, wingR, glowMarker);
      this.mapGroup.add(gGroup);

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

  private createDisruptors(
    locations: Array<{ id: string; name: string; pos: [number, number, number]; isBarricade: boolean }>
  ): void {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#1f2633', roughness: 0.35, metalness: 0.75 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45, metalness: 0.4 });

    for (const loc of locations) {
      const grp = new THREE.Group();
      grp.position.set(loc.pos[0], loc.pos[1], loc.pos[2]);

      if (loc.isBarricade) {
        // Armored gang roadblock transporter with glowing energy core
        const hull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.8, 2.3), bodyMat);
        hull.position.y = 0.9;
        hull.castShadow = true;
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, 2.5), stripeMat);
        bumper.position.y = 0.45;
        grp.add(hull, bumper);
      } else {
        const crate = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 1.5, 8), bodyMat);
        crate.position.y = 0.75;
        crate.castShadow = true;
        grp.add(crate);
      }

      const core = new THREE.Mesh(
        new THREE.SphereGeometry(loc.isBarricade ? 0.55 : 0.38, 12, 12),
        new THREE.MeshBasicMaterial({ color: '#ff3b3b' })
      );
      core.name = 'core';
      core.position.y = loc.isBarricade ? 2.15 : 1.68;
      grp.add(core);

      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(loc.isBarricade ? 3.2 : 1.7, loc.isBarricade ? 3.6 : 2.0, 32),
        new THREE.MeshBasicMaterial({ color: '#ff4444', transparent: true, opacity: 0.7, side: THREE.DoubleSide })
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.08;
      grp.add(ringMesh);

      const beaconLight = new THREE.PointLight('#ff3b3b', 5.0, 22, 1.5);
      beaconLight.position.y = 2.6;
      grp.add(beaconLight);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.38, 24, 10, 1, true),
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
      beam.position.y = 12;
      grp.add(beam);

      this.mapGroup.add(grp);

      this.disruptors.push({
        id: loc.id,
        name: loc.name,
        position: new THREE.Vector3(...loc.pos),
        radius: loc.isBarricade ? 4.8 : 3.1,
        disarmed: false,
        progress: 0,
        health: loc.isBarricade ? 100 : 60,
        maxHealth: loc.isBarricade ? 100 : 60,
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
      d.health = d.maxHealth ?? 100;
      d.mesh.visible = visible;
      d.beaconLight.color.set('#ff3b3b');
      d.beaconLight.intensity = visible ? 5.0 : 0;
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
    d.health = 0;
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
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.12 });
    });

    const spireMat = new THREE.MeshStandardMaterial({ color: '#141a26', roughness: 0.7 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff2e44' });

    const ringCount = 48;
    for (let i = 0; i < ringCount; i++) {
      const angle = (i / ringCount) * Math.PI * 2 + (i % 2) * 0.05;
      const dist = 104 + (i % 5) * 18 + Math.sin(i * 3.7) * 9;
      const w = 16 + (i % 4) * 5;
      const d = 16 + ((i + 2) % 4) * 5;
      const h = 62 + ((i * 19) % 80);

      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sharedMats[i % sharedMats.length]);
      bMesh.position.set(x, h / 2 - 40, z);
      this.group.add(bMesh);

      if (i % 3 === 0) {
        const spireH = 14 + (i % 3) * 6;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(w * 0.24, spireH, 4), spireMat);
        spire.position.set(x, h - 40 + spireH / 2, z);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 6, 6), beaconMat);
        beacon.position.set(x, h - 40 + spireH + 0.5, z);
        this.group.add(spire, beacon);
        this.beacons.push(beacon);
      }
    }

    const abyss = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 520),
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

    this.rainPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: '#a8c8f0', size: 0.24, transparent: true, opacity: 0.45, depthWrite: false })
    );
    this.group.add(this.rainPoints);
  }

  public setQuality(quality: GraphicsQuality): void {
    this.group.remove(this.rainPoints);
    this.rainPoints.geometry.dispose();
    (this.rainPoints.material as THREE.Material).dispose();
    this.buildRain(quality);
    this.moonLight.castShadow = quality !== 'low';
  }

  public getStreetSurface(x: number, z: number): { y: number; slopePitch: number } {
    for (const r of this.ramps) {
      if (Math.abs(x - r.x) <= r.width / 2 + 0.4 && Math.abs(z - r.z) <= r.length / 2) {
        const t =
          r.dirZ === -1
            ? (r.z + r.length / 2 - z) / r.length
            : (z - (r.z - r.length / 2)) / r.length;
        const clamped = Math.max(0, Math.min(1, t));
        return {
          y: clamped * r.height + 0.04,
          slopePitch: Math.atan2(r.height, r.length),
        };
      }
    }
    return { y: 0.04, slopePitch: 0 };
  }

  public getGroundHeight(x: number, z: number, currentY: number, stepUp = 1.15): number | null {
    let best: number | null = this.hasStreetFloor ? this.getStreetSurface(x, z).y : null;

    for (const b of this.buildings) {
      if (!b.isPlayable) continue;
      if (x >= b.x - b.width / 2 && x <= b.x + b.width / 2 && z >= b.z - b.depth / 2 && z <= b.z + b.depth / 2) {
        if (b.height <= currentY + stepUp) {
          if (best === null || b.height > best) {
            best = b.height;
          }
        }
      }
    }
    return best;
  }

  public resolveWallCollisions(pos: THREE.Vector3, radius: number): boolean {
    let collided = false;

    if (this.hasStreetFloor) {
      const lim = this.streetBound - radius;
      if (pos.x < -lim) { pos.x = -lim; collided = true; }
      if (pos.x > lim) { pos.x = lim; collided = true; }
      if (pos.z < -lim) { pos.z = -lim; collided = true; }
      if (pos.z > lim) { pos.z = lim; collided = true; }
    }

    for (const b of this.buildings) {
      if (!b.isPlayable) continue;
      if (pos.y >= b.height - 0.9) continue;

      const minX = b.x - b.width / 2 - radius;
      const maxX = b.x + b.width / 2 + radius;
      const minZ = b.z - b.depth / 2 - radius;
      const maxZ = b.z + b.depth / 2 + radius;

      if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
        collided = true;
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
    return collided;
  }

  public findBestGrapplePoint(
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    cameraForward: THREE.Vector3
  ): GrapplePoint | null {
    let best: GrapplePoint | null = null;
    let bestScore = -Infinity;

    for (const gp of this.grapplePoints) {
      const dist = gp.position.distanceTo(playerPos);
      if (dist < 4.5 || dist > 52) continue;

      const camDirToGp = gp.position.clone().sub(cameraPos).normalize();
      const align = camDirToGp.dot(cameraForward);
      if (align < 0.62) continue;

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
    if (this.hasStreetFloor) {
      return new THREE.Vector3(0, 0.2, 16);
    }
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

    const targetFog = detectiveVision ? this.detectiveFogColor : this.normalFogColor;
    const targetBg = detectiveVision ? this.detectiveBgColor : this.normalBgColor;
    (this.scene.fog as THREE.FogExp2).color.lerp(targetFog, Math.min(1, dt * 7));
    (this.scene.background as THREE.Color).lerp(targetBg, Math.min(1, dt * 7));
    this.ambientLight.color.lerp(new THREE.Color(detectiveVision ? '#1e6fff' : '#4f74a8'), Math.min(1, dt * 6));
    this.moonLight.intensity = THREE.MathUtils.lerp(this.moonLight.intensity, detectiveVision ? 0.7 : 1.45, Math.min(1, dt * 6));

    this.batSignalDisc.rotation.z = Math.sin(this.time * 0.35) * 0.05;
    (this.batSignalBeam.material as THREE.MeshBasicMaterial).opacity = 0.075 + Math.sin(this.time * 1.4) * 0.015;

    for (let i = 0; i < this.grappleGlowMeshes.length; i++) {
      const m = this.grappleGlowMeshes[i];
      m.rotation.y += dt * 2.2;
      m.position.y = 0.95 + Math.sin(this.time * 3 + i) * 0.14;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = detectiveVision ? 0.98 : 0.48;
      mat.color.set(detectiveVision ? '#00f0ff' : '#38bdf8');
      m.scale.setScalar(detectiveVision ? 1.45 : 1.0);
    }

    const blink = Math.sin(this.time * 3.1) > 0.35;
    for (const b of this.beacons) b.visible = blink;

    for (const d of this.disruptors) {
      if (!d.mesh.visible || d.disarmed) continue;
      d.ringMesh.scale.setScalar(1 + Math.sin(this.time * 5.2) * 0.12);
    }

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
