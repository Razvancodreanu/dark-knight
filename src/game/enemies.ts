import * as THREE from 'three';
import { EnemyState, EnemyType, SmokeCloud } from './types';
import { GothamWorld } from './world';

export interface EnemyEntity {
  id: string;
  type: EnemyType;
  name: string;
  root: THREE.Group;
  bodyMesh: THREE.Group;
  xrayOverlay: THREE.Mesh;
  counterBolt: THREE.Group;
  stunRing: THREE.Mesh;
  laserLine?: THREE.Line;
  shockwaveRing?: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;

  position: THREE.Vector3;
  homePosition: THREE.Vector3;
  patrolOffset: THREE.Vector3;
  yaw: number;

  health: number;
  maxHealth: number;
  state: EnemyState;
  stateTimer: number;
  attackCooldown: number;
  stunTimer: number;
  downTimer: number;
  chargeDir: THREE.Vector3;
  slamRadius: number;
  enraged: boolean;
  alerted: boolean;
  hitFlash: number;
  patrolPhase: number;
}

export interface EnemyUpdateCallbacks {
  onPlayerHit: (damage: number, source: EnemyEntity) => void;
  onBossRoar: () => void;
  onAlertMessage: (msg: string) => void;
}

let nextEnemyId = 1;

export class EnemyManager {
  public readonly enemies: EnemyEntity[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public clearAll(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.root);
      if (e.laserLine) this.scene.remove(e.laserLine);
      if (e.shockwaveRing) this.scene.remove(e.shockwaveRing);
    }
    this.enemies.length = 0;
  }

  public spawnEnemy(type: EnemyType, pos: THREE.Vector3, alertedImmediately = false): EnemyEntity {
    const id = `enemy_${nextEnemyId++}`;
    const root = new THREE.Group();
    const bodyMesh = new THREE.Group();
    root.add(bodyMesh);

    const isBoss = type === 'boss';
    const scale = isBoss ? 1.55 : type === 'armored' ? 1.15 : 1.0;
    bodyMesh.scale.setScalar(scale);

    const outfitColor =
      type === 'boss'
        ? '#1a241b'
        : type === 'armored'
          ? '#2c3547'
          : type === 'sniper'
            ? '#2a1f2d'
            : '#322638';
    const accentColor =
      type === 'boss'
        ? '#22ff66' // Venom neon green
        : type === 'armored'
          ? '#f59e0b'
          : type === 'sniper'
            ? '#ef4444'
            : '#a855f7'; // Joker-gang purple accent

    const bodyMat = new THREE.MeshStandardMaterial({ color: outfitColor, roughness: 0.58, metalness: 0.35 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: isBoss ? 0.75 : 0.28,
      roughness: 0.4,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#141720', roughness: 0.65 });

    // Torso & Limbs
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.38), bodyMat);
    torso.position.y = 1.22;
    torso.castShadow = true;
    bodyMesh.add(torso);

    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.32, 0.41), accentMat);
    vest.position.y = 1.28;
    bodyMesh.add(vest);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.36, 0.34),
      new THREE.MeshStandardMaterial({ color: isBoss ? '#222b23' : '#d8c8be', roughness: 0.6 })
    );
    head.position.y = 1.76;
    head.castShadow = true;
    bodyMesh.add(head);

    // Mask / glowing goggles
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.36), isBoss ? accentMat : darkMat);
    mask.position.set(0, 1.78, -0.02);
    bodyMesh.add(mask);

    // Boss glowing Venom canisters on back
    if (isBoss) {
      const tankMat = new THREE.MeshBasicMaterial({ color: '#22ff66' });
      const tankL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 10), tankMat);
      tankL.position.set(-0.2, 1.32, 0.28);
      const tankR = tankL.clone();
      tankR.position.x = 0.2;
      bodyMesh.add(tankL, tankR);

      const bossGlow = new THREE.PointLight('#22ff66', 3.5, 14);
      bossGlow.position.set(0, 2.0, 0.4);
      root.add(bossGlow);
    }

    // Arms & Weapon
    const armGeo = new THREE.BoxGeometry(0.2, 0.68, 0.22);
    const armL = new THREE.Mesh(armGeo, bodyMat);
    armL.position.set(-0.46, 1.18, 0);
    armL.castShadow = true;
    const armR = new THREE.Mesh(armGeo, bodyMat);
    armR.position.set(0.46, 1.18, 0);
    armR.castShadow = true;
    bodyMesh.add(armL, armR);

    if (type !== 'boss') {
      const weapon = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, type === 'sniper' ? 0.1 : 0.68, type === 'sniper' ? 1.15 : 0.08),
        new THREE.MeshStandardMaterial({ color: '#5b6475', metalness: 0.85, roughness: 0.25 })
      );
      weapon.position.set(0.48, 1.04, type === 'sniper' ? -0.45 : -0.22);
      bodyMesh.add(weapon);
    }

    const legGeo = new THREE.BoxGeometry(0.23, 0.72, 0.25);
    const legL = new THREE.Mesh(legGeo, darkMat);
    legL.position.set(-0.18, 0.36, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(legGeo, darkMat);
    legR.position.set(0.18, 0.36, 0);
    legR.castShadow = true;
    bodyMesh.add(legL, legR);

    // Detective Vision X-Ray Skeleton Glow (visible through walls when Detective Vision is ON!)
    const xrayOverlay = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.42 * scale, 1.05 * scale, 4, 8),
      new THREE.MeshBasicMaterial({
        color: isBoss ? '#ff1e56' : '#ff6b1a',
        transparent: true,
        opacity: 0.52,
        wireframe: true,
        depthTest: false,
      })
    );
    xrayOverlay.position.y = 1.08 * scale;
    xrayOverlay.visible = false;
    xrayOverlay.renderOrder = 999;
    root.add(xrayOverlay);

    // Iconic Arkham Blue Counter Lightning Bolt Indicator above head!
    const counterBolt = new THREE.Group();
    counterBolt.position.y = (isBoss ? 2.25 : 2.38) * scale;
    const boltMat = new THREE.MeshBasicMaterial({ color: '#38e8ff', depthTest: false });
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.09), boltMat);
      const ang = (i - 1) * 0.55;
      bar.position.set(Math.sin(ang) * 0.32, Math.cos(ang) * 0.1, 0);
      bar.rotation.z = -ang;
      counterBolt.add(bar);
    }
    counterBolt.visible = false;
    counterBolt.renderOrder = 1000;
    root.add(counterBolt);

    // Stunned spinning stars/ring above head
    const stunRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42 * scale, 0.045, 6, 18),
      new THREE.MeshBasicMaterial({ color: '#facc15' })
    );
    stunRing.rotation.x = Math.PI / 2;
    stunRing.position.y = 2.15 * scale;
    stunRing.visible = false;
    root.add(stunRing);

    // Compact floating health bar for damaged non-boss enemies
    const hpBarBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.12),
      new THREE.MeshBasicMaterial({ color: '#090d14', side: THREE.DoubleSide })
    );
    hpBarBg.position.y = 2.25 * scale;
    hpBarBg.visible = false;

    const hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.04, 0.08),
      new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide })
    );
    hpBarFill.position.set(0, 2.25 * scale, 0.01);
    hpBarFill.visible = false;
    root.add(hpBarBg, hpBarFill);

    // Sniper red laser sight
    let laserLine: THREE.Line | undefined;
    if (type === 'sniper') {
      const lGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      laserLine = new THREE.Line(
        lGeo,
        new THREE.LineBasicMaterial({ color: '#ff2244', transparent: true, opacity: 0.72 })
      );
      laserLine.frustumCulled = false;
      this.scene.add(laserLine);
    }

    // Boss expanding ground shockwave ring
    let shockwaveRing: THREE.Mesh | undefined;
    if (isBoss) {
      shockwaveRing = new THREE.Mesh(
        new THREE.RingGeometry(0.8, 1.35, 36),
        new THREE.MeshBasicMaterial({
          color: '#22ff66',
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
        })
      );
      shockwaveRing.rotation.x = -Math.PI / 2;
      shockwaveRing.visible = false;
      this.scene.add(shockwaveRing);
    }

    root.position.copy(pos);
    this.scene.add(root);

    const maxHealth =
      type === 'boss' ? 420 : type === 'armored' ? 110 : type === 'sniper' ? 55 : 65;

    const entity: EnemyEntity = {
      id,
      type,
      name:
        type === 'boss'
          ? 'TITAN VENOM — STĂPÂNUL GOTHAM'
          : type === 'armored'
            ? 'Mercenar Blindat'
            : type === 'sniper'
              ? 'Lunetist pe Acoperiș'
              : 'Membru al Bandei',
      root,
      bodyMesh,
      xrayOverlay,
      counterBolt,
      stunRing,
      laserLine,
      shockwaveRing,
      hpBarBg,
      hpBarFill,
      position: pos.clone(),
      homePosition: pos.clone(),
      patrolOffset: new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6),
      yaw: Math.random() * Math.PI * 2,
      health: maxHealth,
      maxHealth,
      state: alertedImmediately ? 'combat' : 'patrol',
      stateTimer: 0,
      attackCooldown: 1.0 + Math.random() * 1.4,
      stunTimer: 0,
      downTimer: 0,
      chargeDir: new THREE.Vector3(),
      slamRadius: 0,
      enraged: false,
      alerted: alertedImmediately,
      hitFlash: 0,
      patrolPhase: Math.random() * Math.PI * 2,
    };

    this.enemies.push(entity);
    return entity;
  }

  public getLivingEnemies(): EnemyEntity[] {
    return this.enemies.filter((e) => e.state !== 'downed');
  }

  public getBoss(): EnemyEntity | null {
    return this.enemies.find((e) => e.type === 'boss' && e.state !== 'downed') ?? null;
  }

  public getWindupAttackerNear(playerPos: THREE.Vector3, maxDist = 7.2): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = maxDist;
    for (const e of this.enemies) {
      if (e.state !== 'windup') continue;
      const d = e.position.distanceTo(playerPos);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  public findBestFreeflowTarget(
    playerPos: THREE.Vector3,
    aimDir: THREE.Vector3,
    maxRange = 10.5
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestScore = -Infinity;
    for (const e of this.enemies) {
      if (e.state === 'downed') continue;
      const toE = e.position.clone().sub(playerPos);
      const verticalDiff = Math.abs(toE.y);
      if (verticalDiff > 3.2) continue;
      const dist = Math.hypot(toE.x, toE.z);
      if (dist > maxRange) continue;

      const flatDir = new THREE.Vector3(toE.x, 0, toE.z).normalize();
      const align = flatDir.dot(aimDir);
      const score = align * 1.8 - dist * 0.14 + (e.state === 'stunned' ? 0.5 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  public findSilentTakedownTarget(playerPos: THREE.Vector3): EnemyEntity | null {
    for (const e of this.enemies) {
      if (e.state === 'downed' || e.type === 'boss') continue;
      if (e.state === 'patrol' || e.state === 'suspicious' || e.state === 'stunned') {
        const dist = e.position.distanceTo(playerPos);
        if (dist < 3.4) {
          return e;
        }
      }
    }
    return null;
  }

  public damageEnemy(
    e: EnemyEntity,
    amount: number,
    stunDuration = 0.45,
    knockbackFrom?: THREE.Vector3,
    ignoreArmor = false
  ): { killed: boolean; blockedByArmor: boolean } {
    if (e.state === 'downed') return { killed: false, blockedByArmor: false };

    // Armored enforcers resist frontal normal punches unless stunned/countered/takedown
    if (e.type === 'armored' && !ignoreArmor && e.state !== 'stunned' && e.state !== 'patrol') {
      e.hitFlash = 0.16;
      e.alerted = true;
      e.state = 'combat';
      return { killed: false, blockedByArmor: true };
    }

    e.health = Math.max(0, e.health - amount);
    e.hitFlash = 0.2;
    e.alerted = true;

    if (knockbackFrom && e.type !== 'boss') {
      const kb = e.position.clone().sub(knockbackFrom).setY(0).normalize().multiplyScalar(0.85);
      e.position.add(kb);
    }

    if (e.health <= 0) {
      e.state = 'downed';
      e.downTimer = 0;
      e.counterBolt.visible = false;
      e.stunRing.visible = false;
      e.hpBarBg.visible = false;
      e.hpBarFill.visible = false;
      if (e.laserLine) e.laserLine.visible = false;
      if (e.shockwaveRing) e.shockwaveRing.visible = false;
      return { killed: true, blockedByArmor: false };
    }

    if (e.type === 'boss' && !e.enraged && e.health < e.maxHealth * 0.5) {
      e.enraged = true;
    }

    if (stunDuration > 0 && (e.type !== 'boss' || stunDuration >= 1.5)) {
      e.state = 'stunned';
      e.stunTimer = e.type === 'boss' ? Math.min(2.2, stunDuration) : stunDuration;
      e.counterBolt.visible = false;
    } else if (e.state === 'patrol' || e.state === 'suspicious') {
      e.state = 'combat';
    }

    return { killed: false, blockedByArmor: false };
  }

  public stunBySmoke(cloudPos: THREE.Vector3, radius: number): number {
    let affected = 0;
    for (const e of this.enemies) {
      if (e.state === 'downed') continue;
      if (e.position.distanceTo(cloudPos) <= radius) {
        e.state = 'stunned';
        e.stunTimer = e.type === 'boss' ? 1.8 : 4.2;
        e.counterBolt.visible = false;
        affected++;
      }
    }
    return affected;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerCrouching: boolean,
    playerInSmoke: boolean,
    detectiveVision: boolean,
    cameraPos: THREE.Vector3,
    smokeClouds: SmokeCloud[],
    world: GothamWorld,
    callbacks: EnemyUpdateCallbacks
  ): { anyInCombat: boolean; counterAvailable: boolean } {
    let anyInCombat = false;
    let counterAvailable = false;

    // Limit simultaneous windups so Freeflow Combat stays fair, rhythmic, and readable!
    let activeWindups = this.enemies.filter((e) => e.state === 'windup' || e.state === 'attacking').length;

    for (const e of this.enemies) {
      e.xrayOverlay.visible = detectiveVision && e.state !== 'downed';

      if (e.state === 'downed') {
        e.downTimer += dt;
        e.bodyMesh.rotation.x = THREE.MathUtils.lerp(e.bodyMesh.rotation.x, -Math.PI / 2, Math.min(1, dt * 8));
        e.bodyMesh.position.y = THREE.MathUtils.lerp(e.bodyMesh.position.y, 0.22, Math.min(1, dt * 8));
        e.root.position.copy(e.position);
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      // Update floating health bar (non-boss)
      if (e.type !== 'boss' && e.health < e.maxHealth) {
        e.hpBarBg.visible = true;
        e.hpBarFill.visible = true;
        const pct = Math.max(0.01, e.health / e.maxHealth);
        e.hpBarFill.scale.x = pct;
        e.hpBarFill.position.x = -(1 - pct) * 0.52;
        e.hpBarBg.lookAt(cameraPos);
        e.hpBarFill.lookAt(cameraPos);
      }

      const toPlayer = playerPos.clone().sub(e.position);
      const horizDist = Math.hypot(toPlayer.x, toPlayer.z);
      const vertDist = Math.abs(toPlayer.y);
      const sameRoof = vertDist < 2.8;

      // Smoke breaks enemy lock
      const enemyInsideSmoke = smokeClouds.some((s) => s.position.distanceTo(e.position) < s.radius);

      if (e.state === 'stunned') {
        e.stunTimer -= dt;
        e.stunRing.visible = true;
        e.stunRing.rotation.z += dt * 6;
        e.counterBolt.visible = false;
        e.bodyMesh.rotation.z = Math.sin(e.stunTimer * 18) * 0.14;
        if (e.laserLine) e.laserLine.visible = false;
        if (e.stunTimer <= 0) {
          e.stunRing.visible = false;
          e.bodyMesh.rotation.z = 0;
          e.state = playerInSmoke ? 'suspicious' : 'combat';
          e.stateTimer = 2.5;
        }
        e.root.position.copy(e.position);
        continue;
      }

      e.stunRing.visible = false;
      e.bodyMesh.rotation.z = 0;

      // Detection logic for patrolling/suspicious enemies
      if (e.state === 'patrol' || e.state === 'suspicious') {
        e.patrolPhase += dt * 0.85;
        const targetPatrol = e.homePosition.clone().addScaledVector(e.patrolOffset, Math.sin(e.patrolPhase));
        const toPatrol = targetPatrol.sub(e.position).setY(0);
        if (toPatrol.length() > 0.3) {
          toPatrol.normalize();
          e.position.addScaledVector(toPatrol, 1.8 * dt);
          e.yaw = Math.atan2(-toPatrol.x, -toPatrol.z);
        }

        const detectRange = playerInSmoke || enemyInsideSmoke
          ? 2.2
          : playerCrouching
            ? 8.5
            : e.type === 'sniper'
              ? 36
              : 17;

        const facing = new THREE.Vector3(-Math.sin(e.yaw), 0, -Math.cos(e.yaw));
        const flatToP = new THREE.Vector3(toPlayer.x, 0, toPlayer.z).normalize();
        const inFront = facing.dot(flatToP) > 0.25;

        if ((sameRoof || e.type === 'sniper') && horizDist < detectRange && (inFront || horizDist < 5.5) && !playerInSmoke) {
          e.alerted = true;
          e.state = 'combat';
          e.attackCooldown = 1.0 + Math.random() * 0.8;
          // Alert nearby allies on same roof
          for (const ally of this.enemies) {
            if (ally.state === 'patrol' && ally.position.distanceTo(e.position) < 16) {
              ally.state = 'combat';
              ally.alerted = true;
            }
          }
        }
      } else {
        anyInCombat = true;

        // If player vanished into smoke, become disoriented
        if (playerInSmoke && horizDist > 4) {
          e.state = 'suspicious';
          e.counterBolt.visible = false;
          if (e.laserLine) e.laserLine.visible = false;
          continue;
        }

        // Face player
        e.yaw = Math.atan2(-toPlayer.x, -toPlayer.z);

        if (e.type === 'sniper') {
          this.updateSniper(e, dt, playerPos, horizDist, callbacks);
        } else if (e.type === 'boss') {
          const bossCounter = this.updateBoss(e, dt, playerPos, horizDist, vertDist, world, callbacks);
          if (bossCounter) counterAvailable = true;
        } else {
          // Melee thug & armored enforcer Arkham Freeflow choreography
          if (e.state === 'combat') {
            e.counterBolt.visible = false;
            const desiredDist = 2.35;
            if (sameRoof) {
              if (horizDist > desiredDist) {
                const moveDir = new THREE.Vector3(toPlayer.x, 0, toPlayer.z).normalize();
                const speed = e.type === 'armored' ? 3.5 : 4.5;
                const nextPos = e.position.clone().addScaledVector(moveDir, speed * dt);
                if (world.getGroundHeight(nextPos.x, nextPos.z, e.position.y + 0.5) !== null) {
                  e.position.x = nextPos.x;
                  e.position.z = nextPos.z;
                }
              } else {
                // Strafe menacingly around Batman
                const strafe = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).normalize();
                const nextPos = e.position.clone().addScaledVector(strafe, 1.5 * dt);
                if (world.getGroundHeight(nextPos.x, nextPos.z, e.position.y + 0.5) !== null) {
                  e.position.x = nextPos.x;
                  e.position.z = nextPos.z;
                }

                // Initiate telegraphed attack with blue counter bolt!
                if (e.attackCooldown <= 0 && activeWindups < 1) {
                  e.state = 'windup';
                  e.stateTimer = e.type === 'armored' ? 0.92 : 0.78;
                  e.counterBolt.visible = true;
                  activeWindups++;
                }
              }
            }
          } else if (e.state === 'windup') {
            counterAvailable = true;
            e.counterBolt.visible = true;
            e.counterBolt.rotation.y += dt * 8;
            e.stateTimer -= dt;
            e.bodyMesh.rotation.x = -0.25; // rearing back to strike
            if (e.stateTimer <= 0) {
              e.state = 'attacking';
              e.stateTimer = 0.24;
              e.counterBolt.visible = false;
              if (horizDist < 3.2 && vertDist < 2.2) {
                callbacks.onPlayerHit(e.type === 'armored' ? 16 : 11, e);
              }
            }
          } else if (e.state === 'attacking') {
            e.stateTimer -= dt;
            e.bodyMesh.rotation.x = 0.35;
            if (e.stateTimer <= 0) {
              e.bodyMesh.rotation.x = 0;
              e.state = 'combat';
              e.attackCooldown = 1.6 + Math.random() * 1.1;
            }
          }
        }
      }

      // Snap enemy cleanly to rooftop floor
      const ground = world.getGroundHeight(e.position.x, e.position.z, e.position.y + 1.0);
      if (ground !== null) {
        e.position.y = ground;
      }

      e.root.position.copy(e.position);
      e.root.rotation.y = e.yaw;
    }

    return { anyInCombat, counterAvailable };
  }

  private updateSniper(
    e: EnemyEntity,
    dt: number,
    playerPos: THREE.Vector3,
    horizDist: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    if (!e.laserLine) return;
    if (horizDist > 48) {
      e.laserLine.visible = false;
      return;
    }
    e.laserLine.visible = true;
    const muzzle = e.position.clone().add(new THREE.Vector3(0, 1.5, 0));
    const aimTarget = playerPos.clone().add(new THREE.Vector3(0, 1.25, 0));
    const attr = e.laserLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.setXYZ(0, muzzle.x, muzzle.y, muzzle.z);
    attr.setXYZ(1, aimTarget.x, aimTarget.y, aimTarget.z);
    attr.needsUpdate = true;

    if (e.attackCooldown <= 0) {
      e.attackCooldown = 3.2;
      if (horizDist < 42) {
        callbacks.onPlayerHit(12, e);
      }
    }
  }

  private updateBoss(
    e: EnemyEntity,
    dt: number,
    playerPos: THREE.Vector3,
    horizDist: number,
    vertDist: number,
    world: GothamWorld,
    callbacks: EnemyUpdateCallbacks
  ): boolean {
    let counterable = false;

    if (e.state === 'combat') {
      e.counterBolt.visible = false;
      if (e.shockwaveRing) e.shockwaveRing.visible = false;

      if (horizDist > 3.2) {
        const dir = playerPos.clone().sub(e.position).setY(0).normalize();
        const speed = e.enraged ? 5.2 : 4.1;
        const nextPos = e.position.clone().addScaledVector(dir, speed * dt);
        if (world.getGroundHeight(nextPos.x, nextPos.z, e.position.y + 0.6) !== null) {
          e.position.x = nextPos.x;
          e.position.z = nextPos.z;
        }
      }

      if (e.attackCooldown <= 0) {
        if (horizDist > 7.5 && horizDist < 22) {
          // Venom Bull-Rush Charge! (Hint: hit with Batarang or Evade!)
          e.state = 'boss_charge';
          e.stateTimer = 1.35;
          e.chargeDir = playerPos.clone().sub(e.position).setY(0).normalize();
          callbacks.onBossRoar();
          callbacks.onAlertMessage('TITAN SE NĂPUSTEȘTE! Folosește [Q] Batarang sau [Alt] Esquivă!');
        } else if (horizDist <= 5.5 && Math.random() < 0.45) {
          // Venom Ground Slam Shockwave!
          e.state = 'boss_slam';
          e.stateTimer = 1.05;
          e.slamRadius = 0.8;
          callbacks.onBossRoar();
          callbacks.onAlertMessage('UNDĂ DE ȘOC VENOM! SARI [Space] sau ESQUIVEAZĂ!');
        } else if (horizDist <= 4.6) {
          // Counterable Heavy Haymaker!
          e.state = 'windup';
          e.stateTimer = 0.88;
          e.counterBolt.visible = true;
        }
      }
    } else if (e.state === 'windup') {
      counterable = true;
      e.counterBolt.visible = true;
      e.counterBolt.rotation.y += dt * 9;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.counterBolt.visible = false;
        e.state = 'combat';
        e.attackCooldown = e.enraged ? 1.5 : 2.1;
        if (horizDist < 4.5 && vertDist < 2.6) {
          callbacks.onPlayerHit(e.enraged ? 24 : 18, e);
        }
      }
    } else if (e.state === 'boss_charge') {
      e.stateTimer -= dt;
      const chargeSpeed = e.enraged ? 14.5 : 11.8;
      const nextPos = e.position.clone().addScaledVector(e.chargeDir, chargeSpeed * dt);
      const valid = world.getGroundHeight(nextPos.x, nextPos.z, e.position.y + 0.6) !== null;
      if (valid) {
        e.position.x = nextPos.x;
        e.position.z = nextPos.z;
      } else {
        // Crashed near roof edge -> brief self-stun opening!
        e.state = 'stunned';
        e.stunTimer = 1.8;
        return false;
      }
      if (horizDist < 2.6 && vertDist < 2.5) {
        callbacks.onPlayerHit(22, e);
        e.state = 'combat';
        e.attackCooldown = 2.0;
      } else if (e.stateTimer <= 0) {
        e.state = 'combat';
        e.attackCooldown = 1.8;
      }
    } else if (e.state === 'boss_slam') {
      e.stateTimer -= dt;
      if (e.stateTimer > 0.45) {
        // Raising fists
        e.bodyMesh.position.y = (1.05 - e.stateTimer) * 1.1;
      } else {
        e.bodyMesh.position.y = 0;
        if (e.shockwaveRing) {
          e.shockwaveRing.visible = true;
          e.shockwaveRing.position.set(e.position.x, e.position.y + 0.14, e.position.z);
          e.slamRadius += dt * 16;
          e.shockwaveRing.scale.setScalar(e.slamRadius);
          // Hits grounded players caught in shockwave ring
          if (Math.abs(horizDist - e.slamRadius) < 1.6 && vertDist < 1.2) {
            callbacks.onPlayerHit(20, e);
          }
        }
      }
      if (e.stateTimer <= 0) {
        e.bodyMesh.position.y = 0;
        if (e.shockwaveRing) e.shockwaveRing.visible = false;
        e.state = 'combat';
        e.attackCooldown = e.enraged ? 1.8 : 2.5;
      }
    }

    return counterable;
  }
}
