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
}

export const CHARACTER_CATALOG: CharacterDefinition[] = [
  {
    id: 'default-adventurer',
    name: 'Kael Mercer',
    title: 'Default Adventurer',
    cost: 0,
    description: 'Fearless relic hunter outfitted with classic pith hat and leather pack.',
    jacketColor: '#c4632c',
    shirtColor: '#e6d7b9',
    pantsColor: '#2b473e',
    accentColor: '#e8b931',
    hatColor: '#b58d52',
    skinColor: '#e2a97e',
  },
  {
    id: 'jungle-explorer',
    name: 'Aria Vale',
    title: 'Jungle Explorer',
    cost: 150,
    description: 'Agile canopy scout clad in emerald camouflage and golden vine trim.',
    jacketColor: '#1f7a4c',
    shirtColor: '#d9f0d8',
    pantsColor: '#1b3629',
    accentColor: '#48f09c',
    hatColor: '#3c5e3a',
    skinColor: '#d89b72',
  },
  {
    id: 'ancient-warrior',
    name: 'Tarek Ironcrest',
    title: 'Ancient Warrior',
    cost: 350,
    description: 'Battle-hardened temple champion wearing bronze plates and crimson cloak.',
    jacketColor: '#8c2820',
    shirtColor: '#c99347',
    pantsColor: '#36231d',
    accentColor: '#ff7043',
    hatColor: '#b87d32',
    skinColor: '#c4835a',
  },
  {
    id: 'temple-guardian',
    name: 'Vaelen Stoneheart',
    title: 'Temple Guardian',
    cost: 650,
    description: 'Mystic stone-forged sentinel infused with luminous jade temple runes.',
    jacketColor: '#37423e',
    shirtColor: '#27302d',
    pantsColor: '#202624',
    accentColor: '#3ef5d4',
    hatColor: '#4e5c57',
    skinColor: '#75827c',
  },
  {
    id: 'futuristic-explorer',
    name: 'Nova-7',
    title: 'Futuristic Explorer',
    cost: 1000,
    description: 'Time-displaced cyber runner with holographic visor and twin thrusters.',
    jacketColor: '#1e324a',
    shirtColor: '#dceeff',
    pantsColor: '#111a26',
    accentColor: '#38e8ff',
    hatColor: '#253952',
    skinColor: '#cfa58b',
  },
];

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  scarf: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  shadowBlob: THREE.Mesh;
  shieldBubble: THREE.Mesh;
  boostAura: THREE.Mesh;
}

export class Player {
  readonly rig: PlayerRig;

  private readonly jacketMat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
  private readonly shirtMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
  private readonly pantsMat = new THREE.MeshStandardMaterial({ roughness: 0.84 });
  private readonly accentMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.35 });
  private readonly hatMat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
  private readonly skinMat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
  private readonly bootMat = new THREE.MeshStandardMaterial({ color: '#332014', roughness: 0.8 });
  private readonly packMat = new THREE.MeshStandardMaterial({ color: '#5c462b', roughness: 0.82 });

  private readonly hatBrim: THREE.Mesh;
  private readonly hatCrown: THREE.Mesh;
  private readonly visorMesh: THREE.Mesh;
  private readonly hornLeft: THREE.Mesh;
  private readonly hornRight: THREE.Mesh;

  constructor(scene: THREE.Scene, initialChar: CharacterId) {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const torso = new THREE.Group();
    torso.position.y = 1.05;
    bodyPivot.add(torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.64, 0.32), this.jacketMat);
    chest.castShadow = true;
    torso.add(chest);

    const waist = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.28), this.shirtMat);
    waist.position.y = -0.34;
    waist.castShadow = true;
    torso.add(waist);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.3), this.bootMat);
    belt.position.y = -0.38;
    torso.add(belt);

    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.24), this.packMat);
    backpack.position.set(0, 0.05, 0.24);
    backpack.castShadow = true;
    torso.add(backpack);

    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.44, 8), this.accentMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.34, 0.24);
    torso.add(bedroll);

    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.05), this.accentMat);
    scarf.position.set(0.12, 0.24, 0.38);
    scarf.rotation.x = 0.4;
    torso.add(scarf);

    // Head + customizable headgear
    const head = new THREE.Group();
    head.position.set(0, 0.5, 0);
    torso.add(head);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), this.skinMat);
    skull.castShadow = true;
    head.add(skull);

    this.hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.05, 12), this.hatMat);
    this.hatBrim.position.y = 0.17;
    this.hatBrim.castShadow = true;
    head.add(this.hatBrim);

    this.hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.18, 10), this.hatMat);
    this.hatCrown.position.y = 0.26;
    this.hatCrown.castShadow = true;
    head.add(this.hatCrown);

    this.visorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.37), this.accentMat);
    this.visorMesh.position.set(0, 0.04, -0.02);
    head.add(this.visorMesh);

    const hornGeo = new THREE.ConeGeometry(0.06, 0.24, 6);
    this.hornLeft = new THREE.Mesh(hornGeo, this.accentMat);
    this.hornLeft.position.set(-0.22, 0.25, 0);
    this.hornLeft.rotation.z = 0.55;
    head.add(this.hornLeft);

    this.hornRight = new THREE.Mesh(hornGeo, this.accentMat);
    this.hornRight.position.set(0.22, 0.25, 0);
    this.hornRight.rotation.z = -0.55;
    head.add(this.hornRight);

    const makeArm = (side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group } => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.37, 0.26, 0);
      torso.add(shoulder);

      const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.16), this.shirtMat);
      upperArm.position.y = -0.14;
      upperArm.castShadow = true;
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.y = -0.3;
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.14), this.skinMat);
      forearm.position.y = -0.14;
      forearm.castShadow = true;
      elbow.add(forearm);

      return { shoulder, elbow };
    };

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    const makeLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.16, 0.72, 0);
      bodyPivot.add(hip);

      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.38, 0.2), this.pantsMat);
      thigh.position.y = -0.18;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.37;
      hip.add(knee);

      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.36, 0.17), this.pantsMat);
      shin.position.y = -0.16;
      shin.castShadow = true;
      knee.add(shin);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.26), this.bootMat);
      boot.position.set(0, -0.32, -0.04);
      boot.castShadow = true;
      knee.add(boot);

      return { hip, knee };
    };

    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    const shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(0.54, 16),
      new THREE.MeshBasicMaterial({ color: '#07110d', transparent: true, opacity: 0.44 })
    );
    shadowBlob.rotation.x = -Math.PI / 2;
    shadowBlob.position.y = 0.03;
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
    shieldBubble.position.y = 1.0;
    shieldBubble.visible = false;
    root.add(shieldBubble);

    const boostAura = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color: '#45e6ff', transparent: true, opacity: 0.78 })
    );
    boostAura.position.y = 0.95;
    boostAura.visible = false;
    root.add(boostAura);

    scene.add(root);

    this.rig = {
      root,
      bodyPivot,
      torso,
      head,
      scarf,
      leftShoulder: leftArm.shoulder,
      leftElbow: leftArm.elbow,
      rightShoulder: rightArm.shoulder,
      rightElbow: rightArm.elbow,
      leftHip: leftLeg.hip,
      leftKnee: leftLeg.knee,
      rightHip: rightLeg.hip,
      rightKnee: rightLeg.knee,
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
    this.accentMat.emissiveIntensity = id === 'temple-guardian' || id === 'futuristic-explorer' ? 0.65 : 0;
    this.hatMat.color.set(def.hatColor);
    this.skinMat.color.set(def.skinColor);

    this.hatBrim.visible = id === 'default-adventurer' || id === 'jungle-explorer';
    this.hatCrown.visible = id !== 'futuristic-explorer';
    this.visorMesh.visible = id === 'futuristic-explorer' || id === 'temple-guardian';
    this.hornLeft.visible = id === 'ancient-warrior';
    this.hornRight.visible = id === 'ancient-warrior';
  }

  getObject(): THREE.Group {
    return this.rig.root;
  }
}
