import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ASSEMBLY_3D, FINISH_3D } from "../theme.js";
import { formatFeet } from "../lib/format.js";
import { openingsFor, wallLength, wallPieces } from "../lib/geom.js";
import { pieceOutline, wallJoints } from "../build/joins.js";
import { LAYER_IDS, wallLayerId } from "../layers.js";
import { planToScene, sceneToPlan } from "../build/space.js";
import { SETBACKS } from "../site/design.js";
import { plainPlaceLabel } from "../electrical/design.js";
import { isFutureShown } from "./visibility.js";
import { offsetSegment, planDimensions } from "./dimensions.js";
import { createClerestoryRoof, createRoofGeometry, roofFootprints } from "./roof.js";
import { platformRect, roofAt } from "../build/roofShape.js";
import { greenhouseRoofs } from "../build/greenhouse.js";
import { clerestoryBox, clerestoryGeometry } from "../build/clerestory.js";
import { roomGroundLine } from "../build/annotations.js";
import { furnitureHeight } from "../build/scaleFigures.js";
import { isFurnishing } from "../build/furnish.js";
import { furnishingModel } from "./furnish3d.js";
import { createSunRig } from "./sun3d.js";
import { ceilingHeight, skylightBuild, skylightFootprint } from "../build/skylights.js";
import { awningPieces } from "../build/awnings.js";
import { foldingPanels } from "../build/catalog.js";
import { areaKind, boundsOf, nearRoom } from "../build/areas.js";

/**
 * 3D model. Plan +x (east) is Three.js +X, plan +y (north) is Three.js −Z,
 * and height is Three.js +Y. The default camera sits south of the house
 * so the rammed-earth wall is in front.
 *
 * Build mode can edit this view with the same plan gestures. Orbit mode
 * looks around. Cutaway caps the walls so the rooms stay visible.
 */
function pixelCap(canvas) {
  const area = canvas.clientWidth * canvas.clientHeight;
  const cap = area > 700_000 ? 1.25 : 1.5;
  return Math.min(window.devicePixelRatio || 1, cap);
}

export function createView3d(canvas, initialHouse) {
  let house = initialHouse;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (error) {
    return failedView(String(error));
  }
  if (!renderer.getContext()) return failedView("WebGL is not available in this browser.");
  // Lets the memory checks read renderer.info in a dev build.
  if (import.meta.env?.DEV) window.__houseRenderer = renderer;

  renderer.setPixelRatio(pixelCap(canvas));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0xd5e3ea, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd5e3ea);
  scene.fog = new THREE.Fog(0xd5e3ea, 180, 900);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2500);
  camera.position.set(-24, 28, 46);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(34, 6, -14);
  controls.enableDamping = true;
  controls.dampingFactor = 0.16;
  controls.zoomToCursor = true;
  controls.zoomSpeed = 1.8;
  controls.panSpeed = 1.15;
  controls.rotateSpeed = 0.9;
  controls.screenSpacePanning = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  controls.minDistance = 12;
  controls.maxDistance = 1400;
  controls.update();

  const ambient = new THREE.AmbientLight(0xfff6ec, 0.38);
  const hemisphere = new THREE.HemisphereLight(0xf4f7f8, 0xcbb892, 0.72);
  scene.add(ambient);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xfff3df, 1.55);
  sun.position.set(-18, 46, 34);
  sun.target.position.set(38, 0, -23.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 140;
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  sun.shadow.bias = -0.00035;
  scene.add(sun);
  scene.add(sun.target);
  const sunRig = createSunRig({ scene, ambient, hemisphere, light: sun, renderer });
  let sunNow = null;

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(180, 48),
    new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(38, -0.04, -23.5);
  ground.receiveShadow = true;
  scene.add(ground);

  const buckets = {};
  const futureBuckets = {};
  for (const id of LAYER_IDS) {
    buckets[id] = new THREE.Group();
    buckets[id].name = id;
    futureBuckets[id] = new THREE.Group();
    futureBuckets[id].name = `${id}-future`;
    buckets[id].add(futureBuckets[id]);
    scene.add(buckets[id]);
  }

  const roofPivot = new THREE.Group();
  scene.add(roofPivot);
  let phaseRoof = buildRoof(house, false);
  let fullRoof = buildRoof(house, true);
  roofPivot.add(phaseRoof);
  roofPivot.add(fullRoof);
  // With the roof hidden, skylights show as outlines at ceiling height.
  let skylightOutlines = buildSkylightOutlines(house);
  scene.add(skylightOutlines);
  let awnings = buildAwnings(house);
  scene.add(awnings);

  let phaseSlab = buildSlab(house, false);
  let fullSlab = buildSlab(house, true);
  scene.add(phaseSlab);
  scene.add(fullSlab);

  const materials = createMaterials();
  const wood = share(new THREE.MeshStandardMaterial({ color: 0x8d5a32, roughness: 0.72 }));
  let cutaway = false;
  let editing = false;
  let buildHooks = null;
  let selection = null;
  const ghostGroup = new THREE.Group();
  ghostGroup.name = "ghosts";
  scene.add(ghostGroup);
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  canvas.style.touchAction = "none";
  buildHouse(house, buckets, futureBuckets, materials, wood, { cutaway });
  fitGround(house, ground, scene, camera, controls);

  let state = null;
  let onChange = () => {};
  let onPick = null;
  let selectedId = null;
  let appliedSavedCamera = false;
  let frameId = 0;

  const labelPoint = new THREE.Vector3();
  function layoutSprites() {
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    const items = [];
    scene.traverse((obj) => {
      if (!obj.isSprite || !obj.userData.screenLabel) return;
      let node = obj.parent;
      let shown = true;
      while (node) {
        if (!node.visible) shown = false;
        node = node.parent;
      }
      if (!shown || (state?.building && obj.userData.roofLabel)) {
        obj.visible = false;
        return;
      }
      obj.getWorldPosition(labelPoint);
      const dist = Math.max(6, camera.position.distanceTo(labelPoint));
      const worldPerPx = (2 * Math.tan((camera.fov * Math.PI / 180) / 2) * dist) / height;
      const spec = obj.userData.screenLabel;
      const pxH = spec.px;
      const pxW = pxH * spec.aspect;
      obj.scale.set(pxW * worldPerPx, pxH * worldPerPx, 1);
      labelPoint.project(camera);
      const sx = (labelPoint.x * 0.5 + 0.5) * width;
      const sy = (-labelPoint.y * 0.5 + 0.5) * height;
      const onScreen = labelPoint.z < 1 && sx > -pxW && sx < width + pxW && sy > -pxH && sy < height + pxH;
      if (!onScreen) {
        obj.visible = false;
        return;
      }
      items.push({ obj, sx, sy, pxW, pxH, priority: spec.priority, dist });
    });
    items.sort((a, b) => b.priority - a.priority || a.dist - b.dist);
    const kept = [];
    for (const item of items) {
      const box = {
        x: item.sx - item.pxW / 2,
        y: item.sy - item.pxH / 2,
        w: item.pxW,
        h: item.pxH,
      };
      const hit = kept.some((other) => (
        box.x < other.x + other.w + 6
        && box.x + box.w + 6 > other.x
        && box.y < other.y + other.h + 6
        && box.y + box.h + 6 > other.y
      ));
      item.obj.visible = !hit;
      if (!hit) kept.push(box);
    }
  }

  const panRight = new THREE.Vector3();
  const panUp = new THREE.Vector3();
  const panOffset = new THREE.Vector3();
  const wheelNudge = { x: 0, y: 0 };
  let cameraSaveTimer = 0;

  function scheduleCameraSave() {
    window.clearTimeout(cameraSaveTimer);
    cameraSaveTimer = window.setTimeout(() => onChange(readCamera()), 180);
  }

  /*
   * Walk-through: the camera stands at eye height inside the house.
   * W A S D or the arrow keys walk, Shift walks faster, and dragging looks
   * around. Walls do not stop you. The orbit camera comes back on exit.
   */
  const EYE_HEIGHT = 5.5;
  const WALK_SPEED = 4.5;
  const walk = { on: false, yaw: 0, pitch: 0, keys: new Set(), drag: null, last: 0, saved: null, onChange: () => {}, onMove: () => {}, told: "" };
  const walkDir = new THREE.Vector3();

  function walkStep(now) {
    const dt = Math.min(0.1, walk.last ? (now - walk.last) / 1000 : 0);
    walk.last = now;
    const k = walk.keys;
    const forward = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const strafe = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0);
    const turn = (k.has("ArrowLeft") ? 1 : 0) - (k.has("ArrowRight") ? 1 : 0);
    if (turn) walk.yaw += turn * 1.6 * dt;
    if (forward || strafe) {
      const speed = WALK_SPEED * (k.has("ShiftLeft") || k.has("ShiftRight") ? 2.2 : 1) * dt;
      walkDir.set(-Math.sin(walk.yaw) * forward + Math.cos(walk.yaw) * strafe, 0, -Math.cos(walk.yaw) * forward - Math.sin(walk.yaw) * strafe);
      if (walkDir.lengthSq() > 0) walkDir.normalize().multiplyScalar(speed);
      camera.position.add(walkDir);
    }
    camera.position.y = EYE_HEIGHT;
    camera.rotation.set(walk.pitch, walk.yaw, 0, "YXZ");
    tellPose();
  }

  /** Tell the plan where you stand (plan feet) and which way you face, when it changes. */
  function tellPose() {
    const pose = { x: camera.position.x, y: -camera.position.z, yaw: walk.yaw };
    const key = `${pose.x.toFixed(2)},${pose.y.toFixed(2)},${pose.yaw.toFixed(3)}`;
    if (key === walk.told) return;
    walk.told = key;
    walk.onMove(pose);
  }

  function walkStart(planPoint) {
    let at = planPoint;
    if (!at) {
      // Start in the middle of the biggest room you can see.
      let best = null;
      for (const room of house.rooms || []) {
        if (!room?.polygon || room.polygon.length < 3) continue;
        if (state && room.phase === "future" && !isFutureShown(state)) continue;
        const box = boundsOf([room]);
        const area = (box.x1 - box.x0) * (box.y1 - box.y0);
        if (!best || area > best.area) best = { area, x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
      }
      at = best || { x: 0, y: 0 };
    }
    return at;
  }

  function setWalking(on, planPoint = null) {
    if (on === walk.on) return;
    walk.on = on;
    walk.keys.clear();
    walk.drag = null;
    walk.last = 0;
    if (on) {
      walk.saved = readCamera();
      const at = walkStart(planPoint);
      camera.position.set(at.x, EYE_HEIGHT, -at.y);
      walk.yaw = 0;
      walk.pitch = -0.05;
      camera.fov = 60;
      camera.updateProjectionMatrix();
      controls.enabled = false;
      canvas.style.cursor = "grab";
    } else {
      camera.fov = 42;
      camera.updateProjectionMatrix();
      controls.enabled = true;
      if (walk.saved) applySavedCamera(walk.saved);
      canvas.style.cursor = editing ? "crosshair" : "grab";
    }
    walk.told = "";
    walk.onChange(on);
    if (on) tellPose();
  }

  // Capture first so the orbit and build handlers never see walk-mode drags.
  canvas.addEventListener("pointerdown", (event) => {
    if (!walk.on) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    walk.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.style.cursor = "grabbing";
  }, { capture: true });
  canvas.addEventListener("pointermove", (event) => {
    if (!walk.on) return;
    event.stopImmediatePropagation();
    if (!walk.drag || walk.drag.id !== event.pointerId) return;
    const dx = event.clientX - walk.drag.x;
    const dy = event.clientY - walk.drag.y;
    walk.drag.x = event.clientX;
    walk.drag.y = event.clientY;
    walk.yaw += dx * 0.0045;
    walk.pitch = Math.max(-1.2, Math.min(1.2, walk.pitch + dy * 0.0045));
  }, { capture: true });
  const endWalkDrag = (event) => {
    if (!walk.on) return;
    event.stopImmediatePropagation();
    walk.drag = null;
    canvas.style.cursor = "grab";
  };
  canvas.addEventListener("pointerup", endWalkDrag, { capture: true });
  canvas.addEventListener("pointercancel", endWalkDrag, { capture: true });
  canvas.addEventListener("wheel", (event) => {
    if (!walk.on) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    walk.pitch = Math.max(-1.2, Math.min(1.2, walk.pitch + event.deltaY * 0.002));
    walk.yaw += event.deltaX * 0.002;
  }, { capture: true, passive: false });
  const WALK_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"]);
  const typing = (target) => !!target?.matches?.("input, textarea, select") || !!target?.isContentEditable;
  window.addEventListener("keydown", (event) => {
    if (!walk.on || typing(event.target) || event.metaKey || event.ctrlKey) return;
    if (event.code === "Escape") {
      setWalking(false);
      return;
    }
    if (!WALK_KEYS.has(event.code)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    walk.keys.add(event.code);
  }, { capture: true });
  window.addEventListener("keyup", (event) => {
    if (walk.keys.has(event.code)) walk.keys.delete(event.code);
  }, { capture: true });
  window.addEventListener("blur", () => walk.keys.clear());

  // Draw only when something changed: the camera moved (or is still easing),
  // the house, the sun, the selection, or the layers changed, or the canvas
  // was resized. A hidden 3D view (Plan only) draws nothing. Drawing every
  // frame kept the computer busy and made every click in the plan wait.
  let needsRender = true;
  // Rebuilding the model is the slow part of an edit. While something is being
  // dragged it is rebuilt at most every REBUILD_GAP ms, and not at all while the
  // 3D view is hidden; the newest house waits in staleHouse.
  const REBUILD_GAP = 180;
  let staleHouse = null;
  let lastRebuild = 0;
  function flushStale(now = performance.now()) {
    if (!staleHouse) return;
    const next = staleHouse;
    staleHouse = null;
    lastRebuild = now;
    rebuild(next);
    needsRender = true;
  }
  const requestRender = () => {
    needsRender = true;
  };
  controls.addEventListener("change", requestRender);

  // The canvas size, read once and refreshed when it changes, so the frame
  // loop doesn't make the browser finish layout 60 times a second.
  let viewSize = null;
  const sizeNow = () => viewSize || (viewSize = { w: canvas.clientWidth, h: canvas.clientHeight });
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
      viewSize = null;
      needsRender = true;
    }).observe(canvas);
  } else {
    window.addEventListener("resize", () => (viewSize = null));
  }

  function tick(now = performance.now()) {
    frameId = requestAnimationFrame(tick);
    if (walk.on) {
      walkStep(now);
      // Labels float through walls, so they stay hidden while you walk.
      scene.traverse((obj) => {
        if (obj.isSprite && obj.userData.screenLabel) obj.visible = false;
      });
      renderer.render(scene, camera);
      return;
    }
    if (wheelNudge.x || wheelNudge.y) {
      needsRender = true;
      camera.updateMatrixWorld();
      const offset = camera.position.clone().sub(controls.target);
      const dist = Math.max(1, offset.length());
      panRight.setFromMatrixColumn(camera.matrixWorld, 0);
      panUp.setFromMatrixColumn(camera.matrixWorld, 1);
      const scale = dist * 0.0011;
      panOffset.copy(panRight).multiplyScalar(wheelNudge.x * scale).addScaledVector(panUp, -wheelNudge.y * scale);
      controls.target.add(panOffset);
      camera.position.copy(controls.target).add(offset);
      wheelNudge.x *= 0.65;
      wheelNudge.y *= 0.65;
      if (Math.hypot(wheelNudge.x, wheelNudge.y) < 0.2) {
        wheelNudge.x = 0;
        wheelNudge.y = 0;
      }
    }
    const eased = controls.update();
    const { w: shownW, h: shownH } = sizeNow();
    const shown = shownW >= 2 && shownH >= 2;
    // A house that changed while hidden, or while edits came fast, is built now.
    if (staleHouse && shown && now - lastRebuild >= REBUILD_GAP) flushStale(now);
    if (!needsRender && !eased) return;
    if (!shown) return;
    needsRender = false;
    layoutSprites();
    renderer.render(scene, camera);
  }
  tick();

  controls.addEventListener("end", () => {
    if (walk.on) return;
    onChange(readCamera());
  });

  function readCamera() {
    return {
      position: camera.position.toArray(),
      target: controls.target.toArray(),
    };
  }

  function applySavedCamera(saved) {
    if (!saved?.position || !saved?.target) return;
    camera.position.fromArray(saved.position);
    controls.target.fromArray(saved.target);
    controls.update();
  }

  function applyVisibility(next) {
    const futureOn = isFutureShown(next);
    for (const id of LAYER_IDS) {
      buckets[id].visible = !!next.layers[id];
      futureBuckets[id].visible = futureOn;
    }
    phaseRoof.visible = !futureOn;
    fullRoof.visible = futureOn;
    if (sunNow) sunRig.syncRoof(futureOn ? fullRoof : phaseRoof);
    phaseSlab.visible = !futureOn;
    fullSlab.visible = futureOn;
  }

  function resize() {
    viewSize = null;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    needsRender = true;
    if (w < 2 || h < 2) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelCap(canvas));
    renderer.setSize(w, h, false);
  }

  // Every rebuild makes new meshes; free what they used, or the graphics
  // memory grows with each edit (it reached gigabytes in a long session).
  // Materials and textures marked shared are kept for the next build.
  function disposeObject(object) {
    disposeTree(object);
  }

  function emptyBucket(group) {
    for (const child of [...group.children]) {
      if (typeof child.name === "string" && child.name.endsWith("-future")) {
        emptyBucket(child);
        continue;
      }
      disposeObject(child);
      group.remove(child);
    }
  }

  function rebuild(nextHouse) {
    house = nextHouse;
    for (const id of LAYER_IDS) emptyBucket(buckets[id]);
    disposeObject(phaseRoof);
    disposeObject(fullRoof);
    roofPivot.remove(phaseRoof);
    roofPivot.remove(fullRoof);
    phaseRoof = buildRoof(house, false);
    fullRoof = buildRoof(house, true);
    roofPivot.add(phaseRoof);
    roofPivot.add(fullRoof);
    disposeObject(skylightOutlines);
    scene.remove(skylightOutlines);
    skylightOutlines = buildSkylightOutlines(house);
    scene.add(skylightOutlines);
    disposeObject(awnings);
    scene.remove(awnings);
    awnings = buildAwnings(house);
    scene.add(awnings);
    disposeObject(phaseSlab);
    disposeObject(fullSlab);
    scene.remove(phaseSlab);
    scene.remove(fullSlab);
    phaseSlab = buildSlab(house, false);
    fullSlab = buildSlab(house, true);
    scene.add(phaseSlab);
    scene.add(fullSlab);
    buildHouse(house, buckets, futureBuckets, materials, wood, { cutaway });
    fitGround(house, ground, scene, camera, controls);
    if (state) applyVisibility(state);
    applySun();
    applyRoof();
    paintSelection();
  }

  function paintSelection() {
    scene.traverse((object) => {
      if (!object.material?.emissive) return;
      const chosen = Array.isArray(selection) ? selection : (selection ? [selection] : []);
      const wallOn = object.userData?.wallId && (
        object.userData.wallId === selectedId
        || chosen.some((item) => item?.type === "wall" && item.id === object.userData.wallId)
      );
      const pick = object.userData?.pick;
      const pickOn = pick && chosen.some((item) => item && item.type === pick.type && item.id === pick.id);
      if (!object.userData?.wallId && !pick) return;
      const on = !!(wallOn || pickOn);
      object.material.emissive.set(on ? 0x1f6b45 : 0x000000);
      object.material.emissiveIntensity = on ? 0.55 : 0;
    });
  }

  /** Sun and shade on: the shadow-only stand-ins (with skylight holes) shade the rooms, not the roof. */
  function activeRoof() {
    return state && isFutureShown(state) ? fullRoof : phaseRoof;
  }

  function applySun() {
    sunRig.apply(sunNow, house, state, activeRoof());
    roofPivot.traverse((obj) => {
      if (obj.userData?.roofSurface) obj.castShadow = !sunNow;
    });
  }

  function applyRoof() {
    const show = state?.roof !== false && !cutaway;
    const ghost = show && !!state?.building;
    roofPivot.visible = show;
    skylightOutlines.visible = !show || ghost;
    const futureOn = state ? isFutureShown(state) : false;
    for (const child of [...skylightOutlines.children, ...awnings.children]) {
      if (child.userData?.phase === "future") child.visible = futureOn;
    }
    roofPivot.traverse((obj) => {
      if (obj.isSprite) {
        obj.userData.roofLabel = true;
        obj.visible = !ghost;
        return;
      }
      if (!obj.isMesh || !obj.material) return;
      obj.material.transparent = ghost;
      obj.material.opacity = ghost ? 0.22 : 1;
      obj.material.depthWrite = !ghost;
      obj.material.needsUpdate = true;
    });
  }

  function planFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const groundHit = new THREE.Vector3();
    const hitGround = raycaster.ray.intersectPlane(groundPlane, groundHit);
    const ground = hitGround ? sceneToPlan(groundHit.x, groundHit.y, groundHit.z) : null;
    const hits = raycaster.intersectObjects(scene.children, true).filter((item) => shownInScene(item.object));
    const meshHit = firstModelHit(hits);
    const surface = meshHit ? sceneToPlan(meshHit.point.x, meshHit.point.y, meshHit.point.z) : null;
    const pick = meshHit?.object.userData?.pick
      || (meshHit?.object.userData?.wallId ? { type: "wall", id: meshHit.object.userData.wallId } : null);
    return { ground, surface, pick };
  }

  const raycaster = new THREE.Raycaster();
  const activePointers = new Map();
  let pointerDown = null;
  let editingGesture = false;
  let pinch = null;

  canvas.addEventListener("pointerdown", (event) => {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    pointerDown = { x: event.clientX, y: event.clientY };
    if (!editing) return;
    if (activePointers.size > 1) {
      buildHooks?.cancel?.();
      editingGesture = false;
      pinch = null;
      return;
    }
    const hit = planFromEvent(event);
    if (!hit?.ground && !hit?.surface) return;
    editingGesture = !!buildHooks?.down?.(event, hit.ground, { surface: hit.surface, pick: hit.pick });
    if (editingGesture) {
      event.stopPropagation();
      event.preventDefault();
    }
  }, true);
  canvas.addEventListener("pointermove", (event) => {
    if (!activePointers.has(event.pointerId) && editing) {
      const hit = planFromEvent(event);
      if (hit) buildHooks?.hover?.(event, hit.ground, { surface: hit.surface, pick: hit.pick });
      return;
    }
    if (!activePointers.has(event.pointerId)) return;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!editing) return;
    if (activePointers.size >= 2) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      camera.updateMatrixWorld();
      if (!pinch) {
        pinch = {
          dist,
          mid,
          offset: camera.position.clone().sub(controls.target),
          target: controls.target.clone(),
        };
      } else {
        const scale = THREE.MathUtils.clamp(pinch.dist / dist, 0.25, 4);
        const offset = pinch.offset.clone().multiplyScalar(scale);
        const panX = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(-(mid.x - pinch.mid.x) * 0.05);
        const panY = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar((mid.y - pinch.mid.y) * 0.05);
        controls.target.copy(pinch.target).add(panX).add(panY);
        const length = THREE.MathUtils.clamp(offset.length(), controls.minDistance, controls.maxDistance);
        camera.position.copy(controls.target).add(offset.normalize().multiplyScalar(length));
      }
      return;
    }
    if (!editingGesture) return;
    const hit = planFromEvent(event);
    if (hit) buildHooks?.move?.(event, hit.ground, { surface: hit.surface, pick: hit.pick });
  });
  function endEditPointer(event) {
    const start = pointerDown;
    activePointers.delete(event.pointerId);
    if (activePointers.size < 2) pinch = null;
    if (editing && editingGesture && activePointers.size === 0) {
      const hit = planFromEvent(event);
      buildHooks?.up?.(event, hit?.ground, { surface: hit?.surface, pick: hit?.pick });
      editingGesture = false;
      pointerDown = null;
      return;
    }
    if (editing || !start || activePointers.size) return;
    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    pointerDown = null;
    if (moved > 6 || !onPick) return;
    const hit = planFromEvent(event);
    if (hit?.pick?.id && (hit.pick.type === "wall" || hit.pick.type === "furniture" || hit.pick.type === "siteFeature" || hit.pick.type === "planLabel" || hit.pick.type === "skylight" || hit.pick.type === "column")) {
      onPick(hit.pick, event);
      return;
    }
    if (hit?.surface) {
      const hits = raycaster.intersectObjects(scene.children, true).filter((item) => shownInScene(item.object));
      const wall = hits.find((item) => item.object.userData?.wallId);
      onPick(wall?.object.userData.wallId ? { type: "wall", id: wall.object.userData.wallId } : null, event);
    }
  }
  canvas.addEventListener("pointerup", endEditPointer);
  canvas.addEventListener("pointercancel", endEditPointer);
  canvas.addEventListener("pointerleave", (event) => {
    if (editing) buildHooks?.hover?.(event, null);
  });
  canvas.addEventListener("wheel", (event) => {
    const line = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 800 : 1;
    const dx = event.deltaX * line;
    const dy = event.deltaY * line;
    const notch = !event.ctrlKey && event.deltaMode === 0 && Math.abs(event.deltaY) >= 50 && Math.abs(event.deltaX) < 1;
    if (event.ctrlKey || notch) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    wheelNudge.x += dx;
    wheelNudge.y += dy;
    scheduleCameraSave();
  }, { passive: false, capture: true });

  function resetCamera() {
    framePlan(true);
  }

  function planBox(includePad) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const add = (point) => {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    };
    const rooms = roomsToFrame(house);
    const built = (house.rooms || []).filter((room) => {
      const kind = areaKind(room);
      return kind === "heated" || kind === "covered";
    });
    const walled = (house.walls || []).length > 0 && built.length > 0;
    for (const room of rooms) {
      for (const point of room.polygon || []) add(point);
    }
    if (walled) {
      let addedWall = false;
      for (const wall of house.walls) {
        const mid = { x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 };
        if (!rooms.some((room) => nearRoom(room, mid, 4))) continue;
        add(wall.start);
        add(wall.end);
        addedWall = true;
      }
      if (!addedWall) {
        for (const wall of house.walls) {
          add(wall.start);
          add(wall.end);
        }
      }
    } else {
      for (const wall of house.walls || []) {
        add(wall.start);
        add(wall.end);
      }
    }
    const drawn = Number.isFinite(minX);
    const pad = house.footprint || {};
    const padW = Number(pad.width) || 36;
    const padD = Number(pad.depth) || 24;
    const span = drawn ? Math.hypot(maxX - minX, maxY - minY) : 0;
    if (!drawn || (includePad && Math.hypot(padW, padD) <= Math.max(span, 1) * 1.8)) {
      add({ x: 0, y: 0 });
      add({ x: padW, y: padD });
    }
    if (!Number.isFinite(minX)) return null;
    return { minX, maxX, minY, maxY };
  }

  function screenInsets() {
    const canvasRect = canvas.getBoundingClientRect();
    if (canvasRect.height < 40) return { top: 0, bottom: 0 };
    const hud = canvas.parentElement?.querySelector(".hud");
    let top = 0;
    if (hud) {
      const hudRect = hud.getBoundingClientRect();
      if (hudRect.height) top = Math.max(0, Math.min(0.48, (hudRect.bottom - canvasRect.top) / canvasRect.height));
    }
    return { top, bottom: top > 0.08 ? 0.1 : 0 };
  }

  function framePlan(whole) {
    const box = planBox(whole);
    if (!box) return;
    const width = Math.max(8, box.maxX - box.minX);
    const depth = Math.max(8, box.maxY - box.minY);
    const cx = (box.minX + box.maxX) / 2;
    const cz = -((box.minY + box.maxY) / 2);
    const aspect = Math.max(0.35, camera.aspect || 1);
    const halfV = Math.tan((camera.fov * Math.PI) / 360);
    const halfH = halfV * aspect;
    const narrow = aspect < 1.15;
    const insets = screenInsets();
    const usableV = Math.max(0.42, 1 - insets.top - insets.bottom - 0.06);
    const pad = narrow ? 1.45 : 1.22;
    const heightForDepth = (depth * pad) / (2 * halfV * usableV);
    const heightForWidth = (width * pad) / (2 * halfH * 0.88);
    const diagonal = Math.hypot(width, depth);
    const height = Math.max(heightForDepth, heightForWidth, diagonal * (narrow ? 2.15 : 1.32), 22);
    const lookDown = !!state?.building;
    const shift = insets.top * 0.55;
    const lift = lookDown ? height * (2 * shift * halfV) : 0;
    controls.target.set(cx, (lookDown ? 1.2 : 4) + lift, cz);
    if (lookDown) camera.position.set(cx + height * 0.03, height + lift, cz + height * 0.1);
    else camera.position.set(cx - height * 0.72, height * 0.5, cz + height * 0.86);
    settleCamera();
  }

  function settleCamera() {
    const dist = Math.max(1, camera.position.distanceTo(controls.target));
    const fog = scene.fog;
    if (fog) {
      fog.far = Math.max(fog.far || 900, dist * 1.45, 900);
      const nearCap = Math.max(24, dist * 0.2);
      fog.near = Math.min(fog.near || nearCap, nearCap);
      if (fog.near >= fog.far * 0.5) fog.near = fog.far * 0.25;
    }
    const limit = Math.max(controls.minDistance + 1, (scene.fog?.far || 900) * 0.8);
    if (dist > limit) {
      const offset = camera.position.clone().sub(controls.target);
      offset.setLength(limit);
      camera.position.copy(controls.target).add(offset);
    }
    const placed = Math.max(1, camera.position.distanceTo(controls.target));
    controls.maxDistance = Math.max(controls.maxDistance || 0, placed * 1.25, limit);
    camera.far = Math.max(camera.far, (scene.fog?.far || 900) * 2.2, placed * 8);
    camera.updateProjectionMatrix();
    controls.update();
    onChange(readCamera());
  }

  const api = {
    /** The sun for the Sun and shade layer (from currentSun), or null for everyday light. */
    setSun(next) {
      sunNow = next || null;
      applySun();
    },
    setState(next) {
      state = next;
      if (!appliedSavedCamera) {
        if (next.camera) applySavedCamera(next.camera);
        appliedSavedCamera = true;
      }
      applyRoof();
      applyVisibility(next);
    },
    /** Eye-height walk-through. `planPoint` is where to stand; omit it for the biggest room. */
    setWalking(on, planPoint) {
      flushStale();
      setWalking(!!on, planPoint || null);
    },
    isWalking() {
      return walk.on;
    },
    /** For on-screen arrows: hold a walk key down or let it go. */
    walkKey(code, down) {
      if (!walk.on) return;
      if (down) walk.keys.add(code);
      else walk.keys.delete(code);
    },
    setOnWalkChange(fn) {
      walk.onChange = typeof fn === "function" ? fn : () => {};
    },
    setOnWalkMove(fn) {
      walk.onMove = typeof fn === "function" ? fn : () => {};
    },
    /** Stand somewhere else (plan feet), keeping the way you face. */
    setWalkPosition(point) {
      if (!walk.on || !point) return;
      camera.position.set(point.x, EYE_HEIGHT, -point.y);
      tellPose();
    },
    setEditing(on) {
      editing = !!on;
      controls.enabled = true;
      canvas.style.cursor = editing ? "crosshair" : "grab";
      if (!editing) editingGesture = false;
    },
    setCutaway(on) {
      // Called on every edit; it rebuilds only when cutaway really changes.
      // (It used to flush the waiting house too, which rebuilt the hidden
      // 3D model on every edit in Plan view.)
      const next = !!on;
      if (next === cutaway) return;
      cutaway = next;
      const pending = staleHouse;
      staleHouse = null;
      rebuild(pending || house);
    },
    setBuildHooks(hooks) {
      buildHooks = hooks;
    },
    setOverlay(overlay) {
      syncGhost(ghostGroup, house, overlay);
    },
    setSelection(next) {
      selection = Array.isArray(next) ? next.filter(Boolean) : (next ? [next] : []);
      paintSelection();
    },
    frameHouse() {
      flushStale();
      if (walk.on) return;
      framePlan(false);
    },
    frameWhole() {
      flushStale();
      if (walk.on) return;
      framePlan(true);
    },
    focus(x, y) {
      if (walk.on) return;
      const span = 22;
      controls.target.set(x, 4, -y);
      camera.position.set(x - span * 0.7, span * 0.55, -y + span * 0.85);
      controls.update();
      onChange(readCamera());
    },
    frameParcel() {
      flushStale();
      if (walk.on) return;
      const ring = house.site?.parcel?.ring;
      if (!ring?.length) return;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const point of ring) {
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minY = Math.min(minY, point.y);
        maxY = Math.max(maxY, point.y);
      }
      const cx = (minX + maxX) / 2;
      const cz = -((minY + maxY) / 2);
      const radius = Math.max(40, Math.hypot(maxX - minX, maxY - minY) / 2);
      controls.target.set(cx, 2, cz);
      camera.position.set(cx, radius * 0.85, cz + radius * 0.15);
      controls.update();
      onChange(readCamera());
    },
    resize,
    resetCamera,
    setOnChange(fn) {
      onChange = fn;
    },
    setOnPick(fn) {
      onPick = fn;
    },
    setHouse(next) {
      if (next === house && !staleHouse) return;
      staleHouse = next;
      const now = performance.now();
      const { w: shownW, h: shownH } = sizeNow();
      const shown = shownW >= 2 && shownH >= 2;
      if (shown && now - lastRebuild >= REBUILD_GAP) flushStale(now);
    },
    setSelected(id) {
      selectedId = id;
      paintSelection();
    },
    dispose() {
      cancelAnimationFrame(frameId);
      controls.dispose();
      renderer.dispose();
    },
  };
  // Anything asked of the view may change the picture, so it draws again on the next frame.
  for (const [name, fn] of Object.entries(api)) {
    if (typeof fn !== "function" || name === "isWalking") continue;
    api[name] = (...args) => {
      const result = fn(...args);
      needsRender = true;
      return result;
    };
  }
  return api;
}

function failedView(message) {
  return {
    failed: true,
    message,
    setState() {},
    setSun() {},
    resize() {},
    resetCamera() {},
    setOnChange() {},
    setOnPick() {},
    setHouse() {},
    setSelected() {},
    setEditing() {},
    setWalking() {},
    isWalking() { return false; },
    walkKey() {},
    setOnWalkChange() {},
    setOnWalkMove() {},
    setWalkPosition() {},
    setCutaway() {},
    setBuildHooks() {},
    setOverlay() {},
    setSelection() {},
    frameHouse() {},
    frameWhole() {},
    focus() {},
    frameParcel() {},
    dispose() {},
  };
}

function addExtent(box, point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
  box.minX = Math.min(box.minX, point.x);
  box.maxX = Math.max(box.maxX, point.x);
  box.minY = Math.min(box.minY, point.y);
  box.maxY = Math.max(box.maxY, point.y);
}

function planExtent(nextHouse) {
  const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const point of nextHouse.site?.parcel?.ring || []) addExtent(box, point);
  for (const wall of nextHouse.walls || []) {
    addExtent(box, wall.start);
    addExtent(box, wall.end);
  }
  for (const room of nextHouse.rooms || []) {
    for (const point of room.polygon || []) addExtent(box, point);
  }
  for (const item of nextHouse.furniture || []) addExtent(box, item);
  for (const feature of nextHouse.siteFeatures || []) addExtent(box, feature);
  for (const label of nextHouse.planLabels || []) addExtent(box, label);
  const pad = nextHouse.footprint || {};
  if (Number.isFinite(Number(pad.width)) && Number.isFinite(Number(pad.depth))) {
    addExtent(box, { x: 0, y: 0 });
    addExtent(box, { x: Number(pad.width), y: Number(pad.depth) });
  }
  if (!Number.isFinite(box.minX)) return null;
  return box;
}

/** Heated and covered rooms, plus small site rooms. Study drawings and huge site outlines stay out of the frame when a walled building exists. */
function roomsToFrame(nextHouse) {
  const rooms = nextHouse.rooms || [];
  const built = rooms.filter((room) => {
    const kind = areaKind(room);
    return kind === "heated" || kind === "covered";
  });
  const walled = (nextHouse.walls || []).length > 0 && built.length > 0;
  if (!walled) {
    const kept = rooms.filter((room) => areaKind(room) !== "study");
    return kept.length ? kept : rooms;
  }
  const core = boundsOf(built);
  const coreSpan = core ? Math.hypot(core.width, core.depth) : 1;
  const chosen = [...built];
  for (const room of rooms) {
    if (areaKind(room) !== "site") continue;
    const box = boundsOf([room]);
    if (!box) continue;
    if (Math.hypot(box.width, box.depth) > coreSpan * 1.75) continue;
    chosen.push(room);
  }
  return chosen;
}

function piecePick(object) {
  const pick = object?.userData?.pick;
  return !!(pick && (pick.type === "furniture" || pick.type === "siteFeature" || pick.type === "planLabel" || pick.type === "wall" || pick.type === "skylight" || pick.type === "column"));
}

/** True only if this object and every parent are visible. A hidden layer can't be clicked. */
function shownInScene(object) {
  for (let node = object; node; node = node.parent) {
    if (node.visible === false) return false;
  }
  return true;
}

function firstModelHit(hits) {
  for (const hit of hits) {
    const data = hit.object?.userData;
    if (!data) continue;
    if (piecePick(hit.object) || data.pickSurface || data.wallId) return hit;
  }
  return null;
}

function fitGround(nextHouse, ground, scene, camera, controls) {
  const box = planExtent(nextHouse);
  if (!box) return;
  const width = Math.max(1, box.maxX - box.minX);
  const depth = Math.max(1, box.maxY - box.minY);
  const cx = (box.minX + box.maxX) / 2;
  const cz = -((box.minY + box.maxY) / 2);
  const radius = Math.hypot(width, depth) / 2 + 48;
  const reach = Math.hypot(cx, cz) + radius;
  ground.geometry.dispose();
  ground.geometry = new THREE.CircleGeometry(Math.max(180, radius), 64);
  ground.position.set(cx, -0.04, cz);
  const far = Math.max(900, radius * 2.6, reach * 1.5);
  scene.fog.near = Math.max(30, Math.min(far * 0.22, Math.max(80, radius * 0.3)));
  scene.fog.far = far;
  camera.far = Math.max(camera.far, far * 2.2);
  camera.updateProjectionMatrix();
  const current = Math.max(0, camera.position.distanceTo(controls.target));
  controls.maxDistance = Math.max(170, radius * 1.8, far * 0.85, current);
}

function rammedEarthTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  const bands = ["#C47856", "#9A4E36", "#B56A4A", "#8E4632", "#A85B3C", "#C47856"];
  const band = canvas.height / bands.length;
  bands.forEach((color, index) => {
    g.fillStyle = color;
    g.fillRect(0, index * band, canvas.width, band);
    g.fillStyle = "rgba(50, 18, 8, 0.2)";
    g.fillRect(0, (index + 1) * band - 4, canvas.width, 4);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 3);
  return texture;
}

/** Mark materials and textures that outlive a rebuild, so disposeTree keeps them. */
export function share(...items) {
  for (const item of items.flat()) {
    if (!item) continue;
    item.userData = item.userData || {};
    item.userData.shared = true;
    if (item.map) share(item.map);
  }
  return items[0];
}

function disposeMaterial(material) {
  if (!material || material.userData?.shared) return;
  for (const key of ["map", "alphaMap", "emissiveMap", "normalMap", "roughnessMap"]) {
    const texture = material[key];
    if (texture && !texture.userData?.shared) texture.dispose();
  }
  material.dispose();
}

export function disposeTree(object) {
  object?.traverse?.((child) => {
    if (child.geometry && !child.geometry.userData?.shared) child.geometry.dispose();
    if (Array.isArray(child.material)) child.material.forEach(disposeMaterial);
    else disposeMaterial(child.material);
  });
}

function createMaterials() {
  const rammed = rammedEarthTexture();
  const solid = {};
  const ghost = {};
  for (const [name, color] of Object.entries(ASSEMBLY_3D)) {
    const mapped = name === "rammed-earth";
    solid[name] = new THREE.MeshStandardMaterial({
      color: mapped ? 0xffffff : color,
      map: mapped ? rammed : null,
      roughness: 0.92,
      metalness: 0,
    });
    ghost[name] = new THREE.MeshStandardMaterial({
      color: mapped ? 0xffffff : color,
      map: mapped ? rammed : null,
      roughness: 0.92,
      metalness: 0,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
  }
  solid.glass = new THREE.MeshStandardMaterial({
    color: 0xb7d4de,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.45,
  });
  ghost.glass = solid.glass.clone();
  ghost.glass.opacity = 0.28;
  ghost.glass.depthWrite = false;
  solid.door = new THREE.MeshStandardMaterial({ color: 0x6e4b32, roughness: 0.78 });
  ghost.door = solid.door.clone();
  ghost.door.transparent = true;
  ghost.door.opacity = 0.45;
  ghost.door.depthWrite = false;
  solid.overhead = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.7 });
  ghost.overhead = solid.overhead.clone();
  ghost.overhead.transparent = true;
  ghost.overhead.opacity = 0.45;
  ghost.overhead.depthWrite = false;
  const finishes = {};
  const finishGhost = {};
  for (const [name, color] of Object.entries(FINISH_3D)) {
    finishes[name] = new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
    finishGhost[name] = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.95,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
  }
  for (const group of [solid, ghost, finishes, finishGhost]) share(Object.values(group));
  return { solid, ghost, finishes, finishGhost };
}

function marker(x, y, z, geometry, color, opacity = 1) {
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.62,
      transparent: opacity < 1,
      opacity,
    }),
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = opacity === 1;
  return mesh;
}

function tag(mesh, type, id, x, y) {
  mesh.userData.pick = { type, id };
  mesh.userData.plan = { x, y };
  return mesh;
}

function addPlacedItems(house, buckets) {
  for (const device of house.electrical?.devices || []) {
    const at = planToScene(device, device.mount === "ceiling" ? 9.2 : (device.height || 1.5));
    const mesh = marker(
      at.x,
      at.y,
      at.z,
      new THREE.SphereGeometry(device.ghost ? 0.7 : 0.45, 16, 12),
      device.volts === 240 ? 0xc4654a : 0x2f5d45,
      device.ghost ? 0.55 : 1,
    );
    buckets.electrical.add(tag(mesh, "device", device.id, device.x, device.y));
    if (device.ghost) {
      const label = makeSprite(plainPlaceLabel(device.kind) || device.name || "Outlet", false, { priority: 4, px: 28 });
      const labelAt = planToScene(device, 3.2);
      label.position.set(labelAt.x, labelAt.y, labelAt.z);
      buckets.electrical.add(label);
    }
  }
  if (house.electrical?.panel) {
    const panel = house.electrical.panel;
    const at = planToScene(panel, panel.height || 5);
    const mesh = marker(at.x, at.y, at.z, new THREE.BoxGeometry(0.7, 1.4, 0.25), 0x243024);
    buckets.electrical.add(tag(mesh, "panel", "panel", panel.x, panel.y));
  }
  for (const fixture of house.plumbing?.fixtures || []) {
    const at = planToScene(fixture, 0.7);
    const mesh = marker(
      at.x,
      at.y,
      at.z,
      new THREE.BoxGeometry(1.5, 1.2, 1.3),
      0x1f6f8b,
      fixture.ghost ? 0.55 : 1,
    );
    buckets.plumbing.add(tag(mesh, "fixture", fixture.id, fixture.x, fixture.y));
    if (fixture.ghost) {
      const label = makeSprite(fixture.name || "Fixture", false, { priority: 4, px: 28 });
      const labelAt = planToScene(fixture, 2.6);
      label.position.set(labelAt.x, labelAt.y, labelAt.z);
      buckets.plumbing.add(label);
    }
  }
  if (house.plumbing?.entry) {
    const entry = house.plumbing.entry;
    const at = planToScene(entry, 0.4);
    const mesh = marker(at.x, at.y, at.z, new THREE.CylinderGeometry(0.28, 0.28, 0.8, 12), 0x1f6f8b);
    buckets.plumbing.add(tag(mesh, "entry", "entry", entry.x, entry.y));
  }
  const well = house.site?.well;
  if (well) {
    const wellAt = planToScene(well, 0.8);
    const mesh = marker(wellAt.x, wellAt.y, wellAt.z, new THREE.CylinderGeometry(0.7, 0.7, 1.6, 16), 0x1f6f8b);
    const label = makeSprite("Well", false, { priority: 3, px: 32 });
    label.position.set(well.x, 3.2, -well.y);
    buckets.site.add(label);
    buckets.site.add(tag(mesh, "well", well.id || "well", well.x, well.y));
    buckets.site.add(setbackLoop(well.x, -well.y, SETBACKS.well.drainfieldFt));
  }
  const tank = house.site?.septic?.tank;
  if (tank) {
    const tankAt = planToScene(tank, 1.1);
    const mesh = marker(tankAt.x, tankAt.y, tankAt.z, new THREE.BoxGeometry(5, 2.2, 8), 0x2f5d45);
    const label = makeSprite("Tank", false, { priority: 3, px: 32 });
    label.position.set(tank.x, 3.4, -tank.y);
    buckets.site.add(label);
    buckets.site.add(tag(mesh, "septic", "tank", tank.x, tank.y));
  }
  for (const [type, rect] of [["drainfield", house.site?.septic?.drainfield], ["reserve", house.site?.septic?.reserve]]) {
    if (!rect) continue;
    const mesh = marker(
      rect.x + rect.width / 2,
      0.08,
      -(rect.y + rect.depth / 2),
      new THREE.BoxGeometry(rect.width, 0.16, rect.depth),
      type === "reserve" ? 0x8a9a72 : 0x5a7a46,
      0.8,
    );
    buckets.site.add(tag(mesh, type, type, rect.x + rect.width / 2, rect.y + rect.depth / 2));
  }
}

function clearGroup(group) {
  for (const child of [...group.children]) {
    disposeTree(child);
    group.remove(child);
  }
}

function addPlanArc(group, x, y, fromDeg, toDeg, radius, shorter) {
  let sweep = ((toDeg - fromDeg) % 360 + 360) % 360;
  if (shorter && sweep > 180) sweep -= 360;
  if (Math.abs(sweep) < 0.5) return;
  const steps = Math.max(6, Math.round(Math.abs(sweep) / 8));
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const deg = fromDeg + (sweep * i) / steps;
    const rad = (deg * Math.PI) / 180;
    points.push(new THREE.Vector3(x + Math.cos(rad) * radius, 0.35, -(y + Math.sin(rad) * radius)));
  }
  group.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: shorter ? 0x9c5b2a : 0x2f5d45 }),
  ));
}

function syncGhost(group, house, overlay) {
  clearGroup(group);
  if (!overlay) return;
  if (overlay.furnishGhost) {
    const ghost = furnishingModel(overlay.furnishGhost);
    ghost.traverse((child) => {
      if (!child.isMesh) return;
      child.material = child.material.clone();
      child.material.transparent = true;
      child.material.opacity = 0.5;
      child.material.depthWrite = false;
      child.castShadow = false;
      delete child.userData.pick;
    });
    delete ghost.userData.pick;
    group.add(ghost);
  }
  const measure = overlay.measure;
  const lengthText = measure?.text || overlay.moveLabel?.text || overlay.draft?.lengthLabel;
  const lengthAt = overlay.moveLabel || measure?.at || (overlay.draft?.start && overlay.draft?.end ? {
    x: (overlay.draft.start.x + overlay.draft.end.x) / 2,
    y: (overlay.draft.start.y + overlay.draft.end.y) / 2,
  } : null);
  if (measure?.arc && measure.length > 0.2) {
    addPlanArc(group, measure.arc.x, measure.arc.y, 0, measure.arc.to, 4.5, false);
    group.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(measure.arc.x + 0.8, 0.35, -measure.arc.y),
        new THREE.Vector3(measure.arc.x + 6, 0.35, -measure.arc.y),
      ]),
      new THREE.LineBasicMaterial({ color: 0x2f5d45 }),
    ));
    const east = makeSprite("east", false, { priority: 1, px: 22 });
    east.position.set(measure.arc.x + 6.6, 1.2, -measure.arc.y);
    group.add(east);
    if (measure.join) addPlanArc(group, measure.join.x, measure.join.y, measure.join.from, measure.join.to, 6.5, true);
  }
  if (lengthText && lengthAt) {
    const label = makeSprite(String(lengthText), false, { priority: 0, px: 28 });
    label.position.set(lengthAt.x, 11, -lengthAt.y);
    group.add(label);
  }
  if (overlay.draft?.start && overlay.draft?.end) {
    const a = overlay.draft.start;
    const b = overlay.draft.end;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length > 0.2) {
      const mesh = marker((a.x + b.x) / 2, 5, -((a.y + b.y) / 2), new THREE.BoxGeometry(length, 10, 0.4), 0x2f5d45, 0.45);
      mesh.rotation.y = Math.atan2(b.y - a.y, b.x - a.x);
      group.add(mesh);
    }
  }
  if (overlay.rect) {
    const { x0, y0, x1, y1 } = overlay.rect;
    const mesh = marker((x0 + x1) / 2, 0.1, -((y0 + y1) / 2), new THREE.BoxGeometry(Math.abs(x1 - x0), 0.12, Math.abs(y1 - y0)), 0x2f5d45, 0.28);
    group.add(mesh);
  }
  if (overlay.marquee) {
    const { x0, y0, x1, y1 } = overlay.marquee;
    const width = Math.max(0.2, Math.abs(x1 - x0));
    const depth = Math.max(0.2, Math.abs(y1 - y0));
    group.add(marker((x0 + x1) / 2, 0.08, -((y0 + y1) / 2), new THREE.BoxGeometry(width, 0.06, depth), 0x2f5d45, 0.22));
    const loop = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x0, 0.3, -y0),
        new THREE.Vector3(x1, 0.3, -y0),
        new THREE.Vector3(x1, 0.3, -y1),
        new THREE.Vector3(x0, 0.3, -y1),
      ]),
      new THREE.LineBasicMaterial({ color: 0x2f5d45 }),
    );
    group.add(loop);
  }
  if (overlay.ghostOpening) {
    const wall = overlay.ghostOpening.wall || house.walls.find((item) => item.id === overlay.ghostOpening.wallId);
    if (wall) {
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) || 1;
      const ux = (wall.end.x - wall.start.x) / len;
      const uy = (wall.end.y - wall.start.y) / len;
      const mid = overlay.ghostOpening.offset + overlay.ghostOpening.width / 2;
      const mesh = marker(
        wall.start.x + ux * mid,
        4,
        -(wall.start.y + uy * mid),
        new THREE.BoxGeometry(overlay.ghostOpening.width, 6.5, wall.thickness + 0.2),
        overlay.ghostOpening.ok ? 0x2f5d45 : 0xc44536,
        0.45,
      );
      mesh.rotation.y = Math.atan2(uy, ux);
      group.add(mesh);
    }
  }
  const ghosts = [overlay.placeGhost, ...(overlay.siteGhosts || []), ...(overlay.suggestMarks || [])].filter(Boolean);
  for (const ghost of ghosts) {
    const mesh = itemGhost(house, ghost);
    group.add(mesh);
    if (ghost.kind === "well") group.add(setbackLoop(mesh.position.x, mesh.position.z, SETBACKS.well.drainfieldFt));
    const label = makeSprite(ghost.reason || ghost.label || "Place", ghost.ok === false, { priority: 4, px: 32 });
    label.position.set(mesh.position.x, mesh.position.y + 2.2, mesh.position.z);
    group.add(label);
  }
}

function wallFrame(house, ghost) {
  const wall = ghost.wallId ? (house.walls || []).find((item) => item.id === ghost.wallId) : null;
  if (!wall) return null;
  const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) || 1;
  const ux = (wall.end.x - wall.start.x) / len;
  const uy = (wall.end.y - wall.start.y) / len;
  const off = ghost.offset || 0;
  const nx = -uy;
  const ny = ux;
  return {
    x: wall.start.x + ux * off,
    z: -(wall.start.y + uy * off),
    rot: Math.atan2(uy, ux),
    nx,
    nz: -ny,
  };
}

function itemGhost(house, ghost) {
  const bad = ghost.ok === false;
  const color = bad ? 0xc44536 : 0x1f6f8b;
  const kind = ghost.kind || "";
  const frame = wallFrame(house, ghost);
  const x = ghost.x;
  const z = -ghost.y;
  let geometry;
  let y = 1.2;
  if (kind === "panel") {
    geometry = new THREE.BoxGeometry(1.5, 3.2, 0.35);
    y = 4.2;
  } else if (kind === "receptacle" || kind === "gfci" || kind === "wr-receptacle") {
    geometry = new THREE.BoxGeometry(1.15, 1.7, 0.28);
    y = ghost.height || 1.6;
  } else if (kind === "switch" || kind === "switch-3way") {
    geometry = new THREE.BoxGeometry(0.9, 1.7, 0.28);
    y = 4;
  } else if (kind === "light" || kind === "fan" || kind === "smoke") {
    geometry = new THREE.CylinderGeometry(0.7, 0.7, 0.15, 16);
    y = 9.2;
  } else if (kind === "wall-light") {
    geometry = new THREE.BoxGeometry(0.4, 0.7, 0.2);
    y = 5;
  } else if (/sink|lavatory/.test(kind)) {
    geometry = new THREE.BoxGeometry(2, 0.7, 1.5);
    y = 3;
  } else if (kind === "toilet") {
    geometry = new THREE.BoxGeometry(1.3, 1.6, 2);
    y = 0.9;
  } else if (kind === "shower") {
    geometry = new THREE.BoxGeometry(3, 7, 3);
    y = 3.5;
  } else if (kind === "washer" || kind === "dishwasher") {
    geometry = new THREE.BoxGeometry(2, 3, 2);
    y = 1.5;
  } else if (kind === "well") {
    geometry = new THREE.CylinderGeometry(1.1, 1.3, 2.4, 18);
    y = 1.2;
  } else if (kind === "tank") {
    geometry = new THREE.BoxGeometry(4, 2.2, 7);
    y = 1.1;
  } else if (kind === "drainfield" || kind === "reserve" || (ghost.width && ghost.depth)) {
    geometry = new THREE.BoxGeometry(ghost.width || 12, 0.18, ghost.depth || 8);
    y = 0.12;
  } else {
    geometry = new THREE.BoxGeometry(1.1, 1.4, 0.8);
  }
  const mesh = marker(x, y, z, geometry, color, bad ? 0.72 : 0.48);
  if (frame && kind !== "drainfield" && kind !== "reserve" && kind !== "well") {
    mesh.rotation.y = frame.rot;
    mesh.position.x += frame.nx * 0.9;
    mesh.position.z += frame.nz * 0.9;
  }
  mesh.material.depthWrite = false;
  mesh.material.emissive = new THREE.Color(color);
  mesh.material.emissiveIntensity = bad ? 0.45 : 0.28;
  return mesh;
}

function setbackLoop(x, z, radius) {
  const points = [];
  for (let i = 0; i <= 72; i += 1) {
    const angle = (i / 72) * Math.PI * 2;
    points.push(new THREE.Vector3(x + Math.cos(angle) * radius, 0.25, z + Math.sin(angle) * radius));
  }
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x1f6f8b }));
}

function buildHouse(house, buckets, futureBuckets, materials, wood, options = {}) {
  const cap = options.cutaway ? 4 : Infinity;
  for (const room of house.rooms) {
    const parent = room.phase === "future" ? futureBuckets.finishes : buckets.finishes;
    parent.add(roomFloor(room, materials));
    const labels = room.phase === "future" ? futureBuckets.labels : buckets.labels;
    const label = roomLabel(room);
    if (label) labels.add(label);
  }
  const joints = wallJoints(house.walls);
  for (const wall of house.walls) {
    const layer = wallLayerId(wall);
    const parent = wall.phase === "future" ? futureBuckets[layer] : buckets[layer];
    const mats = wall.phase === "future" ? materials.ghost : materials.solid;
    addWallMeshes(wall, openingsFor(house, wall), parent, mats, cap, joints.get(wall.id));
    const frameParent = wall.phase === "future" ? futureBuckets.framing : buckets.framing;
    addOpeningFrames(wall, openingsFor(house, wall), frameParent, wood, wall.phase === "future", cap);
  }
  addPlatforms(house, buckets.finishes);
  addColumns(house, buckets.framing, futureBuckets.framing);
  addDimensions(house, false, buckets.dimensions);
  addDimensions(house, true, futureBuckets.dimensions);
  addPlacedItems(house, buckets);
  addAnnotations(house, buckets.labels, buckets.finishes);
}

const PLATFORM_MATERIAL = new THREE.MeshStandardMaterial({ color: 0xa79f92, roughness: 0.95 });
share(PLATFORM_MATERIAL);
const COLUMN_MATERIAL = new THREE.MeshStandardMaterial({ color: 0x6b3a26, roughness: 0.7 });
share(COLUMN_MATERIAL);
const COLUMN_BASE_MATERIAL = new THREE.MeshStandardMaterial({ color: 0x9d968b, roughness: 0.95 });
share(COLUMN_BASE_MATERIAL);

/** Raised stone and earth platforms under buildings that have one: out past the walls, short of the eave line. */
function addPlatforms(house, parent) {
  for (const box of roofFootprints(house, true)) {
    if (!(box.platform > 0)) continue;
    const { x0, y0, x1, y1 } = platformRect(box);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, box.platform, y1 - y0), PLATFORM_MATERIAL);
    mesh.position.set((x0 + x1) / 2, box.platform / 2, -((y0 + y1) / 2));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.pickSurface = true;
    parent.add(mesh);
  }
}

/** Free-standing posts: a stone base, and a timber post up to the underside of the roof. */
function addColumns(house, parent, futureParent) {
  const plate = Number(house.roof?.plateHeight) || 10;
  for (const column of house.columns || []) {
    const size = Math.max(0.2, Number(column.size) || 0.75);
    const roof = roofAt(house, column, true);
    const top = roof ? Math.max(plate - 1, roof.height - 0.35) : plate;
    const group = new THREE.Group();
    const post = column.shape === "square"
      ? new THREE.BoxGeometry(size, top, size)
      : new THREE.CylinderGeometry(size / 2, size / 2, top, 16);
    const mesh = tag(new THREE.Mesh(post, COLUMN_MATERIAL), "column", column.id, column.x, column.y);
    mesh.position.set(column.x, top / 2, -column.y);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.8, size * 0.9, 0.35, 16), COLUMN_BASE_MATERIAL);
    base.position.set(column.x, 0.175, -column.y);
    base.receiveShadow = true;
    group.add(base);
    (column.phase === "future" ? futureParent : parent).add(group);
  }
}

function roomFloor(room, materials) {
  if (!room.polygon || room.polygon.length < 3) return new THREE.Group();
  if (areaKind(room) === "study") return studyOverlay(room);
  const shape = new THREE.Shape();
  const [first, ...rest] = room.polygon;
  shape.moveTo(first.x, first.y);
  for (const point of rest) shape.lineTo(point.x, point.y);
  // A raised floor (maru, engawa, a room on a platform) is a solid block up to its level.
  const level = Math.max(0, Number(room.floorLevel) || 0);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.06, level), bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  const material = room.phase === "future" ? materials.finishGhost[room.finish] : materials.finishes[room.finish];
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = level > 0.06 ? 0.005 : 0.03;
  mesh.castShadow = level > 0.06;
  mesh.receiveShadow = true;
  mesh.userData.pickSurface = true;
  return mesh;
}

function studyOverlay(room) {
  const shape = new THREE.Shape();
  const [first, ...rest] = room.polygon;
  shape.moveTo(first.x, first.y);
  for (const point of rest) shape.lineTo(point.x, point.y);
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0x8d7b66,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  mesh.position.y = 0.08;
  mesh.raycast = () => {};
  return mesh;
}

function roomLabel(room) {
  if (areaKind(room) !== "heated") return null;
  const at = room.labelAt || centroid(room.polygon);
  const ground = roomGroundLine(room);
  const sprite = makeSprite(ground ? `${room.name}\n${ground}` : room.name, room.phase === "future", {
    priority: room.phase === "future" ? 2 : 4,
    px: ground ? 48 : 34,
  });
  sprite.position.set(at.x, 8.4, -at.y);
  return sprite;
}

/** A 5 ft 9 in person: legs and body, shoulders, and a head. Simple, so it reads as scale, not a character. */
function personFigure(item) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: 0x5c6f7d, roughness: 0.75 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9b48f, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.42, 4.1, 14), material);
  body.position.y = 2.05;
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.66, 14, 10), material);
  shoulders.scale.set(1.25, 0.5, 0.75);
  shoulders.position.y = 4.15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), skin);
  head.position.y = 5.33;
  for (const mesh of [body, shoulders, head]) {
    mesh.castShadow = true;
    mesh.userData.pick = { type: "furniture", id: item.id };
    group.add(mesh);
  }
  group.position.set(item.x, 0, -item.y);
  group.rotation.y = ((item.rotation || 0) * Math.PI) / 180;
  group.userData.pick = { type: "furniture", id: item.id };
  return group;
}

function addAnnotations(house, parent, finishes = parent) {
  const furnMaterial = new THREE.MeshStandardMaterial({ color: 0xd9cfc2, roughness: 0.8, transparent: true, opacity: 0.85 });
  for (const item of house.furniture || []) {
    if (item.kind === "person") {
      parent.add(personFigure(item));
      continue;
    }
    if (isFurnishing(item)) {
      // Fixtures and appliances are part of the house, so they show with Finishes, not Labels.
      finishes.add(furnishingModel(item));
      continue;
    }
    const width = item.width || 2;
    const depth = item.depth || 2;
    const height = furnitureHeight(item.kind);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), furnMaterial.clone());
    const color = item.kind === "bed" ? 0xb7d4ea
      : item.kind === "appliance" ? 0xf0b7c4
        : item.kind === "counter" ? 0xf3e2b8
          : item.kind === "car" ? 0x9aa89a
            : item.kind === "sofa" ? 0xb9a58c
              : item.kind === "table" ? 0xc9a27c
                : 0xd9cfc2;
    mesh.material.color.setHex(color);
    mesh.position.set(item.x, height / 2, -item.y);
    mesh.rotation.y = ((item.rotation || 0) * Math.PI) / 180;
    mesh.castShadow = true;
    mesh.userData.pick = { type: "furniture", id: item.id };
    parent.add(mesh);
  }
  for (const feature of house.siteFeatures || []) {
    let mesh;
    if (feature.kind === "tree") {
      mesh = new THREE.Mesh(
        new THREE.ConeGeometry((feature.size || 6) * 0.25, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x2f5d45, roughness: 0.9 }),
      );
      mesh.position.set(feature.x, 4, -feature.y);
    } else if (feature.kind === "pond") {
      mesh = new THREE.Mesh(
        new THREE.CircleGeometry((feature.size || 8) * 0.45, 20),
        new THREE.MeshStandardMaterial({ color: 0x2f6f8b, roughness: 0.4, transparent: true, opacity: 0.7 }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(feature.x, 0.08, -feature.y);
    } else if (feature.kind === "pavilion") {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(8, 7, 8),
        new THREE.MeshStandardMaterial({ color: 0xa85b3c, roughness: 0.85, transparent: true, opacity: 0.45 }),
      );
      mesh.position.set(feature.x, 3.5, -feature.y);
    } else {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.6, 12, 8),
        new THREE.MeshStandardMaterial({ color: feature.kind === "wind" ? 0x1f6f8b : 0x6e5c48 }),
      );
      mesh.position.set(feature.x, 1.2, -feature.y);
    }
    mesh.userData.pick = { type: "siteFeature", id: feature.id };
    parent.add(mesh);
    if (feature.kind === "tree" || feature.kind === "garden" || feature.kind === "other") continue;
    const label = makeSprite(feature.name, false, { priority: 1, px: 30 });
    label.position.set(feature.x, feature.kind === "pavilion" ? 8 : 4, -feature.y);
    parent.add(label);
  }
  for (const label of house.planLabels || []) {
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xf6f1e8, transparent: true, opacity: 0, depthWrite: false }),
    );
    marker.position.set(label.x, 2.2, -label.y);
    marker.userData.pick = { type: "planLabel", id: label.id };
    parent.add(marker);
    if (!keptPlanLabel(label.text)) continue;
    const sprite = makeSprite(label.text, false, { priority: 2, px: 32 });
    sprite.position.set(label.x, 5.2, -label.y);
    sprite.userData.pick = { type: "planLabel", id: label.id };
    parent.add(sprite);
  }
}

function keptPlanLabel(text) {
  const line = String(text || "");
  return line === "ERV" || line.includes("天井") || /north facing/i.test(line);
}

function centroid(polygon) {
  let areaTwice = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const cross = a.x * b.y - b.x * a.y;
    areaTwice += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(areaTwice) < 1e-8) return polygon[0];
  return { x: cx / (3 * areaTwice), y: cy / (3 * areaTwice) };
}

/** A straight-sided block from a plan outline, between two heights. */
function prismGeometry(outline, z0, z1) {
  const pts = outline.map((point) => ({ x: point.x, z: -point.y }));
  // Wind the base counterclockwise seen from above (+Y) so faces point out.
  let area = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.z - b.x * a.z;
  }
  if (area > 0) pts.reverse();
  const positions = [];
  const uvs = [];
  // UVs run 0 to 1 up each side, like a box face, so the rammed-earth bands match.
  const tri = (a, b, c, ua = [0, 0], ub = [0, 0], uc = [0, 0]) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };
  const lo = pts.map((p) => [p.x, z0, p.z]);
  const hi = pts.map((p) => [p.x, z1, p.z]);
  for (let i = 1; i < pts.length - 1; i += 1) {
    tri(hi[0], hi[i], hi[i + 1]);
    tri(lo[0], lo[i + 1], lo[i]);
  }
  for (let i = 0; i < pts.length; i += 1) {
    const j = (i + 1) % pts.length;
    tri(lo[i], lo[j], hi[j], [0, 0], [1, 0], [1, 1]);
    tri(lo[i], hi[j], hi[i], [0, 0], [1, 1], [0, 1]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function addWallMeshes(wall, openings, parent, mats, cap = Infinity, joint = null) {
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const len = wallLength(wall) || 1;
  const angle = Math.atan2(dy, dx);
  const ux = dx / len;
  const uy = dy / len;

  function place(s0, s1, z0, z1, thickness, material) {
    const top = Math.min(z1, cap);
    if (top - z0 < 0.05) return;
    const length = Math.max(0.02, s1 - s0);
    const height = Math.max(0.02, top - z0);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(length, height, thickness), material.clone());
    const s = (s0 + s1) / 2;
    mesh.position.set(wall.start.x + ux * s, (z0 + top) / 2, -(wall.start.y + uy * s));
    mesh.rotation.y = angle;
    mesh.castShadow = material.transparent !== true;
    mesh.receiveShadow = true;
    mesh.userData.wallId = wall.id;
    parent.add(mesh);
  }

  // A stretch that reaches a wall end takes that end's corner shape,
  // so walls that meet close up instead of leaving a notch.
  function placeJoined(s0, s1, z0, z1, material) {
    const top = Math.min(z1, cap);
    if (top - z0 < 0.05) return;
    const outline = pieceOutline(wall, s0, s1, joint);
    const mesh = new THREE.Mesh(prismGeometry(outline, z0, top), material.clone());
    mesh.castShadow = material.transparent !== true;
    mesh.receiveShadow = true;
    mesh.userData.wallId = wall.id;
    parent.add(mesh);
  }

  for (const piece of wallPieces(wall, openings)) {
    if (piece.kind === "solid" && wall.assembly === "glass") {
      // Greenhouse glass: a pane in a timber frame, posts about every 4 ft.
      const z0 = piece.z0 === 0 ? 0.02 : piece.z0;
      place(piece.s0, piece.s1, z0, piece.z1, 0.06, mats.glass);
      const bays = Math.max(1, Math.round((piece.s1 - piece.s0) / 4));
      for (let i = 0; i <= bays; i += 1) {
        const s = piece.s0 + ((piece.s1 - piece.s0) * i) / bays;
        place(Math.max(piece.s0, s - 0.12), Math.min(piece.s1, s + 0.12), z0, piece.z1, wall.thickness, mats.door);
      }
      place(piece.s0, piece.s1, z0, z0 + 0.25, wall.thickness, mats.door);
      place(piece.s0, piece.s1, piece.z1 - 0.25, piece.z1, wall.thickness, mats.door);
      continue;
    }
    if (piece.kind === "solid") {
      const z0 = piece.z0 === 0 ? 0.02 : piece.z0;
      const atEnd = piece.s0 <= 1e-3 || piece.s1 >= len - 1e-3;
      if (joint && atEnd) placeJoined(piece.s0, piece.s1, z0, piece.z1, mats[wall.assembly]);
      else place(piece.s0, piece.s1, z0, piece.z1, wall.thickness, mats[wall.assembly]);
      continue;
    }
    if (piece.kind === "window") {
      place(piece.s0 + 0.05, piece.s1 - 0.05, piece.z0 + 0.05, piece.z1 - 0.05, 0.06, mats.glass);
    } else if (piece.kind === "overhead") {
      place(piece.s0 + 0.08, piece.s1 - 0.08, 0.08, piece.z1 - 0.08, 0.16, mats.overhead);
    } else if (piece.kind === "folding") {
      place(piece.s0 + 0.05, piece.s1 - 0.05, 0.04, piece.z1 - 0.04, 0.06, mats.glass);
      const panels = foldingPanels(piece.s1 - piece.s0);
      const step = (piece.s1 - piece.s0) / panels;
      for (let i = 0; i <= panels; i += 1) {
        const s = piece.s0 + i * step;
        place(Math.max(piece.s0, s - 0.06), Math.min(piece.s1, s + 0.06), 0.02, piece.z1, 0.14, mats.door);
      }
      place(piece.s0, piece.s1, piece.z1 - 0.12, piece.z1, 0.14, mats.door);
    } else if (piece.kind === "swing" || piece.kind === "sliding") {
      place(piece.s0 + 0.06, piece.s1 - 0.06, 0.04, piece.z1 - 0.04, piece.kind === "sliding" ? 0.08 : 0.14, piece.kind === "sliding" ? mats.glass : mats.door);
    }
  }
}

function addOpeningFrames(wall, openings, parent, wood, future, cap = Infinity) {
  const length = wallLength(wall) || 1;
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const angle = Math.atan2(dy, dx);
  const ux = dx / length;
  const uy = dy / length;
  const material = wood.clone();
  if (future) {
    material.transparent = true;
    material.opacity = 0.55;
    material.depthWrite = false;
  }
  const stud = 0.125;
  function member(s0, s1, z0, z1, thickness) {
    const top = Math.min(z1, cap);
    if (top - z0 < 0.04) return;
    const span = Math.max(0.04, s1 - s0);
    const height = Math.max(0.04, top - z0);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(span, height, thickness), material);
    const s = (s0 + s1) / 2;
    mesh.position.set(wall.start.x + ux * s, (z0 + top) / 2, -(wall.start.y + uy * s));
    mesh.rotation.y = angle;
    mesh.castShadow = !future;
    mesh.userData.wallId = wall.id;
    parent.add(mesh);
  }
  for (const opening of openings) {
    const header = opening.header;
    const headBottom = opening.sill + opening.height;
    const headTop = Math.min(wall.height, headBottom + (header?.height || 0.5));
    member(opening.offset - stud, opening.offset + opening.width + stud, headBottom, headTop, Math.min(wall.thickness, header?.depth || 0.25));
    member(opening.offset - stud * 2.2, opening.offset - stud * 0.6, 0.05, wall.height, Math.min(wall.thickness * 0.85, 0.3));
    member(opening.offset + opening.width + stud * 0.6, opening.offset + opening.width + stud * 2.2, 0.05, wall.height, Math.min(wall.thickness * 0.85, 0.3));
    member(opening.offset, opening.offset + stud, 0.05, headBottom, Math.min(wall.thickness * 0.7, 0.25));
    member(opening.offset + opening.width - stud, opening.offset + opening.width, 0.05, headBottom, Math.min(wall.thickness * 0.7, 0.25));
  }
}

function addDimensions(house, futureShown, parent) {
  const dims = planDimensions(house, futureShown);
  for (const dim of dims) {
    const seg = offsetSegment(dim);
    const y = 0.25;
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(seg.x0, y, -seg.y0),
      new THREE.Vector3(seg.x1, y, -seg.y1),
    ]);
    parent.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x2a241b })));
    const estimated = String(house.disclaimer || "").toLowerCase().includes("scale estimated");
    const feet = `${estimated ? "est. " : ""}${formatFeet(seg.len)}`;
    const text = dim.face ? `${feet} ${dim.face}` : feet;
    const label = makeSprite(text, false, { priority: 0, px: 26 });
    label.position.set((seg.x0 + seg.x1) / 2, 1.4, -((seg.y0 + seg.y1) / 2));
    parent.add(label);
  }
}

function buildSlab(house, futureShown) {
  const bounds = futureShown
    ? { x0: 0, y0: 0, x1: house.footprint.width, y1: house.footprint.depth }
    : house.phases.phase1.bounds;
  const w = bounds.x1 - bounds.x0;
  const d = bounds.y1 - bounds.y0;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.35, d),
    new THREE.MeshStandardMaterial({ color: 0xb7b2a8, roughness: 1 }),
  );
  mesh.position.set((bounds.x0 + bounds.x1) / 2, -0.175, -((bounds.y0 + bounds.y1) / 2));
  mesh.receiveShadow = true;
  return mesh;
}

const ROOF_MATERIAL = new THREE.MeshStandardMaterial({ color: 0x8c4634, roughness: 0.86, side: THREE.DoubleSide });
share(ROOF_MATERIAL);
const GABLE_MATERIAL = new THREE.MeshStandardMaterial({ color: 0xd9cbb0, roughness: 0.92, side: THREE.DoubleSide });
share(GABLE_MATERIAL);

function buildRoof(house, futureShown) {
  const group = new THREE.Group();
  const footprints = roofFootprints(house, futureShown);
  let largest = null;
  const stepped = house.roof?.clerestory ? clerestoryBox(footprints) : null;
  for (const footprint of footprints) {
    if (footprint === stepped) {
      const clerestory = createClerestoryRoof(
        clerestoryGeometry(house, footprint, futureShown),
        new THREE.MeshStandardMaterial({ color: 0x8c4634, roughness: 0.86, side: THREE.DoubleSide }),
      );
      for (const child of [...clerestory.children]) group.add(child);
      const span = (footprint.x1 - footprint.x0) * (footprint.y1 - footprint.y0);
      if (!largest || span > largest.span) largest = { footprint, span };
      continue;
    }
    const shape = createRoofGeometry(footprint, house.roof.plateHeight, house.roof.pitchRiseOverRun);
    const mesh = new THREE.Mesh(shape.roof, ROOF_MATERIAL);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.roofSurface = true;
    if (shape.gables) {
      const gables = new THREE.Mesh(shape.gables, GABLE_MATERIAL);
      gables.castShadow = true;
      gables.receiveShadow = true;
      group.add(gables);
    }
    group.add(mesh);
    const span = (footprint.x1 - footprint.x0) * (footprint.y1 - footprint.y0);
    if (!largest || span > largest.span) largest = { footprint, span };
  }
  addRoofSkylights(house, group, futureShown);
  addGreenhouseRoofs(house, group, futureShown);
  if (largest) {
    const footprint = largest.footprint;
    const label = makeSprite("Placeholder roof", false, { priority: 1, px: 30 });
    const midX = (footprint.x0 + footprint.x1) / 2;
    const midY = (footprint.y0 + footprint.y1) / 2;
    const rise = ((footprint.y1 - footprint.y0) / 2) * house.roof.pitchRiseOverRun;
    label.position.set(midX, house.roof.plateHeight + rise + 3.2, -midY);
    group.add(label);
  }
  return group;
}

const GREENHOUSE_GLASS = new THREE.MeshStandardMaterial({
  color: 0xb7d4de,
  roughness: 0.06,
  metalness: 0.05,
  transparent: true,
  opacity: 0.4,
  side: THREE.DoubleSide,
  depthWrite: false,
});
share(GREENHOUSE_GLASS);
const GREENHOUSE_TIMBER = new THREE.MeshStandardMaterial({ color: 0x8a6240, roughness: 0.8 });
share(GREENHOUSE_TIMBER);

/** Plan points [x, y, height] to one mesh of triangles. */
function planTriangles(tris, material) {
  const positions = [];
  for (const tri of tris) for (const [x, y, h] of tri) positions.push(x, h, -y);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

/** A timber bar between two plan points [x, y, height]. */
function timberBar(a, b, size = 0.25) {
  const from = new THREE.Vector3(a[0], a[2], -a[1]);
  const to = new THREE.Vector3(b[0], b[2], -b[1]);
  const length = from.distanceTo(to);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(size, size, length), GREENHOUSE_TIMBER);
  bar.position.copy(from).add(to).multiplyScalar(0.5);
  bar.lookAt(to);
  bar.castShadow = true;
  return bar;
}

/**
 * Each greenhouse's glass roof: one slope facing south at the room's sun angle,
 * rafters about every 4 ft, glass triangles on the east and west above the walls,
 * and glass on the north above a glass north wall.
 */
function addGreenhouseRoofs(house, group, futureShown) {
  const shown = (room) => futureShown || room.phase !== "future";
  for (const { roof } of greenhouseRoofs(house, shown)) {
    const { x0, x1, y0, y1, eave, peak } = roof;
    const sw = [x0, y0, eave];
    const se = [x1, y0, eave];
    const nw = [x0, y1, peak];
    const ne = [x1, y1, peak];
    const tris = [[sw, se, ne], [sw, ne, nw]];
    // East and west: the triangle between the wall tops and the slope.
    tris.push([[x0, y0, eave], [x0, y1, peak], [x0, y1, eave]]);
    tris.push([[x1, y0, eave], [x1, y1, eave], [x1, y1, peak]]);
    if (roof.northGlass && peak > roof.northTop + 0.05) {
      const top = roof.northTop;
      tris.push([[x0, y1, top], [x1, y1, top], [x1, y1, peak]], [[x0, y1, top], [x1, y1, peak], [x0, y1, peak]]);
    }
    const glass = planTriangles(tris, GREENHOUSE_GLASS);
    glass.userData.roofSurface = true;
    group.add(glass);
    const bays = Math.max(1, Math.round((x1 - x0) / 4));
    for (let i = 0; i <= bays; i += 1) {
      const x = x0 + ((x1 - x0) * i) / bays;
      group.add(timberBar([x, y0, eave], [x, y1, peak]));
    }
    group.add(timberBar(sw, se, 0.3));
    group.add(timberBar(nw, ne, 0.3));
  }
}

const SKYLIGHT_GLASS = new THREE.MeshStandardMaterial({
  color: 0xa9d3e6,
  roughness: 0.08,
  metalness: 0.35,
  transparent: true,
  opacity: 0.7,
  side: THREE.DoubleSide,
});
share(SKYLIGHT_GLASS);
const SKYLIGHT_FRAME = new THREE.LineBasicMaterial({ color: 0x2f5d73 });
share(SKYLIGHT_FRAME);

function skylightShown(item, futureShown) {
  return item.phase !== "future" || futureShown;
}

/** Glass laid on the roof surface over each skylight, found by dropping a ray onto the roof. */
function addRoofSkylights(house, group, futureShown) {
  const surfaces = group.children.filter((child) => child.userData?.roofSurface);
  if (!surfaces.length) return;
  for (const mesh of surfaces) mesh.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  for (const item of house.skylights || []) {
    if (!skylightShown(item, futureShown)) continue;
    const corners = [];
    for (const point of skylightFootprint(item, house, futureShown)) {
      ray.set(new THREE.Vector3(point.x, 400, -point.y), down);
      const hit = ray.intersectObjects(surfaces, false)[0];
      if (!hit) break;
      corners.push(new THREE.Vector3(point.x, hit.point.y + 0.18, -point.y));
    }
    if (corners.length !== 4) continue;
    const geometry = new THREE.BufferGeometry().setFromPoints([corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]]);
    geometry.computeVertexNormals();
    const glass = new THREE.Mesh(geometry, SKYLIGHT_GLASS.clone());
    glass.userData.pick = { type: "skylight", id: item.id };
    group.add(glass);
    const frame = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(corners), SKYLIGHT_FRAME);
    group.add(frame);
  }
}

/** Skylight outlines at ceiling height, for when the roof is hidden or ghosted. */
function buildSkylightOutlines(house) {
  const group = new THREE.Group();
  const height = ceilingHeight(house) + 0.05;
  for (const item of house.skylights || []) {
    const corners = skylightFootprint(item, house).map((point) => new THREE.Vector3(point.x, height, -point.y));
    const glass = new THREE.Mesh(
      new THREE.BufferGeometry().setFromPoints([corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]]),
      new THREE.MeshBasicMaterial({ color: 0xa9d3e6, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
    );
    glass.userData.pick = { type: "skylight", id: item.id };
    glass.userData.phase = item.phase;
    group.add(glass);
    const frame = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(corners), SKYLIGHT_FRAME);
    frame.userData.phase = item.phase;
    group.add(frame);
    // The light shaft up through the attic, as see-through drywall.
    const build = skylightBuild(house, item);
    const base = ceilingHeight(house);
    for (const side of build.shaft.sides) {
      if (side.length < 0.05 || (side.heightA < 0.05 && side.heightB < 0.05)) continue;
      const a0 = new THREE.Vector3(side.a.x, base, -side.a.y);
      const b0 = new THREE.Vector3(side.b.x, base, -side.b.y);
      const a1 = new THREE.Vector3(side.a.x, base + side.heightA, -side.a.y);
      const b1 = new THREE.Vector3(side.b.x, base + side.heightB, -side.b.y);
      const wall = new THREE.Mesh(
        new THREE.BufferGeometry().setFromPoints([a0, b0, b1, a0, b1, a1]),
        SHAFT_WALL,
      );
      wall.userData.pick = { type: "skylight", id: item.id };
      wall.userData.phase = item.phase;
      group.add(wall);
      const edge = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([a1, b1, b0, b1]), SKYLIGHT_FRAME);
      edge.userData.phase = item.phase;
      group.add(edge);
    }
  }
  return group;
}

const AWNING = new THREE.MeshStandardMaterial({ color: 0x7a5a3e, roughness: 0.7 });

/** Fixed awnings over windows: a thin board out from the wall face. */
function buildAwnings(house) {
  const group = new THREE.Group();
  for (const piece of awningPieces(house)) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(piece.length, 0.15, piece.depth), AWNING);
    mesh.position.set(piece.center.x, piece.height + 0.075, -piece.center.y);
    mesh.rotation.y = piece.angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.pick = { type: "opening", id: piece.opening.id };
    mesh.userData.phase = piece.wall.phase;
    group.add(mesh);
  }
  return group;
}

const SHAFT_WALL = new THREE.MeshBasicMaterial({ color: 0xf3efe6, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
share(SHAFT_WALL);

// Labels are drawn once per text and reused across rebuilds (each one is a
// canvas uploaded to the graphics card). The oldest are freed past LABEL_CAP.
const LABEL_CAP = 400;
const labelCache = new Map();
function makeSprite(text, muted = false, options = {}) {
  const key = `${muted ? 1 : 0}|${text}`;
  let entry = labelCache.get(key);
  if (entry) {
    labelCache.delete(key);
    labelCache.set(key, entry);
  } else {
    entry = drawLabel(text, muted);
    labelCache.set(key, entry);
    if (labelCache.size > LABEL_CAP) {
      const [oldKey, old] = labelCache.entries().next().value;
      labelCache.delete(oldKey);
      old.material.map.dispose();
      old.material.dispose();
    }
  }
  const sprite = new THREE.Sprite(entry.material);
  const spec = typeof options === "number"
    ? { priority: options >= 10 ? 1 : 0, px: 28 }
    : { priority: options.priority ?? 2, px: options.px ?? 32 };
  sprite.userData.screenLabel = { ...spec, aspect: entry.aspect };
  sprite.scale.set(6, 1.5, 1);
  return sprite;
}

function drawLabel(text, muted) {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  const fontPx = 64;
  const lines = String(text || "").split("\n").filter((line) => line.length).slice(0, 3);
  const shown = lines.length ? lines : [""];
  g.font = `600 ${fontPx}px Georgia, serif`;
  const textW = Math.max(...shown.map((line) => Math.ceil(g.measureText(line).width)), 40);
  canvas.width = Math.max(160, textW + 72);
  canvas.height = fontPx * shown.length + 48;
  g.font = `600 ${fontPx}px Georgia, serif`;
  g.clearRect(0, 0, canvas.width, canvas.height);
  roundRect(g, 4, 4, canvas.width - 8, canvas.height - 8, 28);
  g.fillStyle = muted ? "rgba(247, 243, 235, 0.78)" : "rgba(247, 243, 235, 0.94)";
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = muted ? "#6F6458" : "#2A241B";
  g.stroke();
  g.fillStyle = muted ? "#6F6458" : "#2A241B";
  g.textAlign = "center";
  g.textBaseline = "middle";
  shown.forEach((line, index) => {
    g.fillText(line, canvas.width / 2, 24 + fontPx * (index + 0.5));
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = share(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  return { material, aspect: canvas.width / canvas.height };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
