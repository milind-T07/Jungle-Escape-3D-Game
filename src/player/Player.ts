import * as THREE from 'three';
import { CharacterId } from '../game/GameState';

export interface CharacterDefinition {
  id: CharacterId;
  name: string;
  title: string;
  cost: number;
  description: string;
  jacketColor: string;
  shirtColor: string;
  pantsColor: string;
  accentColor: string;
  hatColor: string;
  skinColor: string;
  hairColor: string;
  shoeColor: string;
}

export const CHARACTER_CATALOG: CharacterDefinition[] = [
  {
    id: 'default-adventurer',
    name: 'Kael Mercer',
    title: 'Jungle Adventurer',
    cost: 0,
    description: 'Seasoned expeditionist in rugged canvas jacket and trail boots.',
    jacketColor: '#9c522b',
    shirtColor: '#dfd3bc',
    pantsColor: '#2d3f35',
    accentColor: '#e5b53b',
    hatColor: '#9b7b48',
    skinColor: '#dca37c',
    hairColor: '#2c1e16',
    shoeColor: '#462b1a',
  },
  {
    id: 'jungle-explorer',
    name: 'Aria Vale',
    title: 'Canopy Pathfinder',
    cost: 150,
    description: 'Swift scout outfitted in olive field vest and emerald gear.',
    jacketColor: '#296342',
    shirtColor: '#d9ead7',
    pantsColor: '#1f2e26',
    accentColor: '#48f09c',
    hatColor: '#3c5e3a',
    skinColor: '#d49872',
    hairColor: '#3a2216',
    shoeColor: '#2f2922',
  },
  {
    id: 'ancient-warrior',
    name: 'Tarek Ironcrest',
    title: 'Temple Champion',
    cost: 350,
    description: 'Armored relic fighter clad in crimson tunic and bronze greaves.',
    jacketColor: '#7e251e',
    shirtColor: '#be8a45',
    pantsColor: '#2c1e1a',
    accentColor: '#ff7a45',
    hatColor: '#b37a32',
    skinColor: '#bc7c55',
    hairColor: '#1a1412',
    shoeColor: '#3d2418',
  },
  {
    id: 'temple-guardian',
    name: 'Vaelen Stoneheart',
    title: 'Obsidian Sentinel',
    cost: 650,
    description: 'Mystic runner wearing rune-etched slate armor and jade cloak.',
    jacketColor: '#333d3a',
    shirtColor: '#222b28',
    pantsColor: '#1a201e',
    accentColor: '#3ef5d4',
    hatColor: '#46544f',
    skinColor: '#cfa182',
    hairColor: '#161a19',
    shoeColor: '#232927',
  },
  {
    id: 'futuristic-explorer',
    name: 'Nova-7',
    title: 'Vanguard Runner',
    cost: 1000,
    description: 'High-tech expedition suit with holographic visor and carbon boots.',
    jacketColor: '#1e3046',
    shirtColor: '#d6e8fa',
    pantsColor: '#121b26',
    accentColor: '#38e8ff',
    hatColor: '#253952',
    skinColor: '#cfa58b',
    hairColor: '#1b2029',
    shoeColor: '#1e2b38',
  },
];

function createFabricTexture(stripeAlpha = 0.08): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = `rgba(0, 0, 0, ${stripeAlpha})`;
  for (let i = 0; i < 128; i += 4) {
    ctx.fillRect(i, 0, 1, 128);
    ctx.fillRect(0, i, 128, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  scarf: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
  shadowBlob: THREE.Mesh;
  shieldBubble: THREE.Mesh;
  boostAura: THREE.Mesh;
}

export class Player {
  readonly rig: PlayerRig;

  private readonly jacketMat: THREE.MeshStandardMaterial;
  private readonly shirtMat: THREE.MeshStandardMaterial;
  private readonly pantsMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly hatMat: THREE.MeshStandardMaterial;
  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly hairMat: THREE.MeshStandardMaterial;
  private readonly shoeMat: THREE.MeshStandardMaterial;
  private readonly soleMat = new THREE.MeshStandardMaterial({ color: '#d8d2c5', roughness: 0.9 });
  private readonly packMat = new THREE.MeshStandardMaterial({ color: '#4d3822', roughness: 0.85 });

  private readonly hatGroup: THREE.Group;
  private readonly visorMesh: THREE.Mesh;
  private readonly headbandMesh: THREE.Mesh;

  constructor(scene: THREE.Scene, initialChar: CharacterId) {
    const fabricTex = createFabricTexture(0.08);
    const denimTex = createFabricTexture(0.12);

    this.jacketMat = new THREE.MeshStandardMaterial({ map: fabricTex, roughness: 0.78, metalness: 0.05 });
    this.shirtMat = new THREE.MeshStandardMaterial({ map: fabricTex, roughness: 0.82 });
    this.pantsMat = new THREE.MeshStandardMaterial({ map: denimTex, roughness: 0.86 });
    this.accentMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.35 });
    this.hatMat = new THREE.MeshStandardMaterial({ map: fabricTex, roughness: 0.78 });
    this.skinMat = new THREE.MeshStandardMaterial({ roughness: 0.64, metalness: 0.02 });
    this.hairMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    this.shoeMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.08 });

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Pelvis / Hips root (anatomically around y = 0.92m)
    const hips = new THREE.Group();
    hips.position.y = 0.92;
    bodyPivot.add(hips);

    const pelvisMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.14, 6, 12), this.pantsMat);
    pelvisMesh.rotation.z = Math.PI / 2;
    pelvisMesh.scale.set(1, 1, 0.78);
    pelvisMesh.castShadow = true;
    hips.add(pelvisMesh);

    const beltMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.195, 0.07, 16), this.packMat);
    beltMesh.scale.set(1.06, 1, 0.78);
    beltMesh.position.y = 0.07;
    hips.add(beltMesh);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), this.accentMat);
    buckle.position.set(0, 0.07, -0.155);
    hips.add(buckle);

    // Sculpted human torso (LatheGeometry chest/waist taper)
    const torso = new THREE.Group();
    torso.position.y = 0.1;
    hips.add(torso);

    const torsoProfile = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.17, 0.02),
      new THREE.Vector2(0.16, 0.14),
      new THREE.Vector2(0.21, 0.34),
      new THREE.Vector2(0.23, 0.46),
      new THREE.Vector2(0.14, 0.54),
      new THREE.Vector2(0.01, 0.56),
    ];
    const chestGeo = new THREE.LatheGeometry(torsoProfile, 16);
    const chestMesh = new THREE.Mesh(chestGeo, this.jacketMat);
    chestMesh.scale.set(1.08, 1.0, 0.72);
    chestMesh.castShadow = true;
    torso.add(chestMesh);

    // Inner shirt V-front detail
    const shirtFront = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 10), this.shirtMat);
    shirtFront.rotation.x = Math.PI;
    shirtFront.position.set(0, 0.41, -0.11);
    shirtFront.scale.set(1, 1, 0.45);
    torso.add(shirtFront);

    // Jacket collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 16), this.jacketMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.53, -0.01);
    torso.add(collar);

    // Expedition backpack
    const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.2, 6, 12), this.packMat);
    pack.position.set(0, 0.29, 0.19);
    pack.scale.set(1.1, 1.0, 0.72);
    pack.castShadow = true;
    torso.add(pack);

    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 10), this.accentMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.48, 0.2);
    torso.add(bedroll);

    // Trailing explorer scarf
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.38, 0.03), this.accentMat);
    scarf.position.set(0.08, 0.36, 0.27);
    scarf.rotation.x = 0.4;
    torso.add(scarf);

    // Neck + Sculpted Human Head with facial details
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.11, 12), this.skinMat);
    neck.position.set(0, 0.57, -0.01);
    torso.add(neck);

    const head = new THREE.Group();
    head.position.set(0, 0.71, -0.01);
    torso.add(head);

    // Cranium + sculpted jaw
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.132, 18, 14), this.skinMat);
    cranium.scale.set(0.9, 1.08, 0.98);
    cranium.castShadow = true;
    head.add(cranium);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), this.skinMat);
    jaw.position.set(0, -0.065, -0.022);
    jaw.scale.set(0.84, 0.75, 0.92);
    head.add(jaw);

    // Ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), this.skinMat);
      ear.position.set(side * 0.122, -0.01, 0.005);
      ear.scale.set(0.45, 0.9, 0.65);
      head.add(ear);
    }

    // Sculpted Nose
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.055, 6), this.skinMat);
    nose.rotation.x = -Math.PI / 2.2;
    nose.position.set(0, -0.012, -0.132);
    head.add(nose);

    // Eyes (sclera + iris + eyebrow)
    const scleraMat = new THREE.MeshBasicMaterial({ color: '#f7f7f7' });
    const irisMat = new THREE.MeshBasicMaterial({ color: '#1b2622' });
    for (const side of [-1, 1]) {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), scleraMat);
      sclera.position.set(side * 0.044, 0.015, -0.114);
      sclera.scale.set(1.1, 0.78, 0.5);
      head.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), irisMat);
      iris.position.set(side * 0.044, 0.015, -0.122);
      head.add(iris);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.01, 0.014), this.hairMat);
      brow.position.set(side * 0.044, 0.04, -0.118);
      brow.rotation.z = side * -0.08;
      head.add(brow);
    }

    // Subtle mouth
    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.009, 0.01),
      new THREE.MeshStandardMaterial({ color: '#9e5d4c', roughness: 0.7 })
    );
    mouth.position.set(0, -0.068, -0.114);
    head.add(mouth);

    // Natural hair cap
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.136, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      this.hairMat
    );
    hairCap.position.set(0, 0.015, 0.01);
    hairCap.rotation.x = 0.14;
    head.add(hairCap);

    // Outfit Headgear (Hat, Headband, Visor)
    this.hatGroup = new THREE.Group();
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.024, 18), this.hatMat);
    hatBrim.position.y = 0.09;
    hatBrim.castShadow = true;
    this.hatGroup.add(hatBrim);
    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.11, 14), this.hatMat);
    hatCrown.position.y = 0.145;
    hatCrown.castShadow = true;
    this.hatGroup.add(hatCrown);
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.146, 0.146, 0.025, 14), this.accentMat);
    hatBand.position.y = 0.108;
    this.hatGroup.add(hatBand);
    head.add(this.hatGroup);

    this.headbandMesh = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 6, 16), this.accentMat);
    this.headbandMesh.rotation.x = Math.PI / 2;
    this.headbandMesh.position.y = 0.055;
    head.add(this.headbandMesh);

    this.visorMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.055, 16, 1, false, Math.PI * 0.7, Math.PI * 0.6), this.accentMat);
    this.visorMesh.position.set(0, 0.018, -0.01);
    head.add(this.visorMesh);

    // Articulated Human Arms
    const makeArm = (side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group } => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.265, 0.45, 0);
      torso.add(shoulder);

      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), this.jacketMat);
      deltoid.castShadow = true;
      shoulder.add(deltoid);

      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.21, 6, 10), this.jacketMat);
      upperArm.position.y = -0.14;
      upperArm.castShadow = true;
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.y = -0.28;
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.19, 6, 10), this.skinMat);
      forearm.position.y = -0.12;
      forearm.castShadow = true;
      elbow.add(forearm);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), this.skinMat);
      hand.position.y = -0.245;
      hand.scale.set(0.85, 1.15, 0.65);
      elbow.add(hand);

      return { shoulder, elbow };
    };

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Articulated Human Legs & Running Shoes
    const makeLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group; ankle: THREE.Group } => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.115, 0, 0);
      hips.add(hip);

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.31, 6, 10), this.pantsMat);
      thigh.position.y = -0.21;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.43;
      hip.add(knee);

      const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 8), this.pantsMat);
      knee.add(kneeJoint);

      const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.29, 6, 10), this.pantsMat);
      calf.position.y = -0.2;
      calf.castShadow = true;
      knee.add(calf);

      const ankle = new THREE.Group();
      ankle.position.y = -0.41;
      knee.add(ankle);

      // Detailed Trail Shoe (upper + rubber outsole + accent stripe)
      const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 6, 10), this.shoeMat);
      shoeUpper.rotation.x = Math.PI / 2;
      shoeUpper.position.set(0, -0.02, -0.045);
      shoeUpper.scale.set(1.05, 1, 0.85);
      shoeUpper.castShadow = true;
      ankle.add(shoeUpper);

      const outsole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.032, 0.245), this.soleMat);
      outsole.position.set(0, -0.064, -0.048);
      outsole.castShadow = true;
      ankle.add(outsole);

      return { hip, knee, ankle };
    };

    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    const shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 18),
      new THREE.MeshBasicMaterial({ color: '#06100c', transparent: true, opacity: 0.45 })
    );
    shadowBlob.rotation.x = -Math.PI / 2;
    shadowBlob.position.y = 0.025;
    root.add(shadowBlob);

    const shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 18, 14),
      new THREE.MeshBasicMaterial({
        color: '#3ee094',
        transparent: true,
        opacity: 0.22,
        wireframe: true,
      })
    );
    shieldBubble.position.y = 1.02;
    shieldBubble.visible = false;
    root.add(shieldBubble);

    const boostAura = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.075, 8, 24),
      new THREE.MeshBasicMaterial({ color: '#45e6ff', transparent: true, opacity: 0.8 })
    );
    boostAura.position.y = 0.96;
    boostAura.visible = false;
    root.add(boostAura);

    scene.add(root);

    this.rig = {
      root,
      bodyPivot,
      hips,
      torso,
      head,
      scarf,
      leftShoulder: leftArm.shoulder,
      leftElbow: leftArm.elbow,
      rightShoulder: rightArm.shoulder,
      rightElbow: rightArm.elbow,
      leftHip: leftLeg.hip,
      leftKnee: leftLeg.knee,
      leftAnkle: leftLeg.ankle,
      rightHip: rightLeg.hip,
      rightKnee: rightLeg.knee,
      rightAnkle: rightLeg.ankle,
      shadowBlob,
      shieldBubble,
      boostAura,
    };

    this.setCharacter(initialChar);
  }

  setCharacter(id: CharacterId): void {
    const def = CHARACTER_CATALOG.find((c) => c.id === id) ?? CHARACTER_CATALOG[0];
    this.jacketMat.color.set(def.jacketColor);
    this.shirtMat.color.set(def.shirtColor);
    this.pantsMat.color.set(def.pantsColor);
    this.accentMat.color.set(def.accentColor);
    this.accentMat.emissive.set(
      id === 'temple-guardian' || id === 'futuristic-explorer' ? def.accentColor : '#000000'
    );
    this.accentMat.emissiveIntensity = id === 'temple-guardian' || id === 'futuristic-explorer' ? 0.6 : 0;
    this.hatMat.color.set(def.hatColor);
    this.skinMat.color.set(def.skinColor);
    this.hairMat.color.set(def.hairColor);
    this.shoeMat.color.set(def.shoeColor);

    this.hatGroup.visible = id === 'default-adventurer' || id === 'jungle-explorer';
    this.headbandMesh.visible = id === 'ancient-warrior' || id === 'temple-guardian';
    this.visorMesh.visible = id === 'futuristic-explorer' || id === 'temple-guardian';
  }

  getObject(): THREE.Group {
    return this.rig.root;
  }
}
