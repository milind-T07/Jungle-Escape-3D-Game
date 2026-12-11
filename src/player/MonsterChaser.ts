import * as THREE from 'three';

export class MonsterChaser {
  private readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly jaw: THREE.Mesh;
  private readonly leftFrontLeg: THREE.Group;
  private readonly rightFrontLeg: THREE.Group;
  private readonly leftBackLeg: THREE.Group;
  private readonly rightBackLeg: THREE.Group;
  private readonly tail: THREE.Mesh;

  private active = false;
  private chaseTimer = 0;
  private boundPhase = 0;
  private currentOffsetZ = 14;

  constructor(scene: THREE.Scene) {
    const furMat = new THREE.MeshStandardMaterial({ color: '#1b181c', roughness: 0.88 });
    const armorMat = new THREE.MeshStandardMaterial({ color: '#453e38', roughness: 0.72, metalness: 0.25 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff4818' });
    const fangMat = new THREE.MeshStandardMaterial({ color: '#ece3cf', roughness: 0.5 });

    this.root.add(this.body);

    // Muscular beast torso
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 0.95, 6, 12), furMat);
    chest.rotation.x = Math.PI / 2;
    chest.position.set(0, 1.05, 0);
    chest.castShadow = true;
    this.body.add(chest);

    // Spine spikes
    for (let i = 0; i < 4; i += 1) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 5), armorMat);
      spike.position.set(0, 1.65, -0.4 + i * 0.32);
      spike.rotation.x = 0.35;
      this.body.add(spike);
    }

    // Beast skull & snarling jaw
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 1), furMat);
    skull.position.set(0, 1.38, -0.82);
    skull.scale.set(1.0, 0.9, 1.15);
    skull.castShadow = true;
    this.body.add(skull);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.45, 6), armorMat);
      horn.position.set(side * 0.28, 1.72, -0.65);
      horn.rotation.z = side * -0.45;
      horn.rotation.x = -0.3;
      this.body.add(horn);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), eyeMat);
      eye.position.set(side * 0.19, 1.46, -1.2);
      this.body.add(eye);
    }

    this.jaw = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.42), fangMat);
    this.jaw.position.set(0, 1.14, -1.04);
    this.body.add(this.jaw);

    // Bounding legs
    const makeLeg = (x: number, z: number): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(x, 0.85, z);
      const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.62, 5, 8), furMat);
      limb.position.y = -0.35;
      limb.castShadow = true;
      leg.add(limb);
      this.body.add(leg);
      return leg;
    };

    this.leftFrontLeg = makeLeg(-0.42, -0.55);
    this.rightFrontLeg = makeLeg(0.42, -0.55);
    this.leftBackLeg = makeLeg(-0.42, 0.55);
    this.rightBackLeg = makeLeg(0.42, 0.55);

    this.tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.25, 6), furMat);
    this.tail.position.set(0, 1.0, 1.25);
    this.tail.rotation.x = Math.PI / 2.6;
    this.body.add(this.tail);

    this.root.visible = false;
    scene.add(this.root);
  }

  startChase(duration = 11.0): void {
    this.active = true;
    this.chaseTimer = duration;
    this.currentOffsetZ = 12.0;
    this.root.visible = true;
  }

  stop(): void {
    this.active = false;
    this.chaseTimer = 0;
    this.root.visible = false;
  }

  isChasing(): boolean {
    return this.active;
  }

  update(dt: number, playerX: number, playerZ: number, speed: number, isGameOver: boolean): void {
    if (!this.active) return;

    if (!isGameOver) {
      this.chaseTimer -= dt;
      const desiredOffset = this.chaseTimer > 1.8 ? 4.35 : 13.5;
      this.currentOffsetZ = THREE.MathUtils.lerp(this.currentOffsetZ, desiredOffset, Math.min(1, dt * 2.4));
      if (this.chaseTimer <= 0 && this.currentOffsetZ > 11.5) {
        this.stop();
        return;
      }
    } else {
      // Lunge close on collision
      this.currentOffsetZ = THREE.MathUtils.lerp(this.currentOffsetZ, 1.75, Math.min(1, dt * 6));
    }

    this.root.position.x = THREE.MathUtils.lerp(this.root.position.x, playerX, Math.min(1, dt * 6));
    this.root.position.z = playerZ + this.currentOffsetZ;

    this.boundPhase += dt * (speed * 0.55);
    const gallop = Math.sin(this.boundPhase);
    this.body.position.y = Math.abs(Math.cos(this.boundPhase)) * 0.28;
    this.body.rotation.x = gallop * 0.16;

    this.leftFrontLeg.rotation.x = gallop * 0.9;
    this.rightFrontLeg.rotation.x = gallop * 0.8 + 0.25;
    this.leftBackLeg.rotation.x = -gallop * 0.9;
    this.rightBackLeg.rotation.x = -gallop * 0.8 - 0.25;
    this.jaw.rotation.x = 0.22 + Math.abs(Math.sin(this.boundPhase * 1.5)) * 0.28;
    this.tail.rotation.y = Math.sin(this.boundPhase * 1.4) * 0.35;
  }
}
