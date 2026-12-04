import * as THREE from 'three';
import { CharacterSkin } from '../types/game';
import {
  createBankFlagTexture,
  createBuildingFacadeTexture,
  createCapGraffitiTexture,
  createContactShadowTexture,
  createGateBannerTexture,
  createHoverboardTexture,
  createPiggyBillboardTexture,
  createRailwayTrackTexture,
  createRiverWaterTexture,
  createSignTexture,
  createStoneWallTexture,
  createTownhouseFacadeTexture,
} from './textures';

export type ObstacleKind =
  | 'barrier'
  | 'crate'
  | 'high_fence'
  | 'vehicle'
  | 'closed_gate'
  | 'money_stack'
  | 'finance_icon';

export type PowerUpKind = 'magnet' | 'double_score';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hoverboard: THREE.Group;
  shadowMesh: THREE.Mesh;
}

/**
 * Builds the iconic Subway Surfers hero (Jake):
 * Cream hoodie worn UP around the head with brown drawstrings, red neck bandana,
 * sleeveless blue denim vest over cream hoodie, SUB SURF baseball cap with red brim,
 * blue jeans, chunky cream sneakers with lime-green laces & red tongue strip,
 * plus a toggleable red-striped yellow-trimmed hoverboard.
 */
export function createCharacterModel(
  skin: CharacterSkin,
  maxAnisotropy = 4
): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.88;
  root.add(bodyGroup);

  const hoodieMat = new THREE.MeshStandardMaterial({
    color: skin.jacketColor,
    roughness: 0.72,
    metalness: 0.03,
  });
  const hoodieInnerMat = new THREE.MeshStandardMaterial({
    color: '#b5a892',
    roughness: 0.85,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: skin.vestColor,
    roughness: 0.65,
    metalness: 0.06,
  });
  const bandanaMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.65,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: skin.pantsColor,
    roughness: 0.82,
    metalness: 0.04,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: skin.shoeColor,
    roughness: 0.42,
    metalness: 0.08,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.4,
    metalness: 0.05,
  });
  const backpackMat = new THREE.MeshStandardMaterial({
    color: skin.backpackColor,
    roughness: 0.6,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.accentColor,
    roughness: 0.38,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skin.skinColor,
    roughness: 0.68,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: skin.hairColor,
    roughness: 0.85,
    metalness: 0.04,
  });
  const headgearMat = new THREE.MeshStandardMaterial({
    color: skin.headgearColor,
    roughness: 0.52,
    metalness: 0.06,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.28,
    metalness: 0.15,
  });
  const drawStringMat = new THREE.MeshStandardMaterial({
    color: '#5c4033',
    roughness: 0.85,
  });

  // 1. Torso: Cream Hoodie + Sleeveless Open Denim Vest + Pocket Flaps + Red Bandana + Drawstrings
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.6, 0.3),
    hoodieMat
  );
  torso.position.y = 0.32;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Waist hoodie hem rib
  const waistRib = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.08, 0.32),
    hoodieMat
  );
  waistRib.position.y = 0.04;
  bodyGroup.add(waistRib);

  // Sleeveless open denim vest (left, right, and back panels)
  const vestL = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.56, 0.34),
    vestMat
  );
  vestL.position.set(-0.17, 0.32, 0);
  const vestR = vestL.clone();
  vestR.position.x = 0.17;
  const vestBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.56, 0.16),
    vestMat
  );
  vestBack.position.set(0, 0.32, 0.09);

  // Denim chest pocket flaps
  const pocketL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.04), vestMat);
  pocketL.position.set(-0.16, 0.42, -0.17);
  const pocketR = pocketL.clone();
  pocketR.position.x = 0.16;
  bodyGroup.add(vestL, vestR, vestBack, pocketL, pocketR);

  // Red neck bandana V-bib
  const bandanaNeck = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.24, 4),
    bandanaMat
  );
  bandanaNeck.rotation.x = Math.PI;
  bandanaNeck.rotation.y = Math.PI / 4;
  bandanaNeck.position.set(0, 0.54, -0.12);
  bodyGroup.add(bandanaNeck);

  // Dangling dark brown hoodie drawstrings
  for (const dx of [-0.075, 0.075]) {
    const stringMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.24, 6),
      drawStringMat
    );
    stringMesh.position.set(dx, 0.43, -0.185);
    stringMesh.rotation.z = dx * -0.9;
    bodyGroup.add(stringMesh);
  }

  // Compact street backpack (subtle so denim vest back remains visible)
  const backpack = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.42, 0.18),
    backpackMat
  );
  backpack.position.set(0, 0.32, 0.24);
  backpack.castShadow = true;
  const packPatch = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.15, 0.05),
    accentMat
  );
  packPatch.position.set(0, 0.24, 0.33);
  bodyGroup.add(backpack, packPatch);

  // 2. Expressive Cartoon Head + Cream Hoodie UP Around Head + Graffiti Baseball Cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.275, 22, 18),
    skinMat
  );
  head.position.y = 0.24;
  head.castShadow = true;
  headGroup.add(head);

  // Cream hoodie dome worn UP around the back, top, and sides of the head
  const hoodOuter = new THREE.Mesh(
    new THREE.SphereGeometry(0.335, 22, 16, -Math.PI * 0.15, Math.PI * 1.3, 0, Math.PI * 0.85),
    hoodieMat
  );
  hoodOuter.position.set(0, 0.23, 0.03);
  hoodOuter.rotation.y = Math.PI / 2;
  hoodOuter.castShadow = true;
  headGroup.add(hoodOuter);

  // Soft hoodie opening rim framing the face
  const hoodRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.29, 0.058, 10, 22),
    hoodieInnerMat
  );
  hoodRim.position.set(0, 0.23, -0.09);
  hoodRim.rotation.x = 0.12;
  headGroup.add(hoodRim);

  // Brown hair tufts peeking out at left/right temples beneath the cap
  for (const side of [-1, 1] as const) {
    const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.08), hairMat);
    tuft.position.set(side * 0.23, 0.31, -0.18);
    tuft.rotation.z = side * 0.28;
    headGroup.add(tuft);
  }

  // Expressive Cartoon Eyes (warm brown irises + white sclera + catchlight + bold brows)
  const irisMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.3 });
  for (const side of [-1, 1] as const) {
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.064, 12, 12),
      whiteMat
    );
    sclera.scale.set(0.95, 1.18, 0.55);
    sclera.position.set(side * 0.095, 0.24, -0.245);

    const iris = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 10, 10),
      irisMat
    );
    iris.position.set(side * 0.095, 0.24, -0.268);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.023, 8, 8),
      darkMat
    );
    pupil.position.set(side * 0.095, 0.24, -0.282);

    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.032, 0.035),
      hairMat
    );
    brow.position.set(side * 0.098, 0.335, -0.258);
    brow.rotation.z = side * -0.08;
    headGroup.add(sclera, iris, pupil, brow);
  }

  // Friendly nose & wide cheerful smile
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), skinMat);
  nose.position.set(0, 0.2, -0.275);
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.072, 0.014, 8, 16, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.4 })
  );
  smile.position.set(0, 0.145, -0.255);
  smile.rotation.z = Math.PI;
  headGroup.add(nose, smile);

  // Headgear per skin (Jake defaults to 'cap' with SUB SURF graffiti crown + red brim)
  if (skin.accessory === 'cap' || skin.accessory === 'visor_cap') {
    const capCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.305, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: '#f5f1e6', roughness: 0.55 })
    );
    capCrown.position.set(0, 0.305, -0.01);

    const capFrontPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.18, 0.06),
      new THREE.MeshStandardMaterial({
        map: createCapGraffitiTexture(maxAnisotropy),
        roughness: 0.45,
      })
    );
    capFrontPanel.position.set(0, 0.425, -0.22);
    capFrontPanel.rotation.x = 0.22;

    const capBrim = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.285,
        0.31,
        0.04,
        20,
        1,
        false,
        -Math.PI * 0.4,
        Math.PI * 0.8
      ),
      headgearMat
    );
    capBrim.position.set(0, 0.365, -0.21);
    capBrim.rotation.y = Math.PI;
    capBrim.rotation.x = -0.14;
    headGroup.add(capCrown, capFrontPanel, capBrim);
  } else if (skin.accessory === 'beanie') {
    const beanieDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      headgearMat
    );
    beanieDome.position.set(0, 0.31, 0.02);
    beanieDome.rotation.x = 0.2;
    const beanieCuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.29, 0.055, 10, 20),
      headgearMat
    );
    beanieCuff.rotation.x = Math.PI / 2 + 0.2;
    beanieCuff.position.set(0, 0.35, 0.01);
    headGroup.add(beanieDome, beanieCuff);
  } else if (skin.accessory === 'headphones') {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.33, 0.035, 10, 22, Math.PI),
      headgearMat
    );
    band.position.set(0, 0.27, 0);
    const cupL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.07, 14),
      darkMat
    );
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.33, 0.24, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.33;
    headGroup.add(band, cupL, cupR);
  }

  // 3. Cream Hoodie Sleeves & Expressive Hands
  const buildArm = (xOffset: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOffset, 0.55, 0);
    const sleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.088, 0.29, 6, 10),
      hoodieMat
    );
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.082, 0.06, 10),
      whiteMat
    );
    cuff.position.y = -0.34;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 10), skinMat);
    hand.position.y = -0.42;
    arm.add(sleeve, cuff, hand);
    return arm;
  };
  const leftArm = buildArm(-0.35);
  const rightArm = buildArm(0.35);
  bodyGroup.add(leftArm, rightArm);

  // 4. Blue Jeans + Chunky Cream Sneakers with Lime-Green Laces & Red-Striped Tongue
  const buildLeg = (xOffset: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 0.04, 0);

    const pant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.125, 0.48, 12),
      pantsMat
    );
    pant.position.y = -0.25;
    pant.castShadow = true;

    // Loose folded jean cuff above sneaker
    const jeanCuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.155, 0.09, 12),
      pantsMat
    );
    jeanCuff.position.y = -0.47;

    // Chunky cream sneaker upper
    const shoeUpper = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.38),
      shoeMat
    );
    shoeUpper.position.set(0, -0.58, -0.05);
    shoeUpper.castShadow = true;

    // Bright lime-green fat lace/tongue pad
    const greenLaces = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.09, 0.16),
      accentMat
    );
    greenLaces.position.set(0, -0.51, -0.12);
    greenLaces.rotation.x = 0.25;

    // Tall cream tongue with red center stripe
    const tongue = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.16, 0.06),
      shoeMat
    );
    tongue.position.set(0, -0.43, -0.15);
    tongue.rotation.x = -0.18;
    const tongueRedStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.14, 0.065),
      bandanaMat
    );
    tongueRedStripe.position.copy(tongue.position);
    tongueRedStripe.rotation.copy(tongue.rotation);

    // Cream rubber sole & toe cap
    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.075, 0.42),
      whiteMat
    );
    sole.position.set(0, -0.68, -0.06);

    leg.add(pant, jeanCuff, shoeUpper, greenLaces, tongue, tongueRedStripe, sole);
    return leg;
  };

  const leftLeg = buildLeg(-0.155);
  const rightLeg = buildLeg(0.155);
  bodyGroup.add(leftLeg, rightLeg);

  // 5. Iconic Red-Striped, Yellow-Trimmed Hoverboard
  const hoverboard = new THREE.Group();
  hoverboard.position.set(0, 0.1, 0);
  const deckTex = createHoverboardTexture(maxAnisotropy);
  const boardDeck = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.075, 1.85),
    [
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3 }),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3 }),
      new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.35 }),
      new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3 }),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3 }),
    ]
  );
  boardDeck.castShadow = true;

  // Rounded front & tail board tips
  const tipGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.074, 16);
  const tipMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3 });
  const frontTip = new THREE.Mesh(tipGeo, tipMat);
  frontTip.position.set(0, 0, -0.92);
  const backTip = new THREE.Mesh(tipGeo, tipMat);
  backTip.position.set(0, 0, 0.92);
  hoverboard.add(boardDeck, frontTip, backTip);
  hoverboard.visible = false;
  root.add(hoverboard);

  // 6. Ground Contact Shadow
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 1.45),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hoverboard,
    shadowMesh,
  };
}

export interface TeacherRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  stickGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
}

/**
 * Builds the pursuing Teacher 3D character carrying a wooden stick (tongkat kayu):
 * Navy formal blazer, white collared shirt, red necktie, dark slacks, leather belt with brass buckle,
 * spectacles, stern brows, mustache, and a tapered wooden stick in the right hand.
 */
export function createTeacherChaserModel(): TeacherRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.96;
  root.add(bodyGroup);

  const blazerMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.68,
    metalness: 0.06,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.5,
  });
  const tieMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.55,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.78,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#eab68b',
    roughness: 0.66,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.38,
    metalness: 0.14,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.3,
    metalness: 0.75,
  });
  const woodStickMat = new THREE.MeshStandardMaterial({
    color: '#854d0e',
    roughness: 0.72,
    metalness: 0.04,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: '#451a03',
    roughness: 0.85,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#090d16',
    roughness: 0.25,
    metalness: 0.25,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.35,
  });

  // 1. Torso: White Shirt + Navy Blazer + Red Tie + Belt
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.68, 0.34),
    blazerMat
  );
  torso.position.y = 0.34;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const shirtFront = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.54, 0.04),
    shirtMat
  );
  shirtFront.position.set(0, 0.38, -0.165);
  bodyGroup.add(shirtFront);

  const tieBody = new THREE.Mesh(
    new THREE.ConeGeometry(0.055, 0.34, 4),
    tieMat
  );
  tieBody.rotation.x = Math.PI;
  tieBody.rotation.y = Math.PI / 4;
  tieBody.position.set(0, 0.36, -0.195);
  bodyGroup.add(tieBody);

  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(0.59, 0.075, 0.35),
    gripMat
  );
  belt.position.y = 0.03;
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.085, 0.05),
    brassMat
  );
  buckle.position.set(0, 0.03, -0.17);
  bodyGroup.add(belt, buckle);

  // Blazer lapels
  for (const side of [-1, 1] as const) {
    const lapel = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.38, 0.045),
      blazerMat
    );
    lapel.position.set(side * 0.13, 0.44, -0.175);
    lapel.rotation.z = side * -0.16;
    bodyGroup.add(lapel);
  }

  // 2. Head: Stern Teacher Face, Combed Hair, Spectacles, Brows, Mustache
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.74, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 20, 16),
    skinMat
  );
  head.position.y = 0.24;
  head.castShadow = true;
  headGroup.add(head);

  // Combed hair crown & sideburns
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.285, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hairMat
  );
  hairTop.position.set(0, 0.27, 0.02);
  hairTop.rotation.x = 0.18;
  headGroup.add(hairTop);

  // Stern eyes + spectacles + brows
  for (const side of [-1, 1] as const) {
    const eyeWhite = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 10, 10),
      whiteMat
    );
    eyeWhite.scale.set(0.95, 1.0, 0.55);
    eyeWhite.position.set(side * 0.095, 0.25, -0.245);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 8, 8),
      darkMat
    );
    pupil.position.set(side * 0.095, 0.25, -0.27);

    const glassRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.072, 0.013, 8, 16),
      darkMat
    );
    glassRim.position.set(side * 0.095, 0.25, -0.272);

    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.032, 0.035),
      hairMat
    );
    brow.position.set(side * 0.095, 0.34, -0.255);
    brow.rotation.z = side * 0.24; // Stern angled brow

    headGroup.add(eyeWhite, pupil, glassRim, brow);
  }
  const glassBridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.015, 0.02),
    darkMat
  );
  glassBridge.position.set(0, 0.255, -0.272);
  headGroup.add(glassBridge);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), skinMat);
  nose.position.set(0, 0.21, -0.275);
  const mustache = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.042, 0.045),
    hairMat
  );
  mustache.position.set(0, 0.165, -0.265);
  headGroup.add(nose, mustache);

  // 3. Arms + Multi-part Wooden Stick (Tongkat Kayu) in Right Hand
  const buildTeacherArm = (xOffset: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOffset, 0.6, 0);
    const sleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.092, 0.31, 6, 10),
      blazerMat
    );
    sleeve.position.y = -0.19;
    sleeve.castShadow = true;
    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.085, 0.055, 10),
      shirtMat
    );
    cuff.position.y = -0.36;
    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.084, 10, 10),
      skinMat
    );
    hand.position.y = -0.44;
    arm.add(sleeve, cuff, hand);
    return arm;
  };
  const leftArm = buildTeacherArm(-0.39);
  const rightArm = buildTeacherArm(0.39);
  bodyGroup.add(leftArm, rightArm);

  // Multi-part wooden stick held in teacher's right hand extending forward
  const stickGroup = new THREE.Group();
  stickGroup.position.set(0, -0.45, -0.05);
  stickGroup.rotation.x = Math.PI * 0.42;

  const stickShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.046, 1.45, 10),
    woodStickMat
  );
  stickShaft.position.y = -0.52;
  stickShaft.castShadow = true;

  const stickGrip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.052, 0.26, 10),
    gripMat
  );
  stickGrip.position.y = 0.04;

  const stickFerrule = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.03, 0.09, 10),
    brassMat
  );
  stickFerrule.position.y = -1.24;

  stickGroup.add(stickShaft, stickGrip, stickFerrule);
  rightArm.add(stickGroup);

  // 4. Dark Trousers & Polished Shoes
  const buildTeacherLeg = (xOffset: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 0.04, 0);

    const pant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.105, 0.62, 12),
      pantsMat
    );
    pant.position.y = -0.31;
    pant.castShadow = true;

    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.14, 0.36),
      shoeMat
    );
    shoe.position.set(0, -0.68, -0.06);
    shoe.castShadow = true;

    leg.add(pant, shoe);
    return leg;
  };
  const leftLeg = buildTeacherLeg(-0.165);
  const rightLeg = buildTeacherLeg(0.165);
  bodyGroup.add(leftLeg, rightLeg);

  // 5. Ground Contact Shadow
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.55),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    stickGroup,
    shadowMesh,
  };
}

export function createCityChunk(
  chunkIndex: number,
  chunkLength: number,
  maxAnisotropy: number
): THREE.Group {
  const group = new THREE.Group();

  // 1. 3-Lane Railway Gravel Ballast & Wooden Sleeper Track Bed
  const trackTex = createRailwayTrackTexture(maxAnisotropy);
  const trackBed = new THREE.Mesh(
    new THREE.PlaneGeometry(9.0, chunkLength),
    new THREE.MeshStandardMaterial({
      map: trackTex,
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  trackBed.rotation.x = -Math.PI / 2;
  trackBed.receiveShadow = true;
  group.add(trackBed);

  // 6 Gleaming Physical 3D Steel Rails along [-2.6, 0, +2.6]
  const railMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.25,
    metalness: 0.85,
  });
  for (const laneCenterX of [-2.6, 0, 2.6]) {
    for (const offset of [-0.62, 0.62]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.09, chunkLength),
        railMat
      );
      rail.position.set(laneCenterX + offset, 0.045, 0);
      group.add(rail);
    }
  }

  // 2. Stone Retaining Curbs flanking the 3 Railway Tracks + Stone Urns with Bushes
  const stoneTex = createStoneWallTexture(maxAnisotropy);
  const stoneWallMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    roughness: 0.8,
  });
  const copingMat = new THREE.MeshStandardMaterial({
    color: '#d6cbb8',
    roughness: 0.72,
  });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.72 });
  const hedgeLightMat = new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.68 });

  for (const s of [-1, 1] as const) {
    const curbWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.56, chunkLength),
      stoneWallMat
    );
    curbWall.position.set(s * 4.82, 0.28, 0);
    curbWall.receiveShadow = true;
    curbWall.castShadow = true;

    const coping = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.14, chunkLength),
      copingMat
    );
    coping.position.set(s * 4.82, 0.6, 0);
    group.add(curbWall, coping);

    // Ornamental stone urn planters with round green bushes along curb
    for (const zOff of [-10, 0, 10]) {
      const urnBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.22, 0.42, 12),
        copingMat
      );
      urnBase.position.set(s * 4.82, 0.88, zOff);
      const urnRim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.32, 0.1, 12),
        copingMat
      );
      urnRim.position.set(s * 4.82, 1.12, zOff);
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.46, 1),
        zOff === 0 ? hedgeLightMat : hedgeMat
      );
      bush.position.set(s * 4.82, 1.48, zOff);
      bush.castShadow = true;
      group.add(urnBase, urnRim, bush);
    }
  }

  // 3. Lush Bright-Green Park Lawns & Winding Sparkling Blue River
  const lawnMat = new THREE.MeshStandardMaterial({
    color: '#4ade80',
    roughness: 0.85,
  });
  const leftLawn = new THREE.Mesh(new THREE.PlaneGeometry(52, chunkLength), lawnMat);
  leftLawn.rotation.x = -Math.PI / 2;
  leftLawn.position.set(-30.5, 0.16, 0);
  leftLawn.receiveShadow = true;
  const rightLawn = leftLawn.clone();
  rightLawn.position.x = 30.5;
  group.add(leftLawn, rightLawn);

  // Winding river stream running along both park edges
  const riverTex = createRiverWaterTexture(maxAnisotropy);
  const riverMat = new THREE.MeshStandardMaterial({
    map: riverTex,
    roughness: 0.22,
    metalness: 0.12,
  });
  const riverBankMat = new THREE.MeshStandardMaterial({
    color: '#d6cbb8',
    roughness: 0.82,
  });
  for (const s of [-1, 1] as const) {
    const curveShift = Math.sin((chunkIndex + (s === 1 ? 1.5 : 0)) * 1.1) * 1.1;
    const riverX = s * (8.4 + curveShift);
    const riverSkew = s * Math.cos(chunkIndex * 1.1) * 0.12;

    const riverBed = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, chunkLength + 2),
      riverMat
    );
    riverBed.rotation.x = -Math.PI / 2;
    riverBed.rotation.z = riverSkew;
    riverBed.position.set(riverX, 0.19, 0);

    const bank = new THREE.Mesh(
      new THREE.PlaneGeometry(3.7, chunkLength + 2),
      riverBankMat
    );
    bank.rotation.x = -Math.PI / 2;
    bank.rotation.z = riverSkew;
    bank.position.set(riverX, 0.175, 0);
    group.add(bank, riverBed);
  }

  // 4. Vintage Blue-Grey Park Streetlamps with Bank Banner Flags & Wooden Benches
  const poleMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.65,
    roughness: 0.35,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#facc15',
    emissiveIntensity: 0.9,
  });
  const bankFlagTex = createBankFlagTexture(maxAnisotropy);
  const flagMat = new THREE.MeshStandardMaterial({
    map: bankFlagTex,
    side: THREE.DoubleSide,
    roughness: 0.45,
  });

  for (const zOff of [-7, 7]) {
    for (const s of [-1, 1] as const) {
      const lamp = new THREE.Group();
      lamp.position.set(s * 5.65, 0.16, zOff);
      const poleBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.2, 0.7, 10),
        poleMat
      );
      poleBase.position.y = 0.35;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.1, 4.3, 8),
        poleMat
      );
      pole.position.y = 2.4;
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.42, 8), bulbMat);
      lantern.position.y = 4.7;
      const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 8), poleMat);
      lanternCap.position.y = 5.0;

      // Subtle Bank flag pennant on one side
      const flagArm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.05, 0.05), poleMat);
      flagArm.position.set(-s * 0.42, 3.55, 0);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 1.05), flagMat);
      flag.position.set(-s * 0.44, 2.98, 0);

      lamp.add(poleBase, pole, lantern, lanternCap, flagArm, flag);
      group.add(lamp);
    }
  }

  // Wooden park bench beside the river
  const benchSide: -1 | 1 = chunkIndex % 2 === 0 ? 1 : -1;
  const bench = new THREE.Group();
  bench.position.set(benchSide * 10.6, 0.16, -4);
  bench.rotation.y = benchSide === 1 ? -Math.PI / 2 : Math.PI / 2;
  const woodBenchMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75 });
  const ironBenchMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.4 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.12, 0.62), woodBenchMat);
  seat.position.y = 0.48;
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.5, 0.1), woodBenchMat);
  backrest.position.set(0, 0.82, -0.26);
  for (const bx of [-0.75, 0.75]) {
    const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.56), ironBenchMat);
    bLeg.position.set(bx, 0.24, 0);
    bench.add(bLeg);
  }
  bench.add(seat, backrest);
  group.add(bench);

  // 5. Lush Rounded Park Trees & Tall Evergreen Pines
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.88 });
  const pineMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.78 });
  for (const zOff of [-10, 4]) {
    for (const s of [-1, 1] as const) {
      const tree = new THREE.Group();
      tree.position.set(s * (11.2 + ((chunkIndex + (s > 0 ? 1 : 0)) % 2) * 1.4), 0.16, zOff);
      const isPine = (chunkIndex + Math.abs(zOff) + (s > 0 ? 1 : 0)) % 3 === 0;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.2, 8), trunkMat);
      trunk.position.y = 1.1;
      tree.add(trunk);

      if (isPine) {
        const cone1 = new THREE.Mesh(new THREE.ConeGeometry(1.35, 2.6, 8), pineMat);
        cone1.position.y = 2.9;
        cone1.castShadow = true;
        const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.2, 8), hedgeMat);
        cone2.position.y = 4.2;
        tree.add(cone1, cone2);
      } else {
        const crown1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 1), hedgeMat);
        crown1.position.y = 2.85;
        crown1.castShadow = true;
        const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), hedgeLightMat);
        crown2.position.set(0.32, 3.65, 0.15);
        tree.add(crown1, crown2);
      }
      group.add(tree);
    }
  }

  // 6. Classic Tan-Brick Gabled School & Library Townhouses + Distant Pale Cyan Skyscrapers
  const bankSignTex = createSignTexture(
    'STUDENT RUNNER',
    'AYO BELAJAR · RAIH PRESTASI',
    '#1d4ed8',
    '#facc15',
    maxAnisotropy
  );
  const biSignTex = createSignTexture(
    'RUANG BELAJAR',
    'MATERI & KUIS INTERAKTIF',
    '#1e3a8a',
    '#38bdf8',
    maxAnisotropy
  );
  const ojkSignTex = createSignTexture(
    'PERPUSTAKAAN',
    'PUSAT LITERASI & ILMU',
    '#312e81',
    '#34d399',
    maxAnisotropy
  );
  const townhouseTex = createTownhouseFacadeTexture(maxAnisotropy);
  const roofSlateMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.72,
    metalness: 0.15,
  });

  const buildTownhouse = (
    side: -1 | 1,
    zPos: number,
    height: number,
    signTex: THREE.CanvasTexture
  ) => {
    const hGroup = new THREE.Group();
    hGroup.position.set(side * 15.2, 0.16, zPos);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, height, 8.2),
      new THREE.MeshStandardMaterial({ map: townhouseTex, roughness: 0.68 })
    );
    body.position.y = height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    hGroup.add(body);

    // Steep gabled roof prism (4-sided pyramid stretched as gable)
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.3, 3.6, 4), roofSlateMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(0.9, 1, 1.18);
    roof.position.y = height + 1.8;
    hGroup.add(roof);

    // Classic Bank / BI / OJK signboard on townhouse facade
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.7),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.3 })
    );
    sign.position.set(-side * 3.16, 3.8, 0);
    sign.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    hGroup.add(sign);

    group.add(hGroup);
  };

  const buildDistantSkyscraper = (
    side: -1 | 1,
    zPos: number,
    height: number,
    baseColor: string
  ) => {
    const skyTex = createBuildingFacadeTexture(baseColor, '#e0f2fe', maxAnisotropy);
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, height, 8.6),
      new THREE.MeshStandardMaterial({ map: skyTex, roughness: 0.45, metalness: 0.1 })
    );
    tower.position.set(side * 22.8, height / 2, zPos);
    group.add(tower);
  };

  const landmarkMode = chunkIndex % 4;
  if (landmarkMode === 0) {
    buildTownhouse(1, -2, 8.5, bankSignTex);
    buildDistantSkyscraper(-1, -4, 24, '#bae6fd');
    buildDistantSkyscraper(1, 9, 26, '#93c5fd');
  } else if (landmarkMode === 1) {
    buildTownhouse(-1, 3, 9.2, biSignTex);
    buildDistantSkyscraper(-1, -8, 28, '#bae6fd');
    buildDistantSkyscraper(1, 2, 22, '#7dd3fc');
  } else if (landmarkMode === 2) {
    buildTownhouse(1, 4, 8.8, ojkSignTex);
    buildDistantSkyscraper(-1, 5, 25, '#93c5fd');
    buildDistantSkyscraper(1, -8, 27, '#bae6fd');
  } else {
    buildTownhouse(-1, -3, 8.4, bankSignTex);
    buildDistantSkyscraper(-1, 8, 23, '#7dd3fc');
    buildDistantSkyscraper(1, -3, 25, '#bae6fd');
  }

  // Golden-framed "AYO MENABUNG!" Piggy-Bank Billboard on right park lawn every 2nd chunk
  if (chunkIndex % 2 === 0) {
    const piggyBillboardTex = createPiggyBillboardTexture(maxAnisotropy);
    const billboard = new THREE.Group();
    billboard.position.set(10.8, 0.16, 6.5);
    billboard.rotation.y = -0.38;
    const frameGoldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.3,
      metalness: 0.6,
    });
    const legMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.5,
      metalness: 0.6,
    });
    for (const lx of [-1.5, 1.5]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 2.2, 10), legMat);
      leg.position.set(lx, 1.1, 0);
      billboard.add(leg);
    }
    const boardCase = new THREE.Mesh(new THREE.BoxGeometry(4.3, 2.5, 0.24), frameGoldMat);
    boardCase.position.y = 3.2;
    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(4.0, 2.2),
      new THREE.MeshStandardMaterial({ map: piggyBillboardTex, roughness: 0.3 })
    );
    boardFace.position.set(0, 3.2, 0.14);
    const boardBack = boardFace.clone();
    boardBack.position.z = -0.14;
    boardBack.rotation.y = Math.PI;
    billboard.add(boardCase, boardFace, boardBack);
    group.add(billboard);
  }

  return group;
}

/**
 * Fluffy sunlit 3D sky cloud cluster for background atmosphere.
 */
export function createSkyCloudGroup(): THREE.Group {
  const g = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e0f2fe',
    emissiveIntensity: 0.22,
    roughness: 0.95,
  });
  const puffs: [number, number, number, number][] = [
    [0, 0, 0, 2.4],
    [-1.9, -0.3, 0.2, 1.75],
    [1.9, -0.35, -0.15, 1.85],
    [0.7, 0.9, 0.1, 1.65],
    [-0.9, 0.75, -0.1, 1.45],
  ];
  for (const [x, y, z, r] of puffs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
    m.position.set(x, y, z);
    g.add(m);
  }
  return g;
}

export function createObstacleModel(kind: ObstacleKind): {
  group: THREE.Group;
  mustSlide: boolean;
  jumpable: boolean;
  height: number;
} {
  const group = new THREE.Group();

  if (kind === 'barrier') {
    const legMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.5,
      metalness: 0.6,
    });
    const beamMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.4,
      metalness: 0.1,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.45,
    });
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.5), legMat);
    legL.position.set(-0.85, 0.475, 0);
    const legR = legL.clone();
    legR.position.x = 0.85;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.42, 0.22), beamMat);
    beam.position.y = 0.72;
    beam.castShadow = true;
    const stripe1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.43, 0.24),
      stripeMat
    );
    stripe1.position.set(-0.45, 0.72, 0);
    const stripe2 = stripe1.clone();
    stripe2.position.x = 0.45;
    group.add(legL, legR, beam, stripe1, stripe2);
    return { group, mustSlide: false, jumpable: true, height: 0.98 };
  }

  if (kind === 'crate') {
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      roughness: 0.8,
      metalness: 0.05,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.3,
      metalness: 0.8,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.05, 1.3), woodMat);
    box.position.y = 0.525;
    box.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.35), ironMat);
    band.position.y = 0.525;
    const lock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        metalness: 0.85,
        roughness: 0.2,
      })
    );
    lock.rotation.x = Math.PI / 2;
    lock.position.set(0, 0.525, 0.68);
    group.add(box, band, lock);
    return { group, mustSlide: false, jumpable: true, height: 1.08 };
  }

  if (kind === 'high_fence') {
    const postMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      metalness: 0.65,
      roughness: 0.35,
    });
    const warnMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.4,
      metalness: 0.15,
    });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.35, 0.25), postMat);
    postL.position.set(-0.98, 1.175, 0);
    const postR = postL.clone();
    postR.position.x = 0.98;
    const topPanel = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.95, 0.28),
      warnMat
    );
    topPanel.position.y = 1.78;
    topPanel.castShadow = true;
    const arrowBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.18, 0.32),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#94a3b8',
        emissiveIntensity: 0.2,
      })
    );
    arrowBar.position.y = 1.45;
    group.add(postL, postR, topPanel, arrowBar);
    return { group, mustSlide: true, jumpable: false, height: 2.35 };
  }

  if (kind === 'vehicle') {
    // Classic Subway Surfers Passenger Train Coach
    const silverMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.32,
      metalness: 0.35,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.28,
      metalness: 0.25,
    });
    const blueStripeMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.35,
      metalness: 0.25,
    });
    const redBumperMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.4,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.18,
      metalness: 0.3,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.95, 3.6), silverMat);
    body.position.y = 1.18;
    body.castShadow = true;

    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.96, 3.62, 14), roofMat);
    roof.rotation.x = Math.PI / 2;
    roof.scale.set(1, 1, 0.45);
    roof.position.y = 2.15;

    const blueBand = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.38, 3.64), blueStripeMat);
    blueBand.position.y = 1.12;

    const frontCabWindow = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 0.1), glassMat);
    frontCabWindow.position.set(0, 1.72, 1.81);

    const cowCatcher = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.35, 0.32), redBumperMat);
    cowCatcher.position.set(0, 0.32, 1.75);
    const whiteBumperStripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.35), roofMat);
    whiteBumperStripe.position.set(0, 0.32, 1.76);

    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 1.0,
    });
    const headlightL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 12), headlightMat);
    headlightL.rotation.x = Math.PI / 2;
    headlightL.position.set(-0.62, 0.72, 1.82);
    const headlightR = headlightL.clone();
    headlightR.position.x = 0.62;

    group.add(
      body,
      roof,
      blueBand,
      frontCabWindow,
      cowCatcher,
      whiteBumperStripe,
      headlightL,
      headlightR
    );
    return { group, mustSlide: false, jumpable: false, height: 2.35 };
  }

  if (kind === 'closed_gate') {
    // Open Red Cargo Train Boxcar (matching left train in Subway Surfers screenshot)
    const redMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.45,
      metalness: 0.15,
    });
    const woodDeckMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.72,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const undercarriageMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.45, 3.5), undercarriageMat);
    deck.position.y = 0.35;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 3.35), woodDeckMat);
    floor.position.y = 0.62;

    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 3.5), redMat);
    sideL.position.set(-0.88, 1.12, 0);
    sideL.castShadow = true;
    const sideR = sideL.clone();
    sideR.position.x = 0.88;

    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.15, 0.18), redMat);
    frontWall.position.set(0, 1.12, 1.66);
    const backWall = frontWall.clone();
    backWall.position.z = -1.66;

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.32, 0.25), redMat);
    bumper.position.set(0, 0.34, 1.75);
    const bumperStripe = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.33, 0.27), whiteMat);
    bumperStripe.position.set(0, 0.34, 1.76);

    group.add(deck, floor, sideL, sideR, frontWall, backWall, bumper, bumperStripe);
    return { group, mustSlide: false, jumpable: false, height: 1.75 };
  }

  if (kind === 'money_stack') {
    const bookColors = ['#2563eb', '#dc2626', '#059669'];
    const pagesMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.7,
    });
    for (let i = 0; i < 3; i++) {
      const coverMat = new THREE.MeshStandardMaterial({
        color: bookColors[i % bookColors.length],
        roughness: 0.55,
      });
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(1.52 - i * 0.14, 0.32, 0.98),
        coverMat
      );
      cover.position.y = 0.16 + i * 0.32;
      cover.castShadow = true;
      const pages = new THREE.Mesh(
        new THREE.BoxGeometry(1.44 - i * 0.14, 0.24, 0.92),
        pagesMat
      );
      pages.position.set(0.05, cover.position.y, 0);
      group.add(cover, pages);
    }
    return { group, mustSlide: false, jumpable: true, height: 0.96 };
  }

  const standMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.7,
    roughness: 0.3,
  });
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.65, 0.16, 14),
    standMat
  );
  base.position.y = 0.08;
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10),
    standMat
  );
  stem.position.y = 0.35;
  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.25,
      metalness: 0.75,
      emissive: '#854d0e',
      emissiveIntensity: 0.35,
    })
  );
  diamond.position.y = 0.85;
  diamond.castShadow = true;
  group.add(base, stem, diamond);
  return { group, mustSlide: false, jumpable: true, height: 1.1 };
}

export function createCoinModel(): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    roughness: 0.22,
    metalness: 0.88,
    emissive: '#78350f',
    emissiveIntensity: 0.2,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    roughness: 0.3,
    metalness: 0.8,
  });
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18),
    goldMat
  );
  disc.rotation.x = Math.PI / 2;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.04, 8, 18),
    innerMat
  );
  ring.position.z = 0.05;
  const ringBack = ring.clone();
  ringBack.position.z = -0.05;
  g.add(disc, ring, ringBack);
  return g;
}

export function createPowerUpModel(kind: PowerUpKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'magnet') {
    const redMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.3,
      metalness: 0.6,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.2,
      metalness: 0.9,
    });
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.11, 10, 18, Math.PI),
      redMat
    );
    const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), tipMat);
    tipL.position.set(-0.36, -0.1, 0);
    const tipR = tipL.clone();
    tipR.position.x = 0.36;
    g.add(arch, tipL, tipR);
    return g;
  }

  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.46, 0),
    new THREE.MeshStandardMaterial({
      color: '#a855f7',
      roughness: 0.2,
      metalness: 0.75,
      emissive: '#6b21a8',
      emissiveIntensity: 0.45,
    })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.045, 8, 24),
    new THREE.MeshStandardMaterial({
      color: '#facc15',
      metalness: 0.8,
      roughness: 0.2,
    })
  );
  ring.rotation.x = Math.PI / 3;
  g.add(star, ring);
  return g;
}

const GATE_THEMES: { theme: string; accent: string; title: string }[] = [
  { theme: '#0284c7', accent: '#facc15', title: 'SIAP JAWAB SOAL #1!' },
  { theme: '#059669', accent: '#fde047', title: 'SIAP JAWAB SOAL #2!' },
  { theme: '#7c3aed', accent: '#38bdf8', title: 'SIAP JAWAB SOAL #3!' },
  { theme: '#d97706', accent: '#fef08a', title: 'SIAP JAWAB SOAL #4!' },
  { theme: '#e11d48', accent: '#fde047', title: 'SOAL TERAKHIR #5!' },
];

/**
 * Curved dark-green park archway bridge spanning all 3 railway tracks.
 * Crossing Z=0 triggers the timed 30-second quiz question.
 */
export function createPassThroughGateModel(
  gateNumber: number,
  maxAnisotropy: number
): THREE.Group {
  const g = new THREE.Group();
  const palette = GATE_THEMES[(gateNumber - 1) % GATE_THEMES.length];

  const archGreenMat = new THREE.MeshStandardMaterial({
    color: '#166534',
    roughness: 0.42,
    metalness: 0.45,
  });
  const stonePierMat = new THREE.MeshStandardMaterial({
    color: '#cbbba0',
    roughness: 0.75,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: palette.theme,
    emissive: palette.theme,
    emissiveIntensity: 0.6,
    roughness: 0.22,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    emissive: palette.accent,
    emissiveIntensity: 0.5,
    roughness: 0.25,
  });

  // Stone base piers + dark green iron arch columns outside all 3 tracks
  for (const side of [-1, 1] as const) {
    const basePier = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 2.3, 1.15),
      stonePierMat
    );
    basePier.position.set(side * 4.75, 1.15, 0);
    basePier.castShadow = true;

    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 3.6, 0.8),
      archGreenMat
    );
    pillar.position.set(side * 4.65, 3.9, 0);
    pillar.castShadow = true;

    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 3.4, 0.84),
      glowMat
    );
    strip.position.set(side * 4.3, 3.85, 0);

    g.add(basePier, pillar, strip);
  }

  // Curved dark-green park iron archway across the top
  const ironArch = new THREE.Mesh(
    new THREE.TorusGeometry(4.7, 0.45, 10, 28, Math.PI),
    archGreenMat
  );
  ironArch.position.set(0, 4.95, 0);
  ironArch.scale.set(1.0, 0.42, 1.25);
  g.add(ironArch);

  // Double-sided glowing banner sign mounted cleanly on the park arch
  const bannerTex = createGateBannerTexture(
    `GERBANG ${gateNumber} / 5`,
    palette.title,
    palette.theme,
    palette.accent,
    maxAnisotropy
  );
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.25,
    metalness: 0.12,
  });
  const bannerBacking = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 2.05, 0.26),
    accentMat
  );
  bannerBacking.position.set(0, 5.45, 0);

  const frontSign = new THREE.Mesh(new THREE.PlaneGeometry(8.1, 1.85), bannerMat);
  frontSign.position.set(0, 5.45, 0.15);

  const backSign = new THREE.Mesh(new THREE.PlaneGeometry(8.1, 1.85), bannerMat);
  backSign.position.set(0, 5.45, -0.15);
  backSign.rotation.y = Math.PI;

  // Flat illuminated track threshold line (zero collision height)
  const roadStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(8.8, 0.55),
    new THREE.MeshBasicMaterial({
      color: palette.accent,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    })
  );
  roadStrip.rotation.x = -Math.PI / 2;
  roadStrip.position.set(0, 0.025, 0);

  g.add(bannerBacking, frontSign, backSign, roadStrip);
  return g;
}
