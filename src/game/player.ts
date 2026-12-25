import * as THREE from 'three';

export interface PlayerVisualRefs {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  capeCenter: THREE.Mesh;
  capeWingL: THREE.Mesh;
  capeWingR: THREE.Mesh;
  grappleLine: THREE.Line;
  auraLight: THREE.PointLight;
}

export class DarkKnightPlayer {
  public readonly refs: PlayerVisualRefs;
  public readonly position = new THREE.Vector3(0, 10.05, 11);
  public readonly velocity = new THREE.Vector3();
  public yaw = 0; // facing angle in radians (0 = -Z)

  public health = 100;
  public maxHealth = 100;
  public onGround = true;
  public isGliding = false;
  public isCrouching = false;
  public isGrappling = false;
  public isEvading = false;
  public isAttacking = false;
  public isCountering = false;

  public evadeTimer = 0;
  public evadeDir = new THREE.Vector3();
  public attackTimer = 0;
  public attackStyle = 0; // alternates punch/kick/spin
  public counterTimer = 0;
  public invulnTimer = 0;
  public hitFlashTimer = 0;

  // Freeflow dash state
  public dashTarget: THREE.Vector3 | null = null;
  public dashTimer = 0;

  // Grapple state
  public grappleAnchor = new THREE.Vector3();
  public grappleLanding = new THREE.Vector3();
  public grappleProgress = 0;
  public grappleStart = new THREE.Vector3();

  // Animation accumulators
  private runCycle = 0;
  private capeTime = 0;

  constructor(scene: THREE.Scene) {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const armorDark = new THREE.MeshStandardMaterial({
      color: '#1b202b',
      roughness: 0.42,
      metalness: 0.55,
    });
    const armorMid = new THREE.MeshStandardMaterial({
      color: '#2c3445',
      roughness: 0.48,
      metalness: 0.48,
    });
    const cowlBlack = new THREE.MeshStandardMaterial({
      color: '#10141c',
      roughness: 0.35,
      metalness: 0.4,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#e5b842',
      roughness: 0.3,
      metalness: 0.85,
      emissive: '#3d2c05',
      emissiveIntensity: 0.35,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#e2f4ff' });

    // Torso (broad heroic Arkham silhouette)
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.42), armorMid);
    chest.position.y = 1.24;
    chest.castShadow = true;
    bodyGroup.add(chest);

    const abs = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.32, 0.36), armorDark);
    abs.position.y = 0.86;
    abs.castShadow = true;
    bodyGroup.add(abs);

    // Shoulder pauldrons
    const pauldronGeo = new THREE.BoxGeometry(0.32, 0.24, 0.42);
    const pL = new THREE.Mesh(pauldronGeo, armorDark);
    pL.position.set(-0.48, 1.48, 0);
    pL.rotation.z = 0.18;
    pL.castShadow = true;
    const pR = pL.clone();
    pR.position.x = 0.48;
    pR.rotation.z = -0.18;
    bodyGroup.add(pL, pR);

    // Iconic Chest Bat-Emblem (layered dark + gold trim)
    const emblemBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.04), goldMat);
    emblemBack.position.set(0, 1.32, -0.21);
    const emblemBat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.05), cowlBlack);
    emblemBat.position.set(0, 1.32, -0.22);
    bodyGroup.add(emblemBack, emblemBat);

    // Gold Utility Belt with tactical pouches
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.41), goldMat);
    belt.position.y = 0.73;
    bodyGroup.add(belt);
    for (let i = -2; i <= 2; i++) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.08), goldMat);
      pouch.position.set(i * 0.13, 0.73, -0.22);
      bodyGroup.add(pouch);
    }

    // Head & Sculpted Bat-Cowl with sharp ears & glowing white lenses
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.78, 0);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.38), cowlBlack);
    skull.castShadow = true;
    headGroup.add(skull);

    // Jaw chin section
    const jaw = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.12, 0.1),
      new THREE.MeshStandardMaterial({ color: '#c9a087', roughness: 0.7 })
    );
    jaw.position.set(0, -0.12, -0.16);
    headGroup.add(jaw);

    // Pointed Cowl Ears
    const earGeo = new THREE.ConeGeometry(0.055, 0.28, 4);
    const earL = new THREE.Mesh(earGeo, cowlBlack);
    earL.position.set(-0.14, 0.29, 0.02);
    earL.rotation.z = 0.08;
    const earR = earL.clone();
    earR.position.x = 0.14;
    earR.rotation.z = -0.08;
    headGroup.add(earL, earR);

    // Glowing Arkham White Eyes
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.032, 0.03), eyeMat);
    eyeL.position.set(-0.08, 0.03, -0.19);
    eyeL.rotation.z = -0.18;
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.08;
    eyeR.rotation.z = 0.18;
    headGroup.add(eyeL, eyeR);

    bodyGroup.add(headGroup);

    // Arms with Gauntlet Fins
    const createArm = (side: -1 | 1) => {
      const armGrp = new THREE.Group();
      armGrp.position.set(side * 0.48, 1.46, 0);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.38, 0.24), armorMid);
      upper.position.y = -0.19;
      upper.castShadow = true;
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.38, 0.24), cowlBlack);
      forearm.position.y = -0.54;
      forearm.castShadow = true;

      // Forearm spikes/fins
      for (let f = 0; f < 3; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.12), armorDark);
        fin.position.set(side * 0.11, -0.44 - f * 0.09, 0.08);
        armGrp.add(fin);
      }
      armGrp.add(upper, forearm);
      return armGrp;
    };

    const leftArm = createArm(-1);
    const rightArm = createArm(1);
    bodyGroup.add(leftArm, rightArm);

    // Legs & Armored Boots
    const createLeg = (side: -1 | 1) => {
      const legGrp = new THREE.Group();
      legGrp.position.set(side * 0.19, 0.68, 0);
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.38, 0.27), armorMid);
      thigh.position.y = -0.19;
      thigh.castShadow = true;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.31), cowlBlack);
      boot.position.set(0, -0.52, -0.02);
      boot.castShadow = true;
      legGrp.add(thigh, boot);
      return legGrp;
    };

    const leftLeg = createLeg(-1);
    const rightLeg = createLeg(1);
    bodyGroup.add(leftLeg, rightLeg);

    // Articulated 3-Panel Bat-Cape (drapes behind when walking, spreads into massive bat-wings when gliding!)
    const capeMat = new THREE.MeshStandardMaterial({
      color: '#0c1018',
      roughness: 0.62,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });

    const capeCenterGeo = new THREE.PlaneGeometry(0.95, 1.48, 3, 5);
    capeCenterGeo.translate(0, -0.74, 0);
    const capeCenter = new THREE.Mesh(capeCenterGeo, capeMat);
    capeCenter.position.set(0, 1.56, 0.22);
    capeCenter.castShadow = true;
    bodyGroup.add(capeCenter);

    const wingGeo = new THREE.PlaneGeometry(1.45, 1.38, 2, 3);
    wingGeo.translate(0.725, -0.69, 0);
    const capeWingR = new THREE.Mesh(wingGeo, capeMat);
    capeWingR.position.set(0.32, 1.54, 0.21);
    capeWingR.castShadow = true;

    const wingGeoL = new THREE.PlaneGeometry(1.45, 1.38, 2, 3);
    wingGeoL.translate(-0.725, -0.69, 0);
    const capeWingL = new THREE.Mesh(wingGeoL, capeMat);
    capeWingL.position.set(-0.32, 1.54, 0.21);
    capeWingL.castShadow = true;

    bodyGroup.add(capeWingL, capeWingR);

    // Subtle cool rim light on hero so Batman always reads crisp in dark rain
    const auraLight = new THREE.PointLight('#64a6ff', 1.4, 7.5);
    auraLight.position.set(0, 1.7, -0.5);
    root.add(auraLight);

    // Grapple Line (visible taut steel cable during grapple)
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const lineMat = new THREE.LineBasicMaterial({ color: '#c4e4ff', transparent: true, opacity: 0.92 });
    const grappleLine = new THREE.Line(lineGeo, lineMat);
    grappleLine.visible = false;
    grappleLine.frustumCulled = false;
    scene.add(grappleLine);

    root.position.copy(this.position);
    scene.add(root);

    this.refs = {
      root,
      bodyGroup,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      capeCenter,
      capeWingL,
      capeWingR,
      grappleLine,
      auraLight,
    };
  }

  public reset(): void {
    this.position.set(0, 10.05, 11);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.health = this.maxHealth;
    this.onGround = true;
    this.isGliding = false;
    this.isCrouching = false;
    this.isGrappling = false;
    this.isEvading = false;
    this.isAttacking = false;
    this.isCountering = false;
    this.evadeTimer = 0;
    this.attackTimer = 0;
    this.counterTimer = 0;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.dashTarget = null;
    this.dashTimer = 0;
    this.refs.grappleLine.visible = false;
    this.refs.root.position.copy(this.position);
    this.refs.root.rotation.y = this.yaw;
  }

  public startGrapple(anchor: THREE.Vector3, landing: THREE.Vector3): void {
    this.isGrappling = true;
    this.isGliding = false;
    this.isCrouching = false;
    this.isEvading = false;
    this.onGround = false;
    this.grappleAnchor.copy(anchor);
    this.grappleLanding.copy(landing);
    this.grappleStart.copy(this.position);
    this.grappleProgress = 0;
    this.invulnTimer = Math.max(this.invulnTimer, 0.7);
    this.refs.grappleLine.visible = true;
  }

  public triggerAttack(dashPos: THREE.Vector3 | null): void {
    this.isAttacking = true;
    this.attackTimer = 0.28;
    this.attackStyle = (this.attackStyle + 1) % 3;
    this.isCrouching = false;
    if (dashPos) {
      this.dashTarget = dashPos.clone();
      this.dashTimer = 0.14;
      const dx = dashPos.x - this.position.x;
      const dz = dashPos.z - this.position.z;
      if (dx * dx + dz * dz > 0.05) {
        this.yaw = Math.atan2(-dx, -dz);
      }
    }
  }

  public triggerCounter(facePos?: THREE.Vector3): void {
    this.isCountering = true;
    this.counterTimer = 0.34;
    this.invulnTimer = Math.max(this.invulnTimer, 0.48);
    this.isCrouching = false;
    if (facePos) {
      const dx = facePos.x - this.position.x;
      const dz = facePos.z - this.position.z;
      if (dx * dx + dz * dz > 0.01) {
        this.yaw = Math.atan2(-dx, -dz);
      }
    }
  }

  public triggerEvade(dir: THREE.Vector3): void {
    if (this.isGrappling) return;
    this.isEvading = true;
    this.evadeTimer = 0.32;
    this.invulnTimer = Math.max(this.invulnTimer, 0.36);
    this.isCrouching = false;
    this.evadeDir.copy(dir).normalize();
    if (this.evadeDir.lengthSq() < 0.01) {
      this.evadeDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    }
    this.yaw = Math.atan2(-this.evadeDir.x, -this.evadeDir.z);
  }

  public takeDamage(amount: number): boolean {
    if (this.invulnTimer > 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.invulnTimer = 0.55;
    this.hitFlashTimer = 0.25;
    return true;
  }

  public updateVisuals(dt: number, horizontalSpeed: number): void {
    this.capeTime += dt;
    const { root, bodyGroup, leftArm, rightArm, leftLeg, rightLeg, capeCenter, capeWingL, capeWingR, grappleLine } =
      this.refs;

    root.position.copy(this.position);
    root.rotation.y = this.yaw;

    // Timers
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      if (this.attackTimer === 0) this.isAttacking = false;
    }
    if (this.counterTimer > 0) {
      this.counterTimer = Math.max(0, this.counterTimer - dt);
      if (this.counterTimer === 0) this.isCountering = false;
    }

    // Body posture: crouch / glide / evade / normal
    let targetBodyY = 0;
    let targetPitch = 0;
    if (this.isGliding) {
      targetPitch = -0.82; // aerodynamic superhero forward glide tilt
      targetBodyY = 0.22;
    } else if (this.isEvading) {
      targetPitch = -Math.PI * 2 * (1 - this.evadeTimer / 0.32); // forward combat roll
      targetBodyY = -0.15;
    } else if (this.isCrouching) {
      targetBodyY = -0.34;
      targetPitch = -0.26;
    } else if (this.isGrappling) {
      targetPitch = -0.32;
    } else if (horizontalSpeed > 0.5) {
      targetPitch = -0.12;
    }

    bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, targetBodyY, Math.min(1, dt * 14));
    bodyGroup.rotation.x = this.isEvading
      ? targetPitch
      : THREE.MathUtils.lerp(bodyGroup.rotation.x, targetPitch, Math.min(1, dt * 12));

    // Limb animation
    if (this.isGliding) {
      leftArm.rotation.set(0.25, 0, -1.28);
      rightArm.rotation.set(0.25, 0, 1.28);
      leftLeg.rotation.set(0.25, 0, 0);
      rightLeg.rotation.set(0.35, 0, 0);
    } else if (this.isGrappling) {
      rightArm.rotation.set(2.4, 0, 0); // grapple gun arm aimed up
      leftArm.rotation.set(-0.3, 0, -0.35);
      leftLeg.rotation.set(0.45, 0, 0);
      rightLeg.rotation.set(-0.25, 0, 0);
    } else if (this.isAttacking) {
      const p = 1 - this.attackTimer / 0.28;
      const swing = Math.sin(p * Math.PI);
      if (this.attackStyle === 0) {
        rightArm.rotation.set(1.65 * swing, 0, 0.25);
        leftArm.rotation.set(-0.4, 0, -0.25);
        bodyGroup.rotation.y = swing * 0.55;
      } else if (this.attackStyle === 1) {
        leftArm.rotation.set(1.7 * swing, 0, -0.25);
        rightArm.rotation.set(-0.4, 0, 0.25);
        bodyGroup.rotation.y = -swing * 0.55;
      } else {
        // Spinning roundhouse kick
        rightLeg.rotation.set(1.55 * swing, 0, 0.35);
        leftLeg.rotation.set(-0.2, 0, 0);
        bodyGroup.rotation.y = p * Math.PI * 2;
      }
    } else if (this.isCountering) {
      const p = Math.sin((1 - this.counterTimer / 0.34) * Math.PI);
      leftArm.rotation.set(1.35 * p, 0, -0.55);
      rightArm.rotation.set(1.35 * p, 0, 0.55);
      bodyGroup.rotation.y = THREE.MathUtils.lerp(bodyGroup.rotation.y, 0, dt * 15);
    } else {
      bodyGroup.rotation.y = THREE.MathUtils.lerp(bodyGroup.rotation.y, 0, Math.min(1, dt * 16));
      if (this.onGround && horizontalSpeed > 0.4) {
        this.runCycle += dt * (4.5 + horizontalSpeed * 0.95);
        const s = Math.sin(this.runCycle);
        const amp = this.isCrouching ? 0.42 : 0.72;
        leftLeg.rotation.set(s * amp, 0, 0);
        rightLeg.rotation.set(-s * amp, 0, 0);
        leftArm.rotation.set(-s * amp * 0.85, 0, -0.14);
        rightArm.rotation.set(s * amp * 0.85, 0, 0.14);
      } else {
        // Heroic idle breathing / airborne pose
        const breathe = Math.sin(this.capeTime * 2.2) * 0.03;
        leftLeg.rotation.set(this.onGround ? 0 : 0.35, 0, 0);
        rightLeg.rotation.set(this.onGround ? 0 : -0.25, 0, 0);
        leftArm.rotation.set(breathe, 0, -0.18);
        rightArm.rotation.set(-breathe, 0, 0.18);
      }
    }

    // Dynamic Bat-Cape Wing & Billow Animation
    const flutter = Math.sin(this.capeTime * (this.isGliding ? 14 : 6.5)) * (this.isGliding ? 0.07 : 0.09);
    const speedLift = Math.min(0.68, horizontalSpeed * 0.045);

    if (this.isGliding) {
      // Spread cape wide into dramatic bat-glider wings!
      capeCenter.rotation.x = THREE.MathUtils.lerp(capeCenter.rotation.x, 1.38 + flutter, Math.min(1, dt * 10));
      capeWingL.rotation.set(1.25 + flutter, 0.12, -0.05);
      capeWingR.rotation.set(1.25 + flutter, -0.12, 0.05);
      capeWingL.scale.x = THREE.MathUtils.lerp(capeWingL.scale.x, 1.55, Math.min(1, dt * 10));
      capeWingR.scale.x = THREE.MathUtils.lerp(capeWingR.scale.x, 1.55, Math.min(1, dt * 10));
    } else {
      capeCenter.rotation.x = THREE.MathUtils.lerp(
        capeCenter.rotation.x,
        0.16 + speedLift + flutter,
        Math.min(1, dt * 9)
      );
      capeWingL.rotation.set(0.18 + speedLift + flutter, -1.18, 0.08);
      capeWingR.rotation.set(0.18 + speedLift + flutter, 1.18, -0.08);
      capeWingL.scale.x = THREE.MathUtils.lerp(capeWingL.scale.x, 0.42, Math.min(1, dt * 9));
      capeWingR.scale.x = THREE.MathUtils.lerp(capeWingR.scale.x, 0.42, Math.min(1, dt * 9));
    }

    // Hit flash rim light
    this.refs.auraLight.color.set(this.hitFlashTimer > 0 ? '#ff3b3b' : '#64a6ff');
    this.refs.auraLight.intensity = this.hitFlashTimer > 0 ? 4.5 : 1.4;

    // Grapple line update
    if (this.isGrappling) {
      const handWorld = new THREE.Vector3(0.45, 1.65, -0.35).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        this.yaw
      ).add(this.position);
      const posAttr = grappleLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, handWorld.x, handWorld.y, handWorld.z);
      posAttr.setXYZ(1, this.grappleAnchor.x, this.grappleAnchor.y, this.grappleAnchor.z);
      posAttr.needsUpdate = true;
      grappleLine.visible = true;
    } else {
      grappleLine.visible = false;
    }
  }
}
