import * as THREE from 'three';
import { ForestLayout } from './types';
import { ProceduralTextureSet } from './textures';

export interface ScoutRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  lanternGlow: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
}

export interface DragonRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  legs: THREE.Mesh[];
  tailSegments: THREE.Group[];
  shadowDisc: THREE.Mesh;
  eyeMaterial: THREE.MeshStandardMaterial;
  scaleMaterial: THREE.MeshStandardMaterial;
}

export function createContactShadow(
  shadowMap: THREE.CanvasTexture,
  radius: number,
  opacity = 0.45,
): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 20);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.025;
  return mesh;
}

export function createScoutModel(textures: ProceduralTextureSet): ScoutRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const cloakMat = new THREE.MeshStandardMaterial({
    color: 0x2f7d4c,
    roughness: 0.85,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf0b849,
    roughness: 0.36,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xffd7b3,
    roughness: 0.65,
    metalness: 0.0,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x6b4024,
    roughness: 0.78,
    metalness: 0.05,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x1b1a1e,
    roughness: 0.14,
    metalness: 0.1,
  });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xf28482,
    roughness: 0.7,
    metalness: 0,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a13b,
    roughness: 0.28,
    metalness: 0.78,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe082,
    emissive: 0xffb703,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // 1. Sculpted LatheGeometry cloak body (bottom-center grounded above boots)
  const cloakPoints = [
    new THREE.Vector2(0.02, 0.24),
    new THREE.Vector2(0.42, 0.26),
    new THREE.Vector2(0.37, 0.65),
    new THREE.Vector2(0.28, 0.98),
    new THREE.Vector2(0.18, 1.06),
  ];
  const cloakGeo = new THREE.LatheGeometry(cloakPoints, 16);
  const cloakMesh = new THREE.Mesh(cloakGeo, cloakMat);
  cloakMesh.castShadow = true;
  cloakMesh.receiveShadow = true;
  bodyGroup.add(cloakMesh);

  // 2. Golden cape mantle collar
  const collarMesh = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.055, 8, 18), trimMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.y = 0.98;
  bodyGroup.add(collarMesh);

  // 3. Head + expressive face
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), skinMat);
  headMesh.position.set(0, 1.24, 0.04);
  headMesh.castShadow = true;
  bodyGroup.add(headMesh);

  // Eyes & rosy cheeks
  const eyeGeo = new THREE.SphereGeometry(0.042, 10, 10);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.09, 1.27, 0.26);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.09, 1.27, 0.26);
  bodyGroup.add(leftEye, rightEye);

  const cheekGeo = new THREE.SphereGeometry(0.038, 8, 8);
  const leftCheek = new THREE.Mesh(cheekGeo, cheekMat);
  leftCheek.position.set(-0.145, 1.21, 0.23);
  leftCheek.scale.set(1, 0.65, 0.5);
  const rightCheek = new THREE.Mesh(cheekGeo, cheekMat);
  rightCheek.position.set(0.145, 1.21, 0.23);
  rightCheek.scale.set(1, 0.65, 0.5);
  bodyGroup.add(leftCheek, rightCheek);

  // 4. Pointed storybook woodland hood
  const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.305, 14, 12), cloakMat);
  hoodBack.position.set(0, 1.28, -0.02);
  hoodBack.scale.set(1.02, 1.0, 1.05);
  bodyGroup.add(hoodBack);

  const hoodTip = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.56, 12), cloakMat);
  hoodTip.position.set(0, 1.54, -0.17);
  hoodTip.rotation.x = -0.62;
  hoodTip.castShadow = true;
  bodyGroup.add(hoodTip);

  // 5. Articulated little boots
  const bootGeo = new THREE.CapsuleGeometry(0.095, 0.14, 6, 10);
  bootGeo.rotateX(Math.PI / 2);
  const leftFoot = new THREE.Mesh(bootGeo, leatherMat);
  leftFoot.position.set(-0.15, 0.12, 0.04);
  leftFoot.castShadow = true;
  const rightFoot = new THREE.Mesh(bootGeo, leatherMat);
  rightFoot.position.set(0.15, 0.12, 0.04);
  rightFoot.castShadow = true;
  bodyGroup.add(leftFoot, rightFoot);

  // 6. Woodland backpack + rolled bedroll
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.22), leatherMat);
  pack.position.set(0, 0.72, -0.32);
  pack.castShadow = true;
  bodyGroup.add(pack);

  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.44, 12), trimMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.96, -0.33);
  bodyGroup.add(bedroll);

  // 7. Brass belt lantern
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(0.35, 0.56, 0.16);
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.08, 8), brassMat);
  lanternCap.position.y = 0.11;
  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.04, 8), brassMat);
  lanternBase.position.y = -0.09;
  const lanternGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 10), lanternGlowMat);
  lanternGroup.add(lanternCap, lanternBase, lanternGlow);
  bodyGroup.add(lanternGroup);

  // 8. Soft radial contact shadow
  const shadowDisc = createContactShadow(textures.contactShadowMap, 0.72, 0.46);
  root.add(shadowDisc);

  return {
    root,
    bodyGroup,
    leftFoot,
    rightFoot,
    lanternGlow,
    shadowDisc,
    hitFlashMaterials: [cloakMat, trimMat, skinMat],
  };
}

export function createDragonModel(textures: ProceduralTextureSet): DragonRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const scaleMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.dragonScaleMap,
    bumpMap: textures.dragonScaleBump,
    bumpScale: 0.06,
    roughness: 0.62,
    metalness: 0.08,
  });
  const bellyMaterial = new THREE.MeshStandardMaterial({
    color: 0xf4c973,
    roughness: 0.75,
    metalness: 0.04,
  });
  const hornMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff1d6,
    roughness: 0.25,
    metalness: 0.12,
  });
  const wingMembraneMat = new THREE.MeshStandardMaterial({
    color: 0xd96b27,
    roughness: 0.58,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const mouthInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x8f2431,
    roughness: 0.8,
  });
  const eyeMaterial = new THREE.MeshStandardMaterial({
    color: 0xffe066,
    emissive: 0xff9f1c,
    emissiveIntensity: 1.35,
    roughness: 0.14,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x1a0d0a,
    roughness: 0.1,
  });

  // 1. Plump sculpted dragon torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(1.38, 18, 14), scaleMaterial);
  torso.scale.set(0.95, 0.88, 1.38);
  torso.position.set(0, 1.48, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // 2. Warm ribbed belly plate
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1.18, 16, 12), bellyMaterial);
  belly.scale.set(0.84, 0.72, 1.24);
  belly.position.set(0, 1.22, 0.25);
  bodyGroup.add(belly);

  // 3. Arched scaly neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.78, 1.45, 12), scaleMaterial);
  neck.position.set(0, 2.38, 1.35);
  neck.rotation.x = 0.55;
  neck.castShadow = true;
  bodyGroup.add(neck);

  // 4. Head + hinged chomping jaw group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.95, 1.85);
  bodyGroup.add(headGroup);

  // Upper cranium & broad snout
  const skull = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.68, 1.05), scaleMaterial);
  skull.position.set(0, 0.22, 0.15);
  skull.castShadow = true;
  headGroup.add(skull);

  const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 0.95), scaleMaterial);
  upperSnout.position.set(0, 0.14, 0.96);
  upperSnout.castShadow = true;
  headGroup.add(upperSnout);

  // Cute nostrils
  const nostrilGeo = new THREE.SphereGeometry(0.08, 8, 8);
  const leftNostril = new THREE.Mesh(nostrilGeo, pupilMat);
  leftNostril.position.set(-0.24, 0.34, 1.32);
  const rightNostril = new THREE.Mesh(nostrilGeo, pupilMat);
  rightNostril.position.set(0.24, 0.34, 1.32);
  headGroup.add(leftNostril, rightNostril);

  // Upper rounded cartoon teeth
  const toothGeo = new THREE.ConeGeometry(0.095, 0.22, 6);
  for (const tx of [-0.34, -0.12, 0.12, 0.34]) {
    const tooth = new THREE.Mesh(toothGeo, hornMaterial);
    tooth.rotation.x = Math.PI;
    tooth.position.set(tx, -0.12, 1.34);
    headGroup.add(tooth);
  }

  // Expressive glowing amber eyes + pupils
  const eyeGeo = new THREE.SphereGeometry(0.21, 12, 10);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMaterial);
  leftEye.position.set(-0.48, 0.42, 0.48);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMaterial);
  rightEye.position.set(0.48, 0.42, 0.48);
  headGroup.add(leftEye, rightEye);

  const pupilGeo = new THREE.SphereGeometry(0.095, 8, 8);
  const lp = new THREE.Mesh(pupilGeo, pupilMat);
  lp.position.set(-0.54, 0.43, 0.62);
  const rp = new THREE.Mesh(pupilGeo, pupilMat);
  rp.position.set(0.54, 0.43, 0.62);
  headGroup.add(lp, rp);

  // Curved storybook horns
  const hornGeo = new THREE.ConeGeometry(0.16, 0.92, 10);
  const leftHorn = new THREE.Mesh(hornGeo, hornMaterial);
  leftHorn.position.set(-0.42, 0.82, -0.25);
  leftHorn.rotation.set(-0.68, 0, 0.25);
  const rightHorn = new THREE.Mesh(hornGeo, hornMaterial);
  rightHorn.position.set(0.42, 0.82, -0.25);
  rightHorn.rotation.set(-0.68, 0, -0.25);
  headGroup.add(leftHorn, rightHorn);

  // Hinged lower jaw
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.1, 0.22);
  headGroup.add(jawGroup);

  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 1.15), bellyMaterial);
  lowerJaw.position.set(0, -0.12, 0.52);
  jawGroup.add(lowerJaw);

  const mouthInner = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.95), mouthInteriorMat);
  mouthInner.position.set(0, 0.02, 0.52);
  jawGroup.add(mouthInner);

  for (const tx of [-0.28, 0.28]) {
    const fang = new THREE.Mesh(toothGeo, hornMaterial);
    fang.position.set(tx, 0.12, 0.98);
    jawGroup.add(fang);
  }

  // 5. Bevelled ExtrudeGeometry Wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(1.2, 0.85);
  wingShape.lineTo(2.75, 0.65);
  wingShape.lineTo(2.15, -0.45);
  wingShape.quadraticCurveTo(1.4, -0.15, 0.95, -0.68);
  wingShape.quadraticCurveTo(0.45, -0.25, 0, -0.5);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });

  const leftWing = new THREE.Group();
  leftWing.position.set(-0.95, 2.05, 0.15);
  const leftWingMesh = new THREE.Mesh(wingGeo, wingMembraneMat);
  leftWingMesh.scale.x = -1;
  leftWingMesh.rotation.y = 0.22;
  leftWingMesh.castShadow = true;
  leftWing.add(leftWingMesh);
  bodyGroup.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.95, 2.05, 0.15);
  const rightWingMesh = new THREE.Mesh(wingGeo, wingMembraneMat);
  rightWingMesh.rotation.y = -0.22;
  rightWingMesh.castShadow = true;
  rightWing.add(rightWingMesh);
  bodyGroup.add(rightWing);

  // 6. Dorsal golden ridge spines along back
  const spineGeo = new THREE.ConeGeometry(0.16, 0.42, 6);
  for (let i = 0; i < 4; i++) {
    const spine = new THREE.Mesh(spineGeo, bellyMaterial);
    spine.position.set(0, 2.6 - i * 0.12, 0.85 - i * 0.68);
    spine.rotation.x = -0.25;
    bodyGroup.add(spine);
  }

  // 7. Four sturdy dragon legs with ivory claws
  const legs: THREE.Mesh[] = [];
  const legGeo = new THREE.CylinderGeometry(0.32, 0.4, 1.15, 10);
  const legPositions: Array<[number, number, number]> = [
    [-0.86, 0.58, 0.85],
    [0.86, 0.58, 0.85],
    [-0.92, 0.58, -0.88],
    [0.92, 0.58, -0.88],
  ];
  for (const [lx, ly, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, scaleMaterial);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    bodyGroup.add(leg);
    legs.push(leg);
  }

  // 8. Multi-segment undulating spiked tail
  const tailSegments: THREE.Group[] = [];
  let parentNode: THREE.Object3D = bodyGroup;
  for (let i = 0; i < 4; i++) {
    const segGroup = new THREE.Group();
    if (i === 0) {
      segGroup.position.set(0, 1.25, -1.65);
    } else {
      segGroup.position.set(0, -0.05, -0.85);
    }
    const r = 0.52 - i * 0.1;
    const segMesh = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), scaleMaterial);
    segMesh.scale.set(1, 0.9, 1.45);
    segMesh.position.z = -0.35;
    segMesh.castShadow = true;
    segGroup.add(segMesh);

    const fin = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.34 - i * 0.04, 5),
      bellyMaterial,
    );
    fin.position.set(0, r * 0.9, -0.35);
    fin.rotation.x = -0.3;
    segGroup.add(fin);

    parentNode.add(segGroup);
    tailSegments.push(segGroup);
    parentNode = segGroup;
  }

  // 9. Large contact shadow disc
  const shadowDisc = createContactShadow(textures.contactShadowMap, 2.25, 0.52);
  root.add(shadowDisc);

  return {
    root,
    bodyGroup,
    headGroup,
    jawGroup,
    leftWing,
    rightWing,
    legs,
    tailSegments,
    shadowDisc,
    eyeMaterial,
    scaleMaterial,
  };
}

export function buildForestEnvironment(
  scene: THREE.Scene,
  layout: ForestLayout,
  textures: ProceduralTextureSet,
): {
  campfireFlame: THREE.Mesh;
  campfireLight: THREE.PointLight;
  fernGroups: THREE.Group[];
  dispose: () => void;
} {
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Expansive terrain extending smoothly into horizon fog
  const groundGeo = new THREE.CircleGeometry(125, 48);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.groundMap,
    bumpMap: textures.groundBump,
    bumpScale: 0.12,
    roughness: 0.92,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  disposables.push(groundGeo, groundMat);

  // Subtle winding sandy-ochre woodland trail ring (offset +0.025 on Y to prevent Z-fighting)
  const trailGeo = new THREE.RingGeometry(15.5, 19.2, 48);
  trailGeo.rotateX(-Math.PI / 2);
  const trailMat = new THREE.MeshStandardMaterial({
    color: 0x8b6e49,
    roughness: 0.95,
    metalness: 0,
    transparent: true,
    opacity: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.position.y = 0.025;
  trailMesh.receiveShadow = true;
  scene.add(trailMesh);
  disposables.push(trailGeo, trailMat);

  // Center glade stone circle hearth pad
  const gladeGeo = new THREE.CircleGeometry(6.2, 32);
  gladeGeo.rotateX(-Math.PI / 2);
  const gladeMat = new THREE.MeshStandardMaterial({
    color: 0x7e6b4f,
    roughness: 0.94,
    transparent: true,
    opacity: 0.35,
  });
  const glade = new THREE.Mesh(gladeGeo, gladeMat);
  glade.position.set(0, 0.02, 0.6);
  glade.receiveShadow = true;
  scene.add(glade);
  disposables.push(gladeGeo, gladeMat);

  // 2. Instanced Pine Forest (interior trees + dense perimeter timberline)
  const interiorTrees = layout.obstacles.filter((o) => o.kind === 'tree');
  const totalTrees = interiorTrees.length + layout.perimeterTrees.length;

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 2.6, 8);
  trunkGeo.translate(0, 1.3, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.barkMap,
    roughness: 0.9,
  });

  const foliage1Geo = new THREE.ConeGeometry(2.15, 3.4, 9);
  foliage1Geo.translate(0, 3.3, 0);
  const foliage2Geo = new THREE.ConeGeometry(1.7, 3.1, 9);
  foliage2Geo.translate(0, 5.1, 0);
  const foliage3Geo = new THREE.ConeGeometry(1.15, 2.5, 9);
  foliage3Geo.translate(0, 6.7, 0);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.02,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, totalTrees);
  const f1Inst = new THREE.InstancedMesh(foliage1Geo, foliageMat, totalTrees);
  const f2Inst = new THREE.InstancedMesh(foliage2Geo, foliageMat, totalTrees);
  const f3Inst = new THREE.InstancedMesh(foliage3Geo, foliageMat, totalTrees);

  trunkInst.castShadow = true;
  f1Inst.castShadow = true;
  f2Inst.castShadow = true;
  trunkInst.receiveShadow = true;
  f1Inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const pinePalette = [0x1f522e, 0x265e33, 0x194227, 0x316632, 0x224d33];

  let idx = 0;
  for (const t of interiorTrees) {
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(0, t.rotation, 0);
    dummy.scale.set(t.scale, t.scale * 1.04, t.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
    f1Inst.setMatrixAt(idx, dummy.matrix);
    f2Inst.setMatrixAt(idx, dummy.matrix);
    f3Inst.setMatrixAt(idx, dummy.matrix);

    color.setHex(pinePalette[idx % pinePalette.length]);
    f1Inst.setColorAt(idx, color);
    f2Inst.setColorAt(idx, color.clone().offsetHSL(0.01, 0.03, 0.04));
    f3Inst.setColorAt(idx, color.clone().offsetHSL(0.02, 0.05, 0.08));
    idx++;
  }

  for (const pt of layout.perimeterTrees) {
    dummy.position.set(pt.x, 0, pt.z);
    dummy.rotation.set(0, pt.rotation, 0);
    dummy.scale.set(pt.scale, pt.scale * (0.95 + pt.tint * 0.25), pt.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
    f1Inst.setMatrixAt(idx, dummy.matrix);
    f2Inst.setMatrixAt(idx, dummy.matrix);
    f3Inst.setMatrixAt(idx, dummy.matrix);

    color.setHex(pinePalette[Math.floor(pt.tint * pinePalette.length) % pinePalette.length]);
    f1Inst.setColorAt(idx, color);
    f2Inst.setColorAt(idx, color.clone().offsetHSL(0, 0.02, 0.03));
    f3Inst.setColorAt(idx, color.clone().offsetHSL(0.01, 0.04, 0.06));
    idx++;
  }

  for (const inst of [trunkInst, f1Inst, f2Inst, f3Inst]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  }
  disposables.push(trunkGeo, trunkMat, foliage1Geo, foliage2Geo, foliage3Geo, foliageMat);

  // 3. Composite Mossy Boulders & Stumps
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f7572, roughness: 0.88, metalness: 0.05 });
  const mossCapMat = new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.94 });
  const stumpTopMat = new THREE.MeshStandardMaterial({ color: 0xc29564, roughness: 0.82 });
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const sideRockGeo = new THREE.DodecahedronGeometry(0.62, 0);
  const stumpGeo = new THREE.CylinderGeometry(0.75, 0.96, 1.05, 10);
  stumpGeo.translate(0, 0.525, 0);
  disposables.push(rockMat, mossCapMat, stumpTopMat, rockGeo, sideRockGeo, stumpGeo);

  for (const ob of layout.obstacles) {
    if (ob.kind === 'boulder') {
      const grp = new THREE.Group();
      grp.position.set(ob.x, 0, ob.z);
      grp.rotation.y = ob.rotation;
      const main = new THREE.Mesh(rockGeo, rockMat);
      main.scale.set(ob.radius * 0.95, ob.radius * 0.65, ob.radius * 0.88);
      main.position.y = ob.radius * 0.45;
      main.castShadow = true;
      main.receiveShadow = true;
      grp.add(main);

      const side = new THREE.Mesh(sideRockGeo, rockMat);
      side.position.set(ob.radius * 0.55, ob.radius * 0.28, ob.radius * 0.32);
      side.scale.setScalar(ob.scale);
      side.castShadow = true;
      grp.add(side);

      const moss = new THREE.Mesh(rockGeo, mossCapMat);
      moss.scale.set(ob.radius * 0.72, ob.radius * 0.22, ob.radius * 0.68);
      moss.position.set(-0.08, ob.radius * 0.86, 0.05);
      grp.add(moss);

      scene.add(grp);
    } else if (ob.kind === 'stump' && !(ob.x === 0 && Math.abs(ob.z + 2.2) < 0.2)) {
      const grp = new THREE.Group();
      grp.position.set(ob.x, 0, ob.z);
      grp.rotation.y = ob.rotation;
      const trunk = new THREE.Mesh(stumpGeo, trunkMat);
      trunk.scale.setScalar(ob.scale);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      grp.add(trunk);

      const topDisc = new THREE.Mesh(new THREE.CircleGeometry(0.72 * ob.scale, 10), stumpTopMat);
      topDisc.rotation.x = -Math.PI / 2;
      topDisc.position.y = 1.06 * ob.scale;
      grp.add(topDisc);

      scene.add(grp);
    }
  }

  // 4. Spawn Landmark: Cozy Campfire Hearth + Tall Woodland Lantern Archway at (0, -2.2)
  const hearthGroup = new THREE.Group();
  hearthGroup.position.set(0, 0, -2.2);

  // Stone ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stone = new THREE.Mesh(sideRockGeo, rockMat);
    stone.scale.set(0.45, 0.32, 0.45);
    stone.position.set(Math.cos(a) * 0.92, 0.16, Math.sin(a) * 0.92);
    hearthGroup.add(stone);
  }
  // Crossed logs
  const logGeo = new THREE.CylinderGeometry(0.11, 0.12, 1.15, 7);
  logGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(logGeo, trunkMat);
    log.position.y = 0.16;
    log.rotation.y = (i * Math.PI) / 3;
    hearthGroup.add(log);
  }
  // Stylized glowing campfire flame
  const flameGeo = new THREE.ConeGeometry(0.42, 1.05, 7);
  flameGeo.translate(0, 0.52, 0);
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0xff6b00,
    emissiveIntensity: 2.0,
    roughness: 0.3,
  });
  const campfireFlame = new THREE.Mesh(flameGeo, flameMat);
  campfireFlame.position.y = 0.2;
  hearthGroup.add(campfireFlame);

  const campfireLight = new THREE.PointLight(0xffa43b, 3.2, 15, 1.6);
  campfireLight.position.set(0, 1.4, 0);
  hearthGroup.add(campfireLight);

  // Tall wooden lantern post beside campfire (tall silhouette landmark in initial spawn view!)
  const postMat = trunkMat;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.6, 8), postMat);
  post.position.set(-1.15, 2.3, -0.35);
  post.castShadow = true;
  hearthGroup.add(post);

  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.18, 0.18), postMat);
  crossArm.position.set(-0.62, 4.25, -0.35);
  hearthGroup.add(crossArm);

  const hangLantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffb703,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  );
  hangLantern.position.set(-0.08, 3.85, -0.35);
  hearthGroup.add(hangLantern);

  scene.add(hearthGroup);
  disposables.push(logGeo, flameGeo, flameMat);

  // 5. Hiding Fern Thickets (lush two-tier splayed emerald rosette shelter bushes)
  const fernGroups: THREE.Group[] = [];
  const fernMat = new THREE.MeshStandardMaterial({
    color: 0x2d7d3a,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const fernBrightMat = new THREE.MeshStandardMaterial({
    color: 0x4ca84c,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0);
  frondShape.quadraticCurveTo(0.46, 0.55, 0.28, 1.35);
  frondShape.lineTo(0, 1.85);
  frondShape.lineTo(-0.28, 1.35);
  frondShape.quadraticCurveTo(-0.46, 0.55, 0, 0);

  const frondGeo = new THREE.ExtrudeGeometry(frondShape, {
    depth: 0.04,
    bevelEnabled: false,
  });
  const moundGeo = new THREE.SphereGeometry(0.92, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  disposables.push(fernMat, fernBrightMat, frondGeo, moundGeo);

  for (const fern of layout.ferns) {
    const grp = new THREE.Group();
    grp.position.set(fern.x, 0, fern.z);
    grp.rotation.y = fern.rotation;

    // Soft mossy leaf mound at center
    const mound = new THREE.Mesh(moundGeo, fernMat);
    mound.scale.set(1.1, 0.42, 1.1);
    grp.add(mound);

    // Outer splayed ring of 8 lush fern fronds
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const frondPivot = new THREE.Group();
      frondPivot.rotation.y = a;
      const frond = new THREE.Mesh(frondGeo, i % 2 === 0 ? fernMat : fernBrightMat);
      frond.position.set(0, 0.08, 0.35);
      frond.rotation.x = 1.02;
      frond.scale.set(0.95, 0.88 + (i % 3) * 0.1, 1);
      frondPivot.add(frond);
      grp.add(frondPivot);
    }

    // Inner upright ring of 6 bright fern leaves
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.32;
      const frondPivot = new THREE.Group();
      frondPivot.rotation.y = a;
      const frond = new THREE.Mesh(frondGeo, fernBrightMat);
      frond.position.set(0, 0.12, 0.18);
      frond.rotation.x = 0.52;
      frond.scale.set(0.76, 0.72, 1);
      frondPivot.add(frond);
      grp.add(frondPivot);
    }

    // Subtle soft ground ring indicating a hideout spot
    const hideRingGeo = new THREE.RingGeometry(fern.radius - 0.14, fern.radius, 24);
    hideRingGeo.rotateX(-Math.PI / 2);
    const hideRingMat = new THREE.MeshBasicMaterial({
      color: 0xaef28a,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(hideRingGeo, hideRingMat);
    ring.position.y = 0.03;
    grp.add(ring);
    disposables.push(hideRingGeo, hideRingMat);

    scene.add(grp);
    fernGroups.push(grp);
  }

  return {
    campfireFlame,
    campfireLight,
    fernGroups,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function createSunberryMesh(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();

  const berryMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0xff8800,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.1,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x52b788,
    roughness: 0.75,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffe066,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const cluster = new THREE.Group();
  cluster.name = 'berryCluster';
  cluster.position.y = 0.72;

  const orbGeo = new THREE.SphereGeometry(0.26, 12, 10);
  const offsets: Array<[number, number, number]> = [
    [0, 0.16, 0],
    [-0.2, -0.06, 0.12],
    [0.2, -0.06, -0.1],
  ];
  for (const [bx, by, bz] of offsets) {
    const orb = new THREE.Mesh(orbGeo, berryMat);
    orb.position.set(bx, by, bz);
    orb.castShadow = true;
    cluster.add(orb);
  }

  // Little leafy crown
  const leafGeo = new THREE.ConeGeometry(0.16, 0.36, 5);
  for (let i = 0; i < 3; i++) {
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    const a = (i / 3) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 0.14, 0.36, Math.sin(a) * 0.14);
    leaf.rotation.z = -0.8;
    leaf.rotation.y = a;
    cluster.add(leaf);
  }
  group.add(cluster);

  // Glowing ground beacon ring
  const beacon = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.68, 24), ringMat);
  beacon.rotation.x = -Math.PI / 2;
  beacon.position.y = 0.04;
  beacon.name = 'beaconRing';
  group.add(beacon);

  const shadow = createContactShadow(textures.contactShadowMap, 0.58, 0.35);
  group.add(shadow);

  return group;
}

export function createEmberPuffMesh(): THREE.Group {
  const grp = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 12, 10),
    new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xff5400,
      emissiveIntensity: 1.9,
      roughness: 0.25,
    }),
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 10, 8),
    new THREE.MeshBasicMaterial({
      color: 0xff7b00,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );
  grp.add(core, halo);
  return grp;
}
