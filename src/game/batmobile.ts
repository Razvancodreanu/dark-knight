import * as THREE from 'three';

/**
 * 3D Armored Batmobile (Arkham Knight / Tumbler inspired).
 * Features rotating/steering oversized tires, headlights, red taillights,
 * rear turbine with blue Afterburner flame, roof-mounted EMP Immobilizer turret,
 * remote Summon autopilot, drift handling, and non-lethal electric ram aura.
 */
export class Batmobile {
  public readonly root = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0.02, 26);
  public yaw = 0; // 0 faces -Z
  public speed = 0; // forward m/s (negative = reverse)
  public verticalVel = 0;
  public onGround = true;

  public boostFuel = 1.0; // 0..1
  public isBoosting = false;
  public isSummoning = false;
  public summonTarget = new THREE.Vector3();
  public empCooldown = 0;
  public ramFlashTimer = 0;

  private wheels: THREE.Mesh[] = [];
  private frontWheelPivots: THREE.Group[] = [];
  private afterburnerFlame!: THREE.Mesh;
  private afterburnerLight!: THREE.PointLight;
  private turretPivot!: THREE.Group;
  private electricAura!: THREE.Mesh;
  private headlightL!: THREE.SpotLight;
  private headlightR!: THREE.SpotLight;
  private visible = false;
  private steerAngle = 0;

  constructor(scene: THREE.Scene) {
    this.buildMesh();
    this.root.visible = false;
    scene.add(this.root);
  }

  private buildMesh(): void {
    const matteArmor = new THREE.MeshStandardMaterial({
      color: '#111620',
      roughness: 0.38,
      metalness: 0.72,
    });
    const gunmetal = new THREE.MeshStandardMaterial({
      color: '#242c3b',
      roughness: 0.44,
      metalness: 0.78,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#0a1426',
      roughness: 0.12,
      metalness: 0.9,
      emissive: '#0c2745',
      emissiveIntensity: 0.45,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#0b0d12',
      roughness: 0.88,
      metalness: 0.1,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.35,
      metalness: 0.85,
    });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: '#38e8ff' });
    const redGlow = new THREE.MeshBasicMaterial({ color: '#ff2b45' });

    // Main armored lower chassis
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.62, 5.2), matteArmor);
    chassis.position.set(0, 0.76, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.root.add(chassis);

    // Sculpted angular forward nose wedge (armored split fenders)
    const noseCenter = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 1.85), gunmetal);
    noseCenter.position.set(0, 0.9, -2.15);
    noseCenter.rotation.x = 0.14;
    noseCenter.castShadow = true;
    this.root.add(noseCenter);

    const fenderGeo = new THREE.BoxGeometry(0.68, 0.48, 2.0);
    const fenderL = new THREE.Mesh(fenderGeo, matteArmor);
    fenderL.position.set(-1.12, 0.98, -1.72);
    fenderL.rotation.x = 0.1;
    fenderL.castShadow = true;
    const fenderR = fenderL.clone();
    fenderR.position.x = 1.12;
    this.root.add(fenderL, fenderR);

    // Armored Cockpit Canopy
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 2.15), canopyMat);
    cockpit.position.set(0, 1.24, -0.15);
    cockpit.castShadow = true;
    this.root.add(cockpit);

    // Rear Engine Haunches + Iconic Bat-Wing Stabilizer Fins
    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.55, 1.85), gunmetal);
    rearDeck.position.set(0, 1.18, 1.55);
    rearDeck.castShadow = true;
    this.root.add(rearDeck);

    const finGeo = new THREE.BoxGeometry(0.14, 0.76, 1.85);
    const finL = new THREE.Mesh(finGeo, matteArmor);
    finL.position.set(-1.18, 1.52, 1.78);
    finL.rotation.z = 0.24;
    finL.rotation.x = 0.15;
    finL.castShadow = true;
    const finR = finL.clone();
    finR.position.x = 1.18;
    finR.rotation.z = -0.24;
    this.root.add(finL, finR);

    // Roof-mounted EMP Immobilizer Turret
    this.turretPivot = new THREE.Group();
    this.turretPivot.position.set(0, 1.56, 0.85);
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.24, 8), gunmetal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.3, 8), gunmetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.08, -0.68);
    const muzzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 8), cyanGlow);
    muzzleTip.rotation.x = Math.PI / 2;
    muzzleTip.position.set(0, 0.08, -1.32);
    this.turretPivot.add(turretBase, barrel, muzzleTip);
    this.root.add(this.turretPivot);

    // Rear Jet Turbine Nozzle + Dynamic Afterburner Flame
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.55, 14), gunmetal);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 1.02, 2.7);
    this.root.add(nozzle);

    const flameGeo = new THREE.ConeGeometry(0.38, 2.6, 12);
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 1.3);
    this.afterburnerFlame = new THREE.Mesh(
      flameGeo,
      new THREE.MeshBasicMaterial({
        color: '#38e8ff',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.afterburnerFlame.position.set(0, 1.02, 2.85);
    this.afterburnerFlame.visible = false;
    this.root.add(this.afterburnerFlame);

    this.afterburnerLight = new THREE.PointLight('#38e8ff', 0, 18);
    this.afterburnerLight.position.set(0, 1.1, 3.8);
    this.root.add(this.afterburnerLight);

    // Headlight LED strips + real SpotLights illuminating rainy Gotham streets!
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.08), cyanGlow);
    hlL.position.set(-0.98, 0.92, -2.74);
    const hlR = hlL.clone();
    hlR.position.x = 0.98;
    this.root.add(hlL, hlR);

    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.08), redGlow);
    tlL.position.set(-0.85, 1.12, 2.62);
    const tlR = tlL.clone();
    tlR.position.x = 0.85;
    this.root.add(tlL, tlR);

    const targetL = new THREE.Object3D();
    targetL.position.set(-1.2, 0.2, -26);
    const targetR = new THREE.Object3D();
    targetR.position.set(1.2, 0.2, -26);
    this.root.add(targetL, targetR);

    this.headlightL = new THREE.SpotLight('#d8eeff', 14, 48, 0.48, 0.55, 1.2);
    this.headlightL.position.set(-0.98, 0.95, -2.7);
    this.headlightL.target = targetL;

    this.headlightR = new THREE.SpotLight('#d8eeff', 14, 48, 0.48, 0.55, 1.2);
    this.headlightR.position.set(0.98, 0.95, -2.7);
    this.headlightR.target = targetR;
    this.root.add(this.headlightL, this.headlightR);

    // Subtle cyan underglow / non-lethal electric ram field
    const ramGeo = new THREE.BoxGeometry(2.9, 0.85, 5.7);
    this.electricAura = new THREE.Mesh(
      ramGeo,
      new THREE.MeshBasicMaterial({
        color: '#38e8ff',
        wireframe: true,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.electricAura.position.y = 0.88;
    this.root.add(this.electricAura);

    // 4 Oversized Armored Tires (front wheels pivot for steering!)
    const makeWheel = (radius: number, width: number) => {
      const wheelGrp = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 18), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width + 0.04, 10), rimMat);
      rim.rotation.z = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, radius * 0.85, 0.14), cyanGlow);
      tire.add(rim, hub);
      wheelGrp.add(tire);
      return { wheelGrp, tire };
    };

    const wheelCoords: Array<[number, number, number, boolean]> = [
      [-1.42, 0.58, -1.78, true],
      [1.42, 0.58, -1.78, true],
      [-1.52, 0.68, 1.62, false],
      [1.52, 0.68, 1.62, false],
    ];

    for (const [wx, wy, wz, isFront] of wheelCoords) {
      const { wheelGrp, tire } = makeWheel(isFront ? 0.58 : 0.68, isFront ? 0.52 : 0.72);
      wheelGrp.position.set(wx, wy, wz);
      this.root.add(wheelGrp);
      this.wheels.push(tire);
      if (isFront) this.frontWheelPivots.push(wheelGrp);
    }
  }

  public setActive(active: boolean, spawnPos?: THREE.Vector3): void {
    this.visible = active;
    this.root.visible = active;
    this.headlightL.visible = active;
    this.headlightR.visible = active;
    this.speed = 0;
    this.verticalVel = 0;
    this.onGround = true;
    this.yaw = 0;
    this.boostFuel = 1.0;
    this.isBoosting = false;
    this.isSummoning = false;
    this.empCooldown = 0;
    this.ramFlashTimer = 0;
    if (spawnPos) {
      this.position.copy(spawnPos);
    }
    this.root.position.copy(this.position);
    this.root.rotation.set(0, this.yaw, 0);
  }

  public isActive(): boolean {
    return this.visible;
  }

  public triggerSummon(targetPos: THREE.Vector3): void {
    if (!this.visible) return;
    this.isSummoning = true;
    this.summonTarget.copy(targetPos);
    this.summonTarget.y = 0.02;
  }

  public triggerRamFlash(): void {
    this.ramFlashTimer = 0.32;
  }

  public getForwardDir(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
  }

  public getTurretMuzzleWorldPos(): THREE.Vector3 {
    const local = new THREE.Vector3(0, 1.68, -0.5);
    return local.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).add(this.position);
  }

  public getExitPosition(): THREE.Vector3 {
    const leftSide = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)).multiplyScalar(2.6);
    return this.position.clone().add(leftSide).setY(Math.max(0.05, this.position.y + 0.15));
  }

  public updateDriving(
    dt: number,
    throttle: number, // -1..1
    steerInput: number, // -1..1 (left/right)
    boostPressed: boolean,
    handbrake: boolean,
    aimYaw: number,
    getStreetSurface: (x: number, z: number) => { y: number; slopePitch: number },
    resolveBoundsAndBuildings: (pos: THREE.Vector3, radius: number) => boolean
  ): void {
    if (!this.visible) return;

    if (this.empCooldown > 0) this.empCooldown = Math.max(0, this.empCooldown - dt);
    if (this.ramFlashTimer > 0) this.ramFlashTimer = Math.max(0, this.ramFlashTimer - dt);

    // Afterburner fuel & boost
    this.isBoosting = boostPressed && throttle > 0.1 && this.boostFuel > 0.05;
    if (this.isBoosting) {
      this.boostFuel = Math.max(0, this.boostFuel - dt * 0.36);
    } else {
      this.boostFuel = Math.min(1, this.boostFuel + dt * 0.22);
    }

    const maxSpeed = this.isBoosting ? 42 : 27;
    const maxReverse = -12;

    if (throttle > 0) {
      const accel = this.isBoosting ? 36 : 21;
      this.speed = Math.min(maxSpeed, this.speed + throttle * accel * dt);
    } else if (throttle < 0) {
      const brakeAccel = this.speed > 0 ? 34 : 15;
      this.speed = Math.max(maxReverse, this.speed + throttle * brakeAccel * dt);
    } else {
      // Natural rolling drag
      const drag = handbrake ? 24 : 8.5;
      if (Math.abs(this.speed) <= drag * dt) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag * dt;
    }

    if (handbrake && Math.abs(this.speed) > 2) {
      this.speed *= Math.max(0.86, 1 - dt * 1.4);
    }

    // Steering (speed-sensitive + drift boost on handbrake)
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, steerInput * 0.45, Math.min(1, dt * 10));
    const speedFactor = Math.min(1, Math.abs(this.speed) / 6.5);
    const turnRate = (handbrake ? 2.7 : 2.05) * speedFactor * (this.speed >= -0.1 ? 1 : -1);
    this.yaw -= steerInput * turnRate * dt;

    // Move horizontally
    const forward = this.getForwardDir();
    this.position.addScaledVector(forward, this.speed * dt);

    const hitWall = resolveBoundsAndBuildings(this.position, 2.05);
    if (hitWall) {
      this.speed *= -0.3;
    }

    // Street & Ramp elevation physics
    const surf = getStreetSurface(this.position.x, this.position.z);
    if (this.onGround && surf.slopePitch > 0.05 && this.speed > 14) {
      // Launch slightly off ramp lip!
      this.verticalVel = Math.max(this.verticalVel, this.speed * 0.22);
    }
    this.verticalVel -= 26 * dt;
    this.position.y += this.verticalVel * dt;
    if (this.position.y <= surf.y) {
      this.position.y = surf.y;
      this.verticalVel = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // Rotate turret smoothly toward camera aim direction
    this.turretPivot.rotation.y = aimYaw - this.yaw;

    this.updateVisualFX(dt, surf.slopePitch);
  }

  public updateAutonomous(
    dt: number,
    getStreetSurface: (x: number, z: number) => { y: number; slopePitch: number },
    resolveBoundsAndBuildings: (pos: THREE.Vector3, radius: number) => boolean
  ): boolean {
    if (!this.visible) return false;
    if (this.empCooldown > 0) this.empCooldown = Math.max(0, this.empCooldown - dt);
    if (this.ramFlashTimer > 0) this.ramFlashTimer = Math.max(0, this.ramFlashTimer - dt);
    this.boostFuel = Math.min(1, this.boostFuel + dt * 0.25);
    this.isBoosting = false;

    let arrived = false;
    if (this.isSummoning) {
      const toTarget = this.summonTarget.clone().sub(this.position).setY(0);
      const dist = toTarget.length();
      if (dist < 4.5) {
        this.isSummoning = false;
        this.speed = 0;
        arrived = true;
      } else {
        const targetYaw = Math.atan2(-toTarget.x, -toTarget.z);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 6);
        this.speed = Math.min(22, dist * 1.8);
        this.position.addScaledVector(this.getForwardDir(), this.speed * dt);
        resolveBoundsAndBuildings(this.position, 2.05);
      }
    } else {
      // Gently coast to stop if exited while rolling
      const drag = 14;
      if (Math.abs(this.speed) <= drag * dt) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag * dt;
      if (Math.abs(this.speed) > 0.05) {
        this.position.addScaledVector(this.getForwardDir(), this.speed * dt);
        resolveBoundsAndBuildings(this.position, 2.05);
      }
    }

    const surf = getStreetSurface(this.position.x, this.position.z);
    this.position.y = surf.y;
    this.verticalVel = 0;
    this.onGround = true;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, 0, Math.min(1, dt * 8));

    this.updateVisualFX(dt, surf.slopePitch);
    return arrived;
  }

  private updateVisualFX(dt: number, slopePitch: number): void {
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
    this.root.rotation.x = THREE.MathUtils.lerp(this.root.rotation.x, slopePitch, Math.min(1, dt * 10));

    // Wheel spin & steering
    const spinDelta = this.speed * dt * 1.65;
    for (const w of this.wheels) {
      w.rotation.x -= spinDelta;
    }
    for (const p of this.frontWheelPivots) {
      p.rotation.y = -this.steerAngle;
    }

    // Turbine flame visual
    const showFlame = this.isBoosting || (this.isSummoning && this.speed > 8);
    this.afterburnerFlame.visible = showFlame;
    if (showFlame) {
      const pulse = 0.85 + Math.random() * 0.45;
      this.afterburnerFlame.scale.set(1, 1, this.isBoosting ? 1.45 * pulse : 0.7 * pulse);
      this.afterburnerLight.intensity = this.isBoosting ? 8.5 : 3.0;
    } else {
      this.afterburnerLight.intensity = 0;
    }

    // Electric non-lethal shock aura on ram
    const auraMat = this.electricAura.material as THREE.MeshBasicMaterial;
    auraMat.opacity = this.ramFlashTimer > 0 ? Math.min(0.75, this.ramFlashTimer * 2.5) : 0;
  }
}
