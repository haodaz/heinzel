// The walkable night workshop (client only, loaded on demand): voxel props built in code, pixel characters on
// camera-facing planes, an orthographic camera looking down at a cut-away corner, bloom on the glowing bits.
// Adapted from Life RPG's world engine (lib/world3d/engine.ts) and trimmed to one room.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ELF_ROLES, STATION_IDS, elfIsWorking, stationForStatus, type ElfRole, type StationId } from "../office/stations";
import type { IntakeRequest } from "../types";
import { meshVoxelGrid } from "../voxel/VoxelMesher";
import { createVoxelHandle, type VoxelHandle } from "../voxel/VoxelMaterial";
import type { VoxelBuilder } from "../voxel/VoxelBuilder";
import {
  clampZoom,
  deadZone,
  followFocus,
  frameWorld,
  lerpFactor,
  maxZoom,
  pixelsPerUnitFor,
  stepFrame,
  type CameraView,
  type Frame,
  type ViewBounds,
} from "../world/camera";
import { scatterSnow } from "../world/snow";
import type { TalkTarget } from "../world/dialogue";
import { buildGrid, findPath, slide, type WalkGrid } from "../world/grid";
import {
  BLOCKERS,
  CARD_SPOTS,
  CELL,
  CREW_POSTS,
  HOTSPOTS,
  BUILDING_ROOMS,
  ROOM,
  STATION_HOTSPOTS,
  WALK_AREAS,
  WALK_MARGIN,
  WALL_SEGMENTS,
  hotspot,
  nearestTarget,
  type Point,
} from "../world/layout";
import { CARD_URL, OWNER_SHEET, sheetBase, type AvatarSheet, type CharacterId } from "../world/manifest";
import { isWalkable } from "../world/grid";
import type { ReturnSpot } from "../world/returnSpot";
import { arrivals, planTransfers, type Transfer } from "../world/transfers";
import { Actor, appearanceMap, clearSheetCache, disposeSprite, facingFor, makeBadge, makeCard, makeCardMaterial } from "./actors";
import { colorsKey, type LookColors } from "../world/appearance";
import * as P from "./props";
import * as Q from "./props2";
import * as R from "./props3";
import { createBoardTexture } from "./boardTexture";
import { CREATURES, CRYSTAL_SPOTS, MUSHROOM_SPOTS, SPARKLES_AT, type CreatureId } from "../world/creatures";
import { sameTarget } from "../world/dialogue";
import type { Locale } from "../i18n/locale";
import {
  BOARD_PLACE,
  ENTRANCE,
  FRONT_DOOR_WIDTH,
  FRONT_DOOR_X,
  FRONT_WALL_HEIGHT,
  HALL_FOOTPRINT,
  MAIL_SLOT,
  PORCH,
  PORCH_STEP,
} from "../world/rooms/hall";
import { beamStubs, type Placement } from "../world/building";
import { layoutPlacements, type LayoutItem } from "../world/furniture";
import { labelOpacity, labelScreen, labelText } from "../world/labels";
import {
  BRIDGE_AT,
  CATS,
  FOUNTAIN_AT,
  HOUSES,
  LANTERNS,
  STREET_VIEW,
  TOWN,
  canalMesh,
  groundMesh,
  skyTexture,
} from "./street";
import { SIGN_WORLD, makeShopSign } from "./shopSign";
import { makePlaqueMesh } from "./plaque";
import { NPC_NAMES, PLAQUE_HEIGHT, plaqueSpot, plaqueTip, zoneIcon, type NpcId } from "../world/plaques";
import { CREATOR_SHEETS, creatureSheetBase } from "../world/manifest";

export interface WorkshopEvents {
  /** The thing the visitor could talk to now changed (null: nothing close enough). */
  onNear: (target: TalkTarget | null) => void;
  /** The visitor pressed Talk, or arrived at something they clicked. */
  onInteract: (target: TalkTarget) => void;
  /** WebGL stopped working (context lost): show the flat scene instead. */
  onFailure: () => void;
  /** The pointer rests on (or left) something that opens a feature: its hotspot, and where on the canvas (px). */
  onHover?: (target: TalkTarget | null, at: { x: number; y: number } | null) => void;
}

/** A pointer on the floor, for the place mode (world units). */
export interface FloorPointer {
  type: "down" | "move" | "up";
  x: number;
  z: number;
}

export interface WorkshopOptions {
  mobile: boolean;
  reducedMotion: boolean;
  look: AvatarSheet;
  /** Where the visitor stood when they last left the workshop in this tab (null: start at the front door). */
  returnSpot?: ReturnSpot | null;
  /** The UI language: labels in the room show only this one. */
  locale?: Locale;
}

type Text = { zh: string; en: string };

const YAW = 0.66;
const PITCH = 0.62;
const SPEED = 4;
const CREW_SPEED = 2.8;
/** The top of the one-voxel plank floor (16 voxels per unit). */
const FLOOR = 1 / 16;
const PROMPT_HEIGHT = 1.25;
/** Characters are small next to the room: about 0.9 units, roughly one desk high. */
const CHAR_SCALE = 0.56;
/** The visible height of a standing character (the figure fills about three quarters of its 104 px frame). */
const CHARACTER_HEIGHT = (104 / 55) * CHAR_SCALE * 0.75;
/** The plinth the building stands on, above the street. */
const PLINTH = 0.3;
/** How far back the fixed camera stands (an orthographic view: only the clipping planes depend on it). */
const CAMERA_DISTANCE = 90;
/**
 * The camera area: the building with a little air around it and the street in front of it. The camera never shows
 * much beyond it, and zooming all the way out shows all of it.
 */
const CAMERA_OUTLINE: readonly [number, number, number][] = (() => {
  const b = ROOM.bounds;
  const s = STREET_VIEW;
  const area = { x0: b.x0 - 4, x1: b.x1 + 3, z0: b.z0 - 3, z1: Math.min(s.z1, b.z1 + 4) };
  const points: [number, number, number][] = [];
  for (const x of [area.x0, area.x1]) for (const z of [area.z0, area.z1]) points.push([x, -PLINTH, z]);
  points.push([b.x0, ROOM.wallHeight + 0.6, b.z0], [b.x1, ROOM.wallHeight + 0.6, b.z0], [b.x0, ROOM.wallHeight, b.z1]);
  return points;
})();
/** Where the reception elf stands to take letters out of the in-tray just inside the front door. */
const INTRAY_STAND: Point = { x: CARD_SPOTS.inbox.x, z: CARD_SPOTS.inbox.z - 0.7 };
/** Height of the lying figure's middle: just above the quilt, so most of her shows. */
const SLEEP_HEIGHT = 0.74;
/** Her seated working sprite (it brings its own desk and laptop) stands on her platform, at her desk block. */
const CREATOR_DESK_SPOT: Point = { x: 8, z: -2.2 };
const PLATFORM_TOP = 3 / 16;
/** Her sleeping sprite (under the patchwork quilt, on the pillow) lies along the bed, turned to face the room. */
const BED_SPRITE = { x: 20.5, y: 0.3, z: -7.05, scale: 0.45 } as const;
/** The pixel creatures' size (world units per sheet pixel, times this) and loop speed, from creatures/manifest.json. */
const CREATURE_LOOKS: Record<CreatureId, { scale: number; fps: number }> = {
  dragon: { scale: 0.34, fps: 3 },
  fox: { scale: 0.38, fps: 3 },
  owl: { scale: 0.34, fps: 2 },
  rabbit: { scale: 0.3, fps: 2 },
};

type Leg = { to: Point; arrive: () => void };

interface CrewMember {
  role: ElfRole;
  actor: Actor;
  post: Point;
  pos: Point;
  path: Point[];
  legs: Leg[];
  jobs: Transfer[];
  carrying: THREE.Group | null;
  sparkles: THREE.Points | null;
}

interface Particles {
  points: THREE.Points;
  step: (positions: Float32Array, dt: number, t: number) => void;
}

interface Drop {
  card: THREE.Group;
  requestId: string;
  from: number;
  to: number;
  t: number;
}

const KEY_DIRECTIONS: Record<string, [number, number]> = {
  w: [0, 1],
  arrowup: [0, 1],
  s: [0, -1],
  arrowdown: [0, -1],
  a: [-1, 0],
  arrowleft: [-1, 0],
  d: [1, 0],
  arrowright: [1, 0],
};

const targetsEqual = sameTarget;

/** Turns a move in world space into the facing it shows on screen. */
function facingOfMove(dx: number, dz: number) {
  const sr = dx * Math.cos(YAW) - dz * Math.sin(YAW);
  const sf = dx * Math.sin(YAW) + dz * Math.cos(YAW);
  return facingFor(sr, sf);
}

function shadowBlob(radius: number): THREE.Mesh {
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 20),
    new THREE.MeshBasicMaterial({ color: 0x3b2a22, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  return blob;
}

/** Waits a frame so building the room does not freeze the page. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export class Workshop {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 220);
  private readonly root = new THREE.Group();
  private readonly composer: EffectComposer | null = null;
  private readonly grid: WalkGrid = buildGrid(ROOM.bounds, BLOCKERS, CELL, WALK_MARGIN, WALK_AREAS);
  private readonly clock = new THREE.Clock();
  private readonly ray = new THREE.Raycaster();
  private readonly handles: VoxelHandle[] = [];
  private readonly particles: Particles[] = [];
  private readonly candles: { group: THREE.Group; base: number; phase: number }[] = [];
  private readonly hits: { mesh: THREE.Mesh; target: TalkTarget; stand: () => Point }[] = [];
  private readonly crew = new Map<ElfRole, CrewMember>();
  private readonly cardMaterial = makeCardMaterial(CARD_URL);
  private readonly stackGroups = new Map<StationId, THREE.Group>();
  private readonly stackBadges = new Map<StationId, THREE.Sprite>();
  private readonly drops: Drop[] = [];
  private readonly zees: THREE.Sprite[] = [];
  /** The pixel-art shop sign hanging under the porch roof. */
  private shopSign: ReturnType<typeof makeShopSign> | null = null;
  private look: AvatarSheet = "visitor_1";
  /** The owner herself walks the workshop: her NPC (desk or bed) is hidden and cannot be talked to. */
  private ownerPresent = false;
  /** The avatar editor's colour choice for the visitor (colorsKey), "" for the sheet's own colours. */
  private lookKey = "";
  private readonly labels: { element: HTMLElement; at: THREE.Vector3; text: Text; sub?: Text }[] = [];
  private locale: Locale = "zh";
  /** The front wall's doorway: it fades while the visitor is inside so it hides nothing (the porch roof stays solid). */
  private readonly frontParts: THREE.Group[] = [];
  private frontOpacity = 1;
  private readonly creatures: {
    id: CreatureId;
    group: THREE.Group;
    pos: Point;
    step: (dt: number, t: number) => void;
  }[] = [];
  private creatorBusy: { dots: THREE.Sprite; papers: THREE.Group; steam: THREE.Points } | null = null;
  /** Each zone's hanging pixel plaque and the hover spot over it that shows the zone's name and one line. */
  private readonly plaques: { element: HTMLElement; at: THREE.Vector3; title: Text; line?: Text; mesh: THREE.Mesh; phase: number }[] = [];
  /** NPC names, shown only while the visitor is near or the pointer rests on that NPC, right above them. */
  private readonly nameTags: { element: HTMLElement; npc: NpcId }[] = [];
  private readonly creatureActors: Actor[] = [];
  private labelLayer: HTMLElement | null = null;
  private board: {
    mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
    texture: THREE.CanvasTexture;
    update: (requests: readonly IntakeRequest[]) => void;
  } | null = null;
  private hovered: TalkTarget | null = null;
  private editHandler: ((pointer: FloorPointer) => void) | null = null;
  private editDown = false;
  private selectionOutline: THREE.Line | null = null;
  /** Each room's furniture meshes, so the place mode can rebuild one room. */
  private readonly furniture = new Map<string, VoxelHandle[]>();
  private sky: THREE.Texture | null = null;
  private ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null;
  private canal: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null;
  private stationCounts: Partial<Record<StationId, number>> = {};
  private readonly keys = new Set<string>();
  private view: CameraView = {
    world: { minX: -1, maxX: 1, minY: -1, maxY: 1 },
    size: { w: 1, h: 1 },
    pixelsPerUnit: 40,
  };
  private buildingView: ViewBounds = { minX: -1, maxX: 1, minY: -1, maxY: 1 };
  private frame: Frame = { cx: 0, cy: 0, hw: 1, hh: 1 };
  /** Where the camera looks (view plane); it trails the visitor through a small dead zone. */
  private camFocus: { x: number; y: number } | null = null;
  /** Canvas pixels covered on the right by a docked panel (the canvas keeps its size), and the eased value shown. */
  private insetRight = 0;
  private insetShown = 0;
  /** The camera focus to come back to (the return spot), used by the first resize instead of the visitor's. */
  private restoredFocus: { x: number; y: number } | null = null;
  private readonly size = { w: 1, h: 1 };
  private visitor!: Actor;
  private visitorShadow!: THREE.Mesh;
  private visitorPos: Point = { ...ROOM.spawn };
  private visitorPath: Point[] = [];
  private pending: TalkTarget | null = null;
  private creator!: Actor;
  private creatorAwake = false;
  private near: TalkTarget | null = null;
  private stick: [number, number] = [0, 0];
  private requests: IntakeRequest[] | null = null;
  /** Cards drawn somewhere other than their status says (still waiting to be picked up). */
  private readonly shownAt = new Map<string, StationId>();
  /** Cards not drawn in any stack: carried by an elf or falling into the tray. */
  private readonly hidden = new Set<string>();
  private paused = false;
  /** The dashboard's live preview: the whole room, no input. */
  private preview = false;
  private zoom = 1;
  /** Fingers on the canvas, for pinch zoom. */
  private readonly touches = new Map<number, { x: number; y: number }>();
  private pinch: number | null = null;
  private visible = true;
  private raf = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersection: IntersectionObserver | null = null;

  constructor(
    private readonly el: HTMLElement,
    private readonly prompt: HTMLElement,
    private readonly events: WorkshopEvents,
    private readonly options: WorkshopOptions,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !options.mobile, alpha: false, powerPreference: "default" });
    this.renderer.setPixelRatio(Math.min(options.mobile ? 1.5 : 2, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !options.mobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = this.renderer.domElement;
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
    canvas.setAttribute("aria-hidden", "true");
    el.appendChild(canvas);
    this.locale = options.locale ?? "zh";
    this.scene.background = new THREE.Color(0x0e0c16);
    this.scene.add(this.root);
    if (!options.mobile) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.4, 0.93));
      this.composer.addPass(new OutputPass());
    }
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("webglcontextlost", this.onContextLost);
    el.addEventListener("keydown", this.onKeyDown);
    el.addEventListener("keyup", this.onKeyUp);
    el.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", this.resize);
    } else {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(el);
    }
    if (typeof IntersectionObserver !== "undefined") {
      this.intersection = new IntersectionObserver((entries) => {
        this.visible = entries.some((entry) => entry.isIntersecting);
      });
      this.intersection.observe(el);
    }
  }

  /**
   * Builds the room a few props per frame, then starts the loop. Resolves once the room is on screen. `onStep` hears
   * each part as it is done ("room", "furniture", "characters"), for the loading line.
   */
  async start(onStep?: (step: "room" | "furniture" | "characters") => void): Promise<void> {
    this.lights();
    this.buildRoom();
    this.buildBoard();
    onStep?.("room");
    await nextFrame();
    if (this.disposed) return;
    this.buildFurniture();
    onStep?.("furniture");
    await nextFrame();
    if (this.disposed) return;
    this.buildFantasy();
    this.buildStreet();
    this.buildPeople();
    onStep?.("characters");
    this.buildHits();
    for (const station of STATION_IDS) {
      const group = new THREE.Group();
      const spot = CARD_SPOTS[station];
      group.position.set(spot.x, spot.y + FLOOR, spot.z);
      this.root.add(group);
      this.stackGroups.set(station, group);
    }
    this.rebuildStacks();
    if (this.options.returnSpot) this.restoreSpot(this.options.returnSpot);
    this.resize();
    this.clock.start();
    this.loop();
  }

  // ---------- building ----------

  private place(grid: VoxelBuilder, x: number, y: number, z: number, rotY = 0, glow = 1.3, scale = 1): THREE.Group {
    const { stdBuf, emiBuf } = meshVoxelGrid(grid);
    const handle = createVoxelHandle(stdBuf, emiBuf, !this.options.mobile);
    handle.group.scale.setScalar(P.MODEL_SCALE * scale);
    handle.group.position.set(x, y, z);
    handle.group.rotation.y = rotY;
    handle.setEmissiveStrength(glow);
    this.root.add(handle.group);
    this.handles.push(handle);
    return handle.group;
  }

  private lights(): void {
    // cool moonlight over the sleeping town; the warmth inside comes from the rooms' own lamps
    this.root.add(new THREE.HemisphereLight(0xe8dcff, 0x3a2c2a, 0.95));
    this.root.add(new THREE.AmbientLight(0xfff0dc, 0.35));
    const moon = new THREE.DirectionalLight(0xc8d4ff, 1.05);
    moon.position.set(8, 16, 12);
    moon.target.position.set(2, 0, -2);
    this.root.add(moon.target);
    if (!this.options.mobile) {
      moon.castShadow = true;
      moon.shadow.mapSize.set(2048, 2048);
      Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 20, bottom: -20, near: 0.5, far: 60 });
      moon.shadow.bias = -0.0008;
    }
    this.root.add(moon);
    for (const room of BUILDING_ROOMS) {
      if (!room.open) continue;
      for (const spec of room.lights ?? []) {
        if (this.options.mobile && spec.intensity < 3) continue;
        const light = new THREE.PointLight(spec.color, spec.intensity, spec.distance, 1.4);
        light.position.set(spec.x, spec.y, spec.z);
        this.root.add(light);
      }
    }
  }

  /** Floors, walls (or archways where two rooms meet), closed doors with their signs, all from the room list. */
  private buildRoom(): void {
    const H = ROOM.wallHeight;
    const quarter = Math.PI / 2;
    for (const room of BUILDING_ROOMS) {
      if (!room.open) continue;
      const f = room.footprint;
      const w = f.x1 - f.x0;
      const d = f.z1 - f.z0;
      this.place(P.plinth(w + 0.2, d + 0.2, PLINTH), (f.x0 + f.x1) / 2, -PLINTH, (f.z0 + f.z1) / 2, 0, 1, 4);
      this.place(P.floorSlab(w, d), (f.x0 + f.x1) / 2, 0, (f.z0 + f.z1) / 2, 0, 1, 2);
    }
    const closed = BUILDING_ROOMS.filter((room) => !room.open);
    for (const segment of WALL_SEGMENTS) {
      const room = BUILDING_ROOMS.find((candidate) => candidate.id === segment.space);
      if (!room) continue;
      const f = room.footprint;
      const length = segment.to - segment.from;
      const mid = (segment.from + segment.to) / 2;
      if (segment.kind === "opening") {
        if (segment.wall === "left") this.place(P.archway(length, H), f.x0, FLOOR, mid, quarter);
        else this.place(P.archway(length, H), mid, FLOOR, f.z0);
        continue;
      }
      const features = room.wallFeatures ?? {};
      const within = (at: number | undefined) =>
        at !== undefined && at > segment.from && at < segment.to ? at : undefined;
      if (segment.wall === "back") {
        const doors = closed
          .filter((other) => other.door.space === room.id && other.door.wall === "back" && within(other.door.at) !== undefined)
          .map((other) => other.door.at - segment.from);
        const windows = (features.windows ?? []).filter((at) => within(at) !== undefined).map((at) => at - segment.from);
        const grid = P.wall(length, H, { windows, closedDoors: doors, starry: features.starry });
        this.place(grid, mid, 0, f.z0 + 1 / 16);
      } else {
        // a left wall runs along −z once turned: its start is at the front (z = to)
        const windows = (features.sideWindows ?? []).filter((at) => within(at) !== undefined).map((at) => segment.to - at);
        const grid = P.wall(length, H, { windows });
        this.place(grid, f.x0 + 1 / 16, 0, mid, quarter);
      }
    }
    // short ceiling-beam stubs along the back wall (the ceiling is cut away), and the signboards over the work zones
    for (const room of BUILDING_ROOMS) {
      if (!room.open) continue;
      for (const stub of beamStubs(room)) {
        this.place(Q.beamStub(stub.length), stub.x, H - 0.25, stub.z, 0, 1, 2);
      }
      // no floating titles: a small hanging pixel plaque beside each zone's NPC, its name on hover
      for (const sign of room.signs ?? []) {
        const at = plaqueSpot(sign, { ...CREW_POSTS, creator: CREATOR_DESK_SPOT });
        this.addPlaque(zoneIcon(sign.id), sign.label, sign.subtitle, at.x, at.y, at.z);
      }
    }
    for (const room of closed) {
      const host = BUILDING_ROOMS.find((candidate) => candidate.id === room.door.space)?.footprint;
      if (!host) continue;
      const at = room.door.wall === "back" ? { x: room.door.at, z: host.z0 + 0.3 } : { x: host.x0 + 0.3, z: room.door.at };
      this.addPlaque("door", room.label, { zh: "即将开放", en: "Coming soon" }, at.x, PLAQUE_HEIGHT + 0.3, at.z + 0.1);
    }
    this.buildEntrance();
  }

  /**
   * The front of the hall, at the bottom of the screen: a low cut-away wall either side of the doorway, the doorway
   * with the brass mail slot, and the roofed porch (玄关) on the street: deck, step, posts with lanterns, a doormat and
   * the hanging shop sign. The tall parts fade while the visitor is inside so they never hide the hall.
   */
  private buildEntrance(): void {
    const f = HALL_FOOTPRINT;
    const wallZ = f.z1 - 0.08;
    const width = ENTRANCE.post * 2 + ENTRANCE.door + ENTRANCE.panel;
    const left = FRONT_DOOR_X - FRONT_DOOR_WIDTH / 2 - ENTRANCE.post;
    const right = left + width;
    for (const [a, b] of [
      [f.x0, left],
      [right, f.x1],
    ]) {
      if (b - a > 0.05) this.place(R.lowWall(b - a, FRONT_WALL_HEIGHT), (a + b) / 2, 0, wallZ);
    }
    const fade = (group: THREE.Group) => {
      group.traverse((object) => {
        if (object instanceof THREE.Mesh) (object.material as THREE.Material).transparent = true;
      });
      this.frontParts.push(group);
    };
    fade(this.place(R.frontEntrance(ENTRANCE, MAIL_SLOT.y), left + width / 2, 0, wallZ));
    // the door stands open into the hall, along the inside of its left post
    this.place(R.doorLeaf(FRONT_DOOR_WIDTH - 0.1, ENTRANCE.height - 0.2), left + ENTRANCE.post + 0.05, FLOOR, f.z1 - 0.7, Math.PI / 2);
    // the porch deck and the step down to the street
    const porchW = PORCH.x1 - PORCH.x0;
    const porchD = PORCH.z1 - PORCH.z0;
    const porchX = (PORCH.x0 + PORCH.x1) / 2;
    this.place(P.plinth(porchW + 0.1, porchD, PLINTH), porchX, -PLINTH, (PORCH.z0 + PORCH.z1) / 2, 0, 1, 4);
    this.place(P.floorSlab(porchW, porchD), porchX, 0, (PORCH.z0 + PORCH.z1) / 2, 0, 1, 2);
    this.place(
      P.plinth(PORCH_STEP.x1 - PORCH_STEP.x0, PORCH_STEP.z1 - PORCH_STEP.z0, PLINTH / 2),
      (PORCH_STEP.x0 + PORCH_STEP.x1) / 2,
      -PLINTH,
      (PORCH_STEP.z0 + PORCH_STEP.z1) / 2,
      0,
      1,
      4,
    );
    this.place(R.doormat(), FRONT_DOOR_X, FLOOR, f.z1 + 0.55);
    // the porch roof is solid (wood boards and tiles under snow); only the hall's front wall is cut away
    this.place(R.porchRoof(porchW, porchD), porchX, 0, (PORCH.z0 + PORCH.z1) / 2, 0, 2);
    // the hanging shop sign: a wooden board with painted pixel letters on two chains under the front beam,
    // turned a little toward the street corner the camera looks from
    this.place(R.signBracket(1.4), porchX, 2.02, PORCH.z1 - 0.12);
    const shop = makeShopSign();
    shop.position.set(porchX, 1.98 - SIGN_WORLD.h / 2 - 0.05, PORCH.z1 - 0.1);
    shop.rotation.y = YAW * 0.35;
    this.root.add(shop);
    this.shopSign = shop;
    // the porch lanterns' warm light falls on the sign's face from the street side
    const light = new THREE.PointLight(0xffc070, this.options.mobile ? 1.5 : 2.5, 5, 1.6);
    light.position.set(porchX, 1.75, PORCH.z1 + 0.6);
    this.root.add(light);
  }

  /** The entrance fades to let the hall show while the visitor is inside, and is solid on the porch. */
  private stepFront(dt: number): void {
    const want = this.visitorPos.z > HALL_FOOTPRINT.z1 - 0.4 || this.preview ? 1 : 0.35;
    const next = this.options.reducedMotion ? want : this.frontOpacity + (want - this.frontOpacity) * lerpFactor(dt, 6);
    if (Math.abs(next - this.frontOpacity) < 1e-3 && next === want && this.frontOpacity === want) return;
    this.frontOpacity = next;
    for (const group of this.frontParts) {
      group.traverse((object) => {
        if (object instanceof THREE.Mesh) (object.material as THREE.Material).opacity = next;
      });
    }
  }

  private buildFurniture(): void {
    for (const room of BUILDING_ROOMS) {
      if (!room.open) continue;
      this.placeFurniture(room.id, room.props);
    }
  }

  /** Places a room's furniture, replacing what was there (the place mode calls this on every change). */
  private placeFurniture(roomId: string, props: readonly Placement[]): void {
    for (const handle of this.furniture.get(roomId) ?? []) {
      this.root.remove(handle.group);
      handle.dispose();
      const at = this.handles.indexOf(handle);
      if (at >= 0) this.handles.splice(at, 1);
    }
    const handles: VoxelHandle[] = [];
    for (const placed of props) {
      this.place(placed.build(), placed.x, placed.y + FLOOR, placed.z, placed.rotY ?? 0, placed.glow ?? 1.3, placed.scale ?? 1);
      handles.push(this.handles[this.handles.length - 1]);
    }
    this.furniture.set(roomId, handles);
  }

  /** The place mode: shows a room's furniture as laid out now (not yet saved anywhere). */
  setRoomLayout(roomId: string, items: readonly LayoutItem[]): void {
    if (this.furniture.size === 0) return;
    this.placeFurniture(roomId, layoutPlacements(items));
  }

  /**
   * A crisp HTML label over a signboard in the current language, with an optional one-line subtitle (the zone's
   * job), moved every frame to follow its point in the room. A label that `opens` something walks the visitor there.
   */
  private addLabel(text: Text, x: number, y: number, z: number, className = "zone-label", sub?: Text, opens?: string): void {
    if (!this.labelLayer) {
      this.labelLayer = document.createElement("div");
      this.labelLayer.className = "zone-labels";
      this.labelLayer.setAttribute("aria-hidden", "true");
      this.el.appendChild(this.labelLayer);
    }
    const element = document.createElement("span");
    element.className = className;
    const spot = opens ? HOTSPOTS.find((candidate) => candidate.id === opens) : undefined;
    if (spot) {
      element.classList.add("is-link");
      element.addEventListener("click", () => {
        if (!this.paused && !this.preview && !this.editHandler) this.guideTo({ kind: "spot", id: spot.id });
      });
    }
    this.labelLayer.appendChild(element);
    const label = { element, at: new THREE.Vector3(x, y, z), text, sub };
    this.labels.push(label);
    this.writeLabel(label);
  }

  private writeLabel(label: { element: HTMLElement; text: Text; sub?: Text }): void {
    label.element.textContent = labelText(label.text, this.locale);
    if (label.sub) {
      const sub = document.createElement("span");
      sub.className = "zone-label-sub";
      sub.textContent = labelText(label.sub, this.locale);
      label.element.appendChild(sub);
    }
  }

  /** Switches the room's labels to the UI language. */
  setLocale(locale: Locale): void {
    if (locale === this.locale) return;
    this.locale = locale;
    for (const label of this.labels) this.writeLabel(label);
    for (const plaque of this.plaques) this.writePlaque(plaque);
    for (const tag of this.nameTags) tag.element.textContent = NPC_NAMES[tag.npc][locale];
  }

  private placeLabels(): void {
    if (!this.labelLayer) return;
    this.labelLayer.style.opacity = String(this.preview ? 0.85 : labelOpacity(this.zoom, maxZoom(this.view)));
    const point = new THREE.Vector3();
    const put = (element: HTMLElement, at: THREE.Vector3, shown = true) => {
      point.copy(at).project(this.camera);
      const placed = labelScreen(point, this.size);
      const visible = shown && placed.visible;
      element.style.visibility = visible ? "visible" : "hidden";
      if (visible) element.style.transform = `translate(${placed.x.toFixed(1)}px, ${placed.y.toFixed(1)}px) translate(-50%, -50%)`;
    };
    for (const plaque of this.plaques) put(plaque.element, plaque.at, !this.preview);
    const head = new THREE.Vector3();
    for (const tag of this.nameTags) {
      const actor = tag.npc === "creator" ? this.creator : this.crew.get(tag.npc)?.actor;
      if (!actor) continue;
      head.copy(actor.group.position);
      head.y += tag.npc === "creator" ? (this.creatorAwake ? 1.45 : 0.95) : 1.2;
      put(tag.element, head, !this.preview && this.focused(tag.npc));
    }
    for (const label of this.labels) {
      point.copy(label.at).project(this.camera);
      const placed = labelScreen(point, this.size);
      label.element.style.visibility = placed.visible ? "visible" : "hidden";
      if (placed.visible) {
        label.element.style.transform = `translate(${placed.x.toFixed(1)}px, ${placed.y.toFixed(1)}px) translate(-50%, -50%)`;
      }
    }
  }

  /** The project board on the back wall: a wooden frame and the live canvas texture, and the features' labels. */
  private buildBoard(): void {
    const { x, y, z, w, h } = BOARD_PLACE;
    this.place(Q.kanbanFrame(w, h), x, y - 3 / 32, z + 1 / 16 + 0.07);
    const { texture, update } = createBoardTexture();
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95, emissive: 0xffffff, emissiveIntensity: 0.22, emissiveMap: texture }),
    );
    mesh.position.set(x, y + h / 2, z + 0.24);
    this.root.add(mesh);
    this.board = { mesh, texture, update };
    if (this.requests) update(this.requests);
  }

  /** The label layer over the canvas (plaque hover spots, NPC name tags), made on first use. */
  private layer(): HTMLElement {
    if (!this.labelLayer) {
      this.labelLayer = document.createElement("div");
      this.labelLayer.className = "zone-labels";
      this.labelLayer.setAttribute("aria-hidden", "true");
      this.el.appendChild(this.labelLayer);
    }
    return this.labelLayer;
  }

  /** A zone's hanging plaque with its pixel icon, and the hover spot over it with the zone's name and one line. */
  private addPlaque(icon: Parameters<typeof makePlaqueMesh>[0], title: Text, line: Text | undefined, x: number, y: number, z: number): void {
    const mesh = makePlaqueMesh(icon);
    mesh.position.set(x, y + 0.26, z);
    mesh.rotation.y = YAW;
    mesh.renderOrder = 2;
    this.root.add(mesh);
    const element = document.createElement("span");
    element.className = "zone-plaque";
    this.layer().appendChild(element);
    const plaque = { element, at: new THREE.Vector3(x, y, z), title, line, mesh, phase: this.plaques.length * 1.3 };
    this.plaques.push(plaque);
    this.writePlaque(plaque);
  }

  private writePlaque(plaque: { element: HTMLElement; title: Text; line?: Text }): void {
    const tip = plaqueTip({ label: plaque.title, subtitle: plaque.line }, this.locale);
    plaque.element.replaceChildren();
    const box = document.createElement("span");
    box.className = "zone-plaque-tip";
    const strong = document.createElement("strong");
    strong.textContent = tip.title;
    box.appendChild(strong);
    if (tip.line) {
      const line = document.createElement("span");
      line.textContent = tip.line;
      box.appendChild(line);
    }
    plaque.element.appendChild(box);
  }

  /** A name tag for an NPC, hidden until the visitor is near or points at them. */
  private addNameTag(npc: NpcId): void {
    const element = document.createElement("span");
    element.className = "npc-name";
    element.textContent = NPC_NAMES[npc][this.locale];
    element.style.visibility = "hidden";
    this.layer().appendChild(element);
    this.nameTags.push({ element, npc });
  }

  /** Whether the visitor is near, or the pointer rests on, this NPC. */
  private focused(npc: NpcId): boolean {
    const matches = (target: TalkTarget | null) => {
      if (target === null) return false;
      if (npc === "creator") return target.kind === "spot" && (target.id === "CREATOR_DESK" || target.id === "CREATOR_BED") && !this.ownerPresent;
      return target.kind === "crew" && target.role === npc;
    };
    return matches(this.near) || matches(this.hovered);
  }

  private buildFantasy(): void {
    const spots: [number, number, number][] = [
      [-8.4, 2.4, -3.6],
      [-4.8, 2.6, 0.8],
      [-0.9, 2.3, -4],
      [2.6, 2.5, 0.2],
      [-10, 2.5, 3.6],
      [5.7, 2.4, -3.2],
      [-2.2, 2.7, 4.8],
      [6.5, 2.6, 5.5],
      [13.5, 2.3, -6],
    ];
    spots.forEach(([x, y, z], i) => {
      const group = this.place(P.floatingCandle(), x, y, z, 0, 1.8, 2);
      this.candles.push({ group, base: y, phase: i * 1.7 });
    });
    // glowing crystals in two corners, blue mushrooms either side of the porch, sparkles by the analysis wall
    for (const spot of CRYSTAL_SPOTS) this.place(P.crystalCluster(), spot.x, spot.y + FLOOR, spot.z, 0, 1.9);
    for (const spot of MUSHROOM_SPOTS) this.place(P.mushrooms(), spot.x, -PLINTH, spot.z, 0, 2);
    if (!this.options.reducedMotion) {
      this.motes();
      this.analysisSparkles();
    }
    this.buildCreatures();
  }

  /** Little twinkles drifting in front of the analysis wall. */
  private analysisSparkles(): void {
    const count = 14;
    const points = this.particleCloud(count, 0xd8c8ff, 3, 0.9);
    const at = SPARKLES_AT;
    this.particles.push({
      points,
      step: (positions, _dt, t) => {
        for (let i = 0; i < count; i++) {
          const life = (t * 0.25 + i / count) % 1;
          positions[i * 3] = at.x + Math.sin(i * 2.1 + t * 0.6) * 1.2;
          positions[i * 3 + 1] = at.y + Math.sin(i * 1.3 + t) * 0.5 + life * 0.3;
          positions[i * 3 + 2] = at.z + 0.3 + Math.cos(i * 0.9 + t * 0.5) * 0.25;
        }
      },
    });
  }

  /**
   * The creatures of the original painting, each with an idle loop: the baby dragon asleep on the stove (breathing,
   * tiny smoke puffs), the two-tailed fox spirit trotting between the lounge and the bedroom door and curling up, the
   * spectacled owl on its shelf (turning its head, blinking) and the jade moon rabbit on the round window's sill.
   */
  private buildCreatures(): void {
    const still = this.options.reducedMotion;
    CREATURES.forEach((c, i) => {
      const pos = { ...c.at };
      const look = CREATURE_LOOKS[c.id];
      const actor = new Actor(i * 0.9, look.scale);
      actor.clip = still ? "Idle_Loop" : "Run_Loop";
      actor.fps = look.fps;
      void actor.load(creatureSheetBase(c.id));
      actor.group.position.set(pos.x, c.y + FLOOR, pos.z);
      this.root.add(actor.group);
      this.creatureActors.push(actor);
      this.creatures.push({ id: c.id, group: actor.group, pos, step: (_dt, t) => actor.update(t, YAW) });
      if (c.id === "dragon" && !still) this.dragonPuffs({ x: pos.x + 0.15, y: c.y + 0.32, z: pos.z + 0.1 });
    });
  }

  /** Tiny smoke puffs rising from the sleeping baby dragon on the stove. */
  private dragonPuffs(head: { x: number; y: number; z: number }): void {
    const puffs = this.particleCloud(4, 0xcfcadb, 4, 0.55);
    this.particles.push({
      points: puffs,
      step: (positions, _dt, t) => {
        for (let i = 0; i < 4; i++) {
          const life = (t * 0.35 + i / 4) % 1;
          positions[i * 3] = head.x + life * 0.18 + Math.sin(t + i) * 0.03;
          positions[i * 3 + 1] = head.y + life * 0.6;
          positions[i * 3 + 2] = head.z;
        }
      },
    });
  }

  /** The sleeping town around the building: sky, cobbles, houses, cats, lanterns, the fountain and the snow. */
  private buildStreet(): void {
    this.sky = skyTexture();
    this.scene.background = this.sky;
    this.ground = groundMesh();
    this.root.add(this.ground);
    HOUSES.forEach((spec) => {
      this.place(P.house(spec.w, spec.d, spec.h, spec.seed), spec.x, -PLINTH, spec.z, 0, 1, 4);
    });
    for (const { house, along } of CATS) {
      const spec = HOUSES[house];
      const ridge = spec.h + spec.d * 0.6 + 0.1;
      this.place(P.cat(), spec.x + along, ridge - PLINTH, spec.z, 0.3, 1.6, 2);
    }
    for (const at of LANTERNS) this.place(P.streetLantern(), at.x, -PLINTH, at.z, 0, 2, 2);
    this.place(P.fountain(), FOUNTAIN_AT.x, -PLINTH, FOUNTAIN_AT.z, 0, 1, 2);
    this.canal = canalMesh();
    this.root.add(this.canal);
    this.place(P.stoneBridge(), BRIDGE_AT.x, -PLINTH, BRIDGE_AT.z, 0, 1, 2);
    if (!this.options.mobile) {
      for (const at of LANTERNS.slice(0, 2)) {
        const light = new THREE.PointLight(0xffc070, 3, 7, 1.6);
        light.position.set(at.x, 2, at.z);
        this.root.add(light);
      }
    }
    if (!this.options.reducedMotion) this.snow();
  }

  /** Gentle snow over the whole town (fewer flakes on phones). */
  private snow(): void {
    const count = this.options.mobile ? 150 : 500;
    const points = this.particleCloud(count, 0xffffff, 2.2, 0.75);
    const rand = P.seeded(31);
    // only outside the building, and never drawn over it (the fall is checked along the view direction)
    const footprints = [...BUILDING_ROOMS.filter((room) => room.open).map((room) => room.footprint), ROOM.porch];
    const slant = { toward: { x: Math.sin(YAW), z: Math.cos(YAW) }, slope: Math.tan(PITCH) };
    const area = { x0: TOWN.x0 + 10, z0: TOWN.z0 + 8, x1: TOWN.x1 - 10, z1: TOWN.z1 - 4 };
    const flakes = scatterSnow(count, area, footprints, 0.6, slant, rand);
    const speed = flakes.map(() => 0.4 + rand() * 0.5);
    const phase = flakes.map(() => rand());
    this.particles.push({
      points,
      step: (positions, _dt, t) => {
        for (let i = 0; i < count; i++) {
          const flake = flakes[i];
          if (!flake) {
            positions[i * 3 + 1] = -50; // unused points hide under the ground
            continue;
          }
          positions[i * 3] = flake.x + Math.sin(t * 0.6 + i) * 0.15;
          positions[i * 3 + 1] = flake.top * (1 - ((phase[i] + (t * speed[i]) / flake.top) % 1));
          positions[i * 3 + 2] = flake.z + Math.cos(t * 0.4 + i * 0.7) * 0.1;
        }
      },
    });
  }

  private buildPeople(): void {
    ELF_ROLES.forEach((role, i) => {
      const actor = this.addActor(role, i * 0.7, CHAR_SCALE);
      const post = CREW_POSTS[role];
      actor.group.position.set(post.x, FLOOR, post.z);
      const shadow = shadowBlob(0.3);
      actor.group.add(shadow);
      shadow.position.y = 0.01;
      const member: CrewMember = {
        role,
        actor,
        post,
        pos: { ...post },
        path: [],
        legs: [],
        jobs: [],
        carrying: null,
        sparkles: null,
      };
      if (!this.options.reducedMotion) {
        member.sparkles = this.sparkles(CARD_SPOTS[role]);
      }
      this.crew.set(role, member);
    });
    // 好大壮: her own sheets, seated at her desk typing or asleep under the quilt (placeCreator loads the right one)
    this.creator = new Actor(3.1, CHAR_SCALE);
    this.root.add(this.creator.group);
    this.placeCreator();
    for (const role of ELF_ROLES) this.addNameTag(role);
    this.addNameTag("creator");
    this.look = this.options.look;
    this.visitor = this.addActor(this.options.look, 1.3, CHAR_SCALE);
    this.visitorShadow = shadowBlob(0.2);
    this.root.add(this.visitorShadow);
    // "z z" rising from her pillow while she sleeps, outlined so they read against the starry wall
    for (let i = 0; i < 2; i++) {
      const zee = makeBadge("z", { fill: "rgba(0,0,0,0)", ink: "#4a58a8", outline: "#fffaf1" }, 0.3 + i * 0.08);
      zee.visible = false;
      this.root.add(zee);
      this.zees.push(zee);
    }
    this.buildCreatorBusy();
  }

  /** Her busy loop while awake: a "…" bubble, papers piling up on the desk, a little steam from her mug. */
  private buildCreatorBusy(): void {
    const dots = makeBadge("…", { fill: "#fffaf1", ink: "#3a2a1c", outline: "#3a2a1c" }, 0.28);
    dots.visible = false;
    this.root.add(dots);
    const papers = new THREE.Group();
    const desk = CARD_SPOTS.creator;
    papers.position.set(desk.x - 0.75, desk.y + FLOOR, desk.z + 0.05);
    papers.visible = false;
    const paper = new THREE.MeshStandardMaterial({ color: 0xfaf2df, roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.012, 0.16), paper);
      sheet.position.set((i % 2) * 0.012, i * 0.016, 0);
      sheet.rotation.y = (i % 3) * 0.08 - 0.08;
      papers.add(sheet);
    }
    this.root.add(papers);
    const steam = this.particleCloud(5, 0xffffff, 3, 0.45);
    steam.visible = false;
    const mug = { x: desk.x + 0.25, y: desk.y + 0.12, z: desk.z - 0.1 };
    this.particles.push({
      points: steam,
      step: (positions, _dt, t) => {
        for (let i = 0; i < 5; i++) {
          const life = (t * 0.5 + i / 5) % 1;
          positions[i * 3] = mug.x + Math.sin(t * 2 + i) * 0.03;
          positions[i * 3 + 1] = mug.y + life * 0.35;
          positions[i * 3 + 2] = mug.z;
        }
      },
    });
    this.creatorBusy = { dots, papers, steam };
  }

  private stepCreator(t: number): void {
    const busy = this.creatorBusy;
    if (busy && this.creatorAwake) {
      // heads-down: her sprite types in a loop; "…" over her head
      const head = CREATOR_DESK_SPOT;
      busy.dots.position.set(head.x + 0.3, 1.6 + (this.options.reducedMotion ? 0 : Math.sin(t * 3) * 0.03), head.z);
      busy.dots.material.opacity = this.options.reducedMotion ? 1 : 0.6 + Math.abs(Math.sin(t * 1.5)) * 0.4;
    }
    this.creator.update(t, YAW);
  }

  private addActor(id: CharacterId, seed: number, scale: number): Actor {
    const actor = new Actor(seed, scale);
    void actor.load(sheetBase(id));
    this.root.add(actor.group);
    return actor;
  }

  /** Invisible boxes for clicking things and people. */
  private buildHits(): void {
    const material = new THREE.MeshBasicMaterial({ visible: false });
    for (const spot of HOTSPOTS) {
      const box = spot.hit ?? { w: 1, h: 1.4, d: 1, y: 0.7 };
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(box.w, box.h, box.d), material);
      mesh.position.set(spot.at.x, box.y, spot.at.z);
      this.root.add(mesh);
      this.hits.push({ mesh, target: { kind: "spot", id: spot.id }, stand: () => spot.stand });
    }
    for (const member of this.crew.values()) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1, 0.55), material);
      mesh.userData.follow = member;
      this.root.add(mesh);
      const station = hotspot(STATION_HOTSPOTS[member.role]);
      this.hits.unshift({
        mesh,
        target: { kind: "crew", role: member.role },
        stand: () => (member.legs.length === 0 ? station.stand : { x: member.pos.x, z: member.pos.z + 0.6 }),
      });
    }
    for (const entry of this.creatures) {
      const spec = CREATURES.find((c) => c.id === entry.id);
      if (!spec) continue;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.6), material);
      mesh.userData.creature = { pos: entry.pos, y: spec.y };
      mesh.position.set(entry.pos.x, spec.y + 0.3, entry.pos.z);
      this.root.add(mesh);
      this.hits.push({
        mesh,
        target: { kind: "creature", id: entry.id },
        stand: () => (entry.id === "fox" ? { x: entry.pos.x, z: entry.pos.z + 0.7 } : spec.stand),
      });
    }
  }

  private particleCloud(count: number, colour: number, size: number, opacity: number): THREE.Points {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const material = new THREE.PointsMaterial({
      color: colour,
      size: size * this.renderer.getPixelRatio(),
      sizeAttenuation: false,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.renderOrder = 3;
    points.frustumCulled = false;
    this.root.add(points);
    return points;
  }

  /** Gold sparkle motes drifting slowly through the whole room. */
  private motes(): void {
    const count = this.options.mobile ? 20 : 40;
    const points = this.particleCloud(count, 0xffe7a0, 2.5, 0.85);
    const base = new Float32Array(count * 3);
    const rand = P.seeded(17);
    for (let i = 0; i < count; i++) {
      base[i * 3] = ROOM.bounds.x0 + 0.4 + rand() * (ROOM.bounds.x1 - ROOM.bounds.x0 - 0.8);
      base[i * 3 + 1] = 0.4 + rand() * 2.3;
      base[i * 3 + 2] = ROOM.main.z0 + 0.3 + rand() * (ROOM.main.z1 - ROOM.main.z0 - 0.6);
    }
    this.particles.push({
      points,
      step: (positions, _dt, t) => {
        for (let i = 0; i < count; i++) {
          positions[i * 3] = base[i * 3] + Math.sin(t * 0.3 + i) * 0.25;
          positions[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.5 + i * 1.7) * 0.2;
          positions[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.27 + i * 0.7) * 0.25;
        }
      },
    });
  }

  /** Sparkles rising over a desk while its elf has work. */
  private sparkles(at: { x: number; y: number; z: number }): THREE.Points {
    const count = 10;
    const points = this.particleCloud(count, 0xfff1b0, 3, 0.95);
    points.visible = false;
    this.particles.push({
      points,
      step: (positions, _dt, t) => {
        for (let i = 0; i < count; i++) {
          const life = (t * 0.45 + i / count) % 1;
          positions[i * 3] = at.x + Math.sin(i * 2.4 + t) * 0.35;
          positions[i * 3 + 1] = at.y + 0.1 + life * 0.9;
          positions[i * 3 + 2] = at.z + Math.cos(i * 1.3 + t * 0.8) * 0.25;
        }
      },
    });
    return points;
  }

  // ---------- data from the page ----------

  /** The latest request list: cards move to their stations, carried by the crew when a status changed. */
  setRequests(next: readonly IntakeRequest[]): void {
    const previous = this.requests;
    this.requests = [...next];
    this.board?.update(this.requests);
    const present = new Set(next.map((request) => request.id));
    for (const id of [...this.shownAt.keys()]) if (!present.has(id)) this.shownAt.delete(id);
    if (previous !== null && this.stackGroups.size > 0) {
      for (const transfer of planTransfers(previous, next)) this.queueTransfer(transfer);
      for (const request of arrivals(previous, next)) {
        if (stationForStatus(request.status) === "inbox") this.dropIntoTray(request.id);
      }
    }
    this.rebuildStacks();
  }

  setCreatorAwake(awake: boolean): void {
    if (awake === this.creatorAwake) return;
    this.creatorAwake = awake;
    if (this.creator) this.placeCreator();
  }

  /** The joystick: x to the right, y up the screen, each -1..1. */
  setStick(x: number, y: number): void {
    this.stick = [x, y];
    if (x !== 0 || y !== 0) this.visitorPath = [];
  }

  /** A dialogue or panel is open: the visitor stands still and keys go to the page. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.keys.clear();
    this.stick = [0, 0];
    // pausing stops the visitor; unpausing keeps a walk that was just asked for (the receptionist's "take me there")
    if (paused) {
      this.visitorPath = [];
      this.pending = null;
    }
  }

  /** Walks the visitor to a person or spot and opens the conversation there on arrival (onInteract). */
  guideTo(target: TalkTarget): void {
    const entry = this.hits.find((candidate) => targetsEqual(candidate.target, target));
    if (entry) this.walkTo(entry.stand(), entry.target);
  }

  /** Changes the visitor's look and colours (the avatar editor's choice) without rebuilding the room. */
  setLook(look: AvatarSheet, colors: LookColors | null = null): void {
    const key = look === OWNER_SHEET ? "" : colorsKey(colors);
    if (look === this.look && key === this.lookKey) return;
    this.look = look;
    this.lookKey = key;
    void this.loadVisitorLook(look, colors);
  }

  private async loadVisitorLook(look: AvatarSheet, colors: LookColors | null): Promise<void> {
    // 好大壮's own sheet has no recolourable parts
    const map = look === OWNER_SHEET ? new Map<number, number>() : await appearanceMap(look, colors);
    // a newer choice arrived while the colours were loading
    if (look !== this.look || (look !== OWNER_SHEET && colorsKey(colors) !== this.lookKey)) return;
    await this.visitor?.load(sheetBase(look), { key: this.lookKey, map });
  }

  /** The owner is the one walking: hide her NPC (desk or bed) while she is here in person. */
  setOwnerPresent(present: boolean): void {
    if (present === this.ownerPresent) return;
    this.ownerPresent = present;
    if (this.creator) this.placeCreator();
  }

  /** Her NPC's spots, switched off while she walks the workshop herself. */
  private targetEnabled(target: TalkTarget): boolean {
    return !(this.ownerPresent && target.kind === "spot" && (target.id === "CREATOR_DESK" || target.id === "CREATOR_BED"));
  }

  /**
   * A panel covers this many pixels on the canvas's right (the canvas keeps its size so the UI never resizes it): the
   * view slides over, easing, so the visitor stays in the middle of what is visible.
   */
  setInsetRight(px: number): void {
    this.insetRight = Math.max(0, Math.min(px, this.size.w * 0.6));
    if (!this.clock.running) this.insetShown = this.insetRight;
  }

  /** The pointer targets that can be used now. */
  private liveHits(): typeof this.hits {
    return this.ownerPresent ? this.hits.filter((entry) => this.targetEnabled(entry.target)) : this.hits;
  }

  /** Where the visitor stands, which way they face and the camera, to come back to after visiting a page. */
  snapshot(): ReturnSpot {
    return {
      x: this.visitorPos.x,
      z: this.visitorPos.z,
      facing: this.visitor?.facing ?? "F",
      flip: this.visitor?.flip ?? false,
      zoom: this.zoom,
      focus: this.camFocus ? { ...this.camFocus } : null,
    };
  }

  /** Puts the visitor back where they were (only on a walkable spot; otherwise they start at the door). */
  private restoreSpot(spot: ReturnSpot): void {
    const at = { x: spot.x, z: spot.z };
    if (!isWalkable(this.grid, at)) return;
    this.visitorPos = at;
    this.zoom = spot.zoom;
    if (this.visitor) {
      this.visitor.facing = spot.facing;
      this.visitor.flip = spot.flip;
      this.visitor.group.position.set(at.x, FLOOR, at.z);
    }
    this.restoredFocus = spot.focus;
  }

  /** Talk to whatever is close (E, Space or the Talk button). */
  talk(): void {
    if (this.near && !this.paused) this.events.onInteract(this.near);
  }

  private placeCreator(): void {
    const awake = this.creatorAwake;
    this.creator.lying = false;
    this.creator.facing = "F";
    this.creator.flip = false;
    this.creator.hop = 0;
    this.creator.clip = this.options.reducedMotion ? (awake ? "Idle_Work" : "Idle_Sleep") : awake ? "Run_Work" : "Run_Sleep";
    this.creator.fps = awake ? 5 : 1.5;
    this.creator.group.scale.setScalar(awake ? CHAR_SCALE : BED_SPRITE.scale);
    void this.creator.load(awake ? CREATOR_SHEETS.work : CREATOR_SHEETS.sleep);
    if (awake) this.creator.group.position.set(CREATOR_DESK_SPOT.x, FLOOR + PLATFORM_TOP, CREATOR_DESK_SPOT.z);
    else this.creator.group.position.set(BED_SPRITE.x, BED_SPRITE.y, BED_SPRITE.z);
    // the owner walking the workshop herself: no second 好大壮 at the desk or in bed
    const shown = !this.ownerPresent;
    this.creator.group.visible = shown;
    for (const zee of this.zees) zee.visible = shown && !awake;
    if (this.creatorBusy) {
      this.creatorBusy.dots.visible = shown && awake;
      // her sprite has its own desk and laptop: no extra paper pile
      this.creatorBusy.papers.visible = false;
      this.creatorBusy.steam.visible = shown && awake && !this.options.reducedMotion;
    }
  }

  private stackStation(request: IntakeRequest): StationId | null {
    if (this.hidden.has(request.id)) return null;
    return this.shownAt.get(request.id) ?? stationForStatus(request.status);
  }

  private countsByStation(): Record<StationId, number> {
    const counts = Object.fromEntries(STATION_IDS.map((id) => [id, 0])) as Record<StationId, number>;
    for (const request of this.requests ?? []) {
      const station = this.stackStation(request);
      if (station) counts[station]++;
    }
    return counts;
  }

  /** Redraws every station's card stack: up to three cards, and a count badge when there is more than one. */
  private rebuildStacks(): void {
    const counts = this.countsByStation();
    for (const station of STATION_IDS) {
      const group = this.stackGroups.get(station);
      if (!group) continue;
      const count = counts[station];
      group.clear();
      for (let i = 0; i < Math.min(3, count); i++) {
        const card = makeCard(this.cardMaterial);
        card.position.set(i * 0.02, i * 0.03, -i * 0.015);
        card.rotation.y = (i - 1) * 0.12;
        group.add(card);
      }
      const old = this.stackBadges.get(station);
      if (old) {
        group.remove(old);
        disposeSprite(old);
        this.stackBadges.delete(station);
      }
      if (count > 0) {
        const badge = makeBadge(count > 99 ? "99+" : String(count), { fill: "#c0392b", ink: "#fffaf1" }, 0.34);
        badge.position.set(0.2, 0.38, 0);
        group.add(badge);
        this.stackBadges.set(station, badge);
      }
    }
    this.stationCounts = counts;
    for (const [role, member] of this.crew) {
      if (member.sparkles) member.sparkles.visible = elfIsWorking(role, counts);
    }
  }

  private workingAt(role: ElfRole): boolean {
    return elfIsWorking(role, this.stationCounts);
  }

  // ---------- the crew carrying cards ----------

  private queueTransfer(transfer: Transfer): void {
    const member = transfer.carrier ? this.crew.get(transfer.carrier) : undefined;
    if (!member || this.options.reducedMotion) return;
    this.shownAt.set(transfer.requestId, transfer.from);
    member.jobs.push(transfer);
  }

  /** Plans the walk for the next job: to the card (unless it is on the elf's own desk), to the next desk, home. */
  private startJob(member: CrewMember, job: Transfer): void {
    const pickUp = () => {
      this.shownAt.delete(job.requestId);
      this.hidden.add(job.requestId);
      member.carrying = makeCard(this.cardMaterial);
      member.carrying.position.set(0.28, 0.85, 0.08);
      member.carrying.rotation.set(0.9, 0, 0.2);
      member.actor.group.add(member.carrying);
      this.rebuildStacks();
    };
    const putDown = () => {
      this.hidden.delete(job.requestId);
      if (member.carrying) {
        member.actor.group.remove(member.carrying);
        member.carrying = null;
      }
      this.rebuildStacks();
    };
    const standAt = (station: StationId): Point => {
      if (station === member.role) return member.post;
      // letters through the slot land in the in-tray just inside the door: fetch them there, not out on the porch
      if (station === "inbox") return INTRAY_STAND;
      return hotspot(STATION_HOTSPOTS[station]).stand;
    };
    const legs: Leg[] = [];
    if (job.from === member.role) pickUp();
    else legs.push({ to: standAt(job.from), arrive: pickUp });
    legs.push({ to: standAt(job.to), arrive: putDown });
    legs.push({ to: member.post, arrive: () => undefined });
    member.legs = legs;
    member.path = [];
  }

  private stepCrew(member: CrewMember, dt: number, t: number): void {
    const actor = member.actor;
    if (member.legs.length === 0) {
      const job = member.jobs.shift();
      if (job) this.startJob(member, job);
    }
    const leg = member.legs[0];
    if (leg) {
      if (member.path.length === 0) {
        member.path = findPath(this.grid, member.pos, leg.to) ?? [];
        if (member.path.length === 0) {
          member.legs.shift();
          leg.arrive();
          actor.running = false;
          actor.update(t, YAW);
          return;
        }
      }
      if (this.walk(member.pos, member.path, actor, CREW_SPEED * dt)) {
        member.legs.shift();
        leg.arrive();
        if (member.legs.length === 0) {
          actor.facing = "F";
          actor.flip = false;
        }
      }
      actor.hop = 0;
    } else {
      actor.running = false;
      const working = !this.options.reducedMotion && this.workingAt(member.role);
      actor.hop = working ? Math.abs(Math.sin(t * 5 + member.post.x)) * 0.11 : 0;
    }
    actor.group.position.set(member.pos.x, FLOOR, member.pos.z);
    actor.update(t, YAW);
  }

  /** Moves along a path; returns true on arriving at its end. */
  private walk(pos: Point, path: Point[], actor: Actor, step: number): boolean {
    const next = path[0];
    if (!next) return true;
    const dx = next.x - pos.x;
    const dz = next.z - pos.z;
    const dist = Math.hypot(dx, dz);
    actor.running = true;
    if (dist > 1e-6) Object.assign(actor, facingOfMove(dx, dz));
    if (dist <= step) {
      pos.x = next.x;
      pos.z = next.z;
      path.shift();
      if (path.length === 0) {
        actor.running = false;
        return true;
      }
      return false;
    }
    pos.x += (dx / dist) * step;
    pos.z += (dz / dist) * step;
    return false;
  }

  private dropIntoTray(requestId: string): void {
    if (this.options.reducedMotion) return;
    const spot = CARD_SPOTS.inbox;
    const card = makeCard(this.cardMaterial);
    card.position.set(spot.x, spot.y + 0.9, spot.z);
    this.root.add(card);
    this.hidden.add(requestId);
    this.drops.push({ card, requestId, from: spot.y + 0.9, to: spot.y + FLOOR, t: 0 });
  }

  private stepDrops(dt: number): void {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      drop.t = Math.min(1, drop.t + dt / 0.7);
      const fall = drop.t * drop.t;
      drop.card.position.y = drop.from + (drop.to - drop.from) * fall;
      drop.card.rotation.y = (1 - drop.t) * 2.5;
      if (drop.t >= 1) {
        this.root.remove(drop.card);
        this.hidden.delete(drop.requestId);
        this.drops.splice(i, 1);
        this.rebuildStacks();
      }
    }
  }

  // ---------- the visitor ----------

  private inputVector(): [number, number] {
    let x = this.stick[0];
    let y = this.stick[1];
    for (const key of this.keys) {
      const direction = KEY_DIRECTIONS[key];
      if (direction) {
        x += direction[0];
        y += direction[1];
      }
    }
    const length = Math.hypot(x, y);
    return length > 1 ? [x / length, y / length] : [x, y];
  }

  private stepVisitor(dt: number, t: number): void {
    const actor = this.visitor;
    const pos = this.visitorPos;
    const [ix, iy] = this.paused ? [0, 0] : this.inputVector();
    if (Math.hypot(ix, iy) > 0.12) {
      this.visitorPath = [];
      this.pending = null;
      // screen right = (cos, -sin); screen up = away from the camera = (-sin, -cos)
      const dx = (Math.cos(YAW) * ix - Math.sin(YAW) * iy) * SPEED * dt;
      const dz = (-Math.sin(YAW) * ix - Math.cos(YAW) * iy) * SPEED * dt;
      const moved = slide(this.grid, pos, dx, dz);
      pos.x = moved.x;
      pos.z = moved.z;
      Object.assign(actor, facingFor(ix, -iy));
      actor.running = true;
    } else if (this.visitorPath.length > 0) {
      if (this.walk(pos, this.visitorPath, actor, SPEED * dt) && this.pending) {
        const target = this.pending;
        this.pending = null;
        this.events.onInteract(target);
      }
    } else {
      actor.running = false;
    }
    actor.group.position.set(pos.x, FLOOR, pos.z);
    this.visitorShadow.position.set(pos.x, FLOOR + 0.012, pos.z);
    actor.update(t, YAW);
    this.updateNear();
  }

  private updateNear(): void {
    const candidates: { at: Point; target: TalkTarget }[] = [];
    for (const member of this.crew.values()) candidates.push({ at: member.pos, target: { kind: "crew", role: member.role } });
    for (const spot of HOTSPOTS) {
      const target: TalkTarget = { kind: "spot", id: spot.id };
      if (this.targetEnabled(target)) candidates.push({ at: spot.at, target });
    }
    for (const entry of this.creatures) candidates.push({ at: entry.pos, target: { kind: "creature", id: entry.id } });
    const found = this.paused ? null : nearestTarget(this.visitorPos, candidates);
    const target = found?.target ?? null;
    if (!targetsEqual(target, this.near)) {
      this.near = target;
      this.events.onNear(target);
    }
    if (found) {
      const v = new THREE.Vector3(found.at.x, PROMPT_HEIGHT, found.at.z).project(this.camera);
      const x = ((v.x + 1) / 2) * this.size.w;
      const y = ((1 - v.y) / 2) * this.size.h;
      this.prompt.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  private walkTo(goal: Point, then: TalkTarget | null): void {
    const path = findPath(this.grid, this.visitorPos, goal);
    this.visitorPath = path ?? [];
    this.pending = then;
    if (path && path.length === 0 && then) {
      this.pending = null;
      this.events.onInteract(then);
    }
  }

  // ---------- input ----------

  /** Zooms the camera by a factor (below 1 closer, above 1 wider). */
  zoomBy(factor: number): void {
    this.zoom = clampZoom(this.zoom * factor, maxZoom(this.view));
  }

  /** Back to the default zoom, centred on the visitor. */
  recentre(): void {
    this.zoom = 1;
    this.aim(true);
  }

  /**
   * The dashboard: the world stays exactly as in the world view (full size, same zoom, following the visitor) with
   * panels docked over its edges; it only ignores input.
   */
  setPreview(preview: boolean): void {
    this.preview = preview;
    if (preview) this.setPaused(true);
  }

  private readonly onWheel = (event: WheelEvent) => {
    if (this.preview) return;
    event.preventDefault();
    this.zoomBy(Math.exp(Math.max(-1, Math.min(1, event.deltaY / 300))));
  };

  /** The place mode: floor pointers go to `handler` instead of walking (null ends it). */
  setEditMode(handler: ((pointer: FloorPointer) => void) | null): void {
    this.editHandler = handler;
    this.editDown = false;
    if (handler) {
      this.visitorPath = [];
      this.pending = null;
    }
    if (!handler) this.setEditSelection(null);
  }

  /** Outlines the selected piece's footprint on the floor (null clears it). */
  setEditSelection(box: { x0: number; z0: number; x1: number; z1: number } | null): void {
    if (this.selectionOutline) {
      this.root.remove(this.selectionOutline);
      this.selectionOutline.geometry.dispose();
      (this.selectionOutline.material as THREE.Material).dispose();
      this.selectionOutline = null;
    }
    if (!box) return;
    const y = FLOOR + 0.03;
    const points = [
      [box.x0, box.z0],
      [box.x1, box.z0],
      [box.x1, box.z1],
      [box.x0, box.z1],
      [box.x0, box.z0],
    ].map(([x, z]) => new THREE.Vector3(x, y, z));
    this.selectionOutline = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0xe2b04a, depthTest: false }),
    );
    this.selectionOutline.renderOrder = 8;
    this.root.add(this.selectionOutline);
  }

  /** Tells the page what the pointer rests on (a feature, a person, a creature), so it can show a hint or a card. */
  private hover(event: PointerEvent): void {
    let found: TalkTarget | null = null;
    if (!this.paused && !this.preview) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      this.ray.setFromCamera(pointer, this.camera);
      const hit = this.ray.intersectObjects(this.liveHits().map((entry) => entry.mesh), false)[0];
      found = (hit ? this.hits.find((candidate) => candidate.mesh === hit.object)?.target : undefined) ?? null;
      if (found !== null || this.hovered !== null) {
        const rectEl = this.el.getBoundingClientRect();
        this.events.onHover?.(found, found === null ? null : { x: event.clientX - rectEl.left, y: event.clientY - rectEl.top });
      }
    } else if (this.hovered !== null) {
      this.events.onHover?.(null, null);
    }
    this.hovered = found;
    this.renderer.domElement.style.cursor = found === null ? "" : "pointer";
  }

  /** Where a pointer meets the floor, or null. */
  private floorPoint(event: PointerEvent): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.ray.setFromCamera(pointer, this.camera);
    const point = new THREE.Vector3();
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOOR);
    return this.ray.ray.intersectPlane(floor, point) ? { x: point.x, z: point.z } : null;
  }

  private readonly onPointerMove = (event: PointerEvent) => {
    if (this.editHandler && this.editDown) {
      const at = this.floorPoint(event);
      if (at) this.editHandler({ type: "move", ...at });
      return;
    }
    if (event.pointerType !== "touch" && !this.editHandler) this.hover(event);
    if (!this.touches.has(event.pointerId)) return;
    this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.touches.size === 2) {
      const [a, b] = [...this.touches.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch !== null && distance > 0) this.zoomBy(this.pinch / distance);
      this.pinch = distance;
    }
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    if (this.editHandler && this.editDown) {
      this.editDown = false;
      const at = this.floorPoint(event) ?? { x: 0, z: 0 };
      this.editHandler({ type: "up", ...at });
    }
    this.touches.delete(event.pointerId);
    if (this.touches.size < 2) this.pinch = null;
  };

  private readonly onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "touch") {
      this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.touches.size >= 2) {
        // a second finger: pinch, not a walk
        this.visitorPath = [];
        this.pending = null;
        return;
      }
    }
    if (this.editHandler && !this.preview) {
      const at = this.floorPoint(event);
      if (at) {
        this.editDown = true;
        this.renderer.domElement.setPointerCapture?.(event.pointerId);
        this.editHandler({ type: "down", ...at });
      }
      return;
    }
    if (this.paused || this.preview) return;
    this.el.focus({ preventScroll: true });
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.ray.setFromCamera(pointer, this.camera);
    const hit = this.ray.intersectObjects(
      this.liveHits().map((entry) => entry.mesh),
      false,
    )[0];
    const entry = hit ? this.hits.find((candidate) => candidate.mesh === hit.object) : undefined;
    if (entry) {
      this.walkTo(entry.stand(), entry.target);
      return;
    }
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOOR);
    const point = new THREE.Vector3();
    if (this.ray.ray.intersectPlane(floor, point)) this.walkTo({ x: point.x, z: point.z }, null);
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (this.paused || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key in KEY_DIRECTIONS) {
      event.preventDefault();
      this.keys.add(key);
    } else if (key === "e" || key === " " || key === "enter") {
      if (this.near) {
        event.preventDefault();
        this.talk();
      }
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.key.toLowerCase());
  };

  private readonly onBlur = () => {
    this.keys.clear();
  };

  private readonly onVisibility = () => {
    if (document.visibilityState === "hidden") this.keys.clear();
  };

  private readonly onContextLost = (event: Event) => {
    event.preventDefault();
    this.events.onFailure();
  };

  // ---------- camera and loop ----------

  private cameraOffset(): THREE.Vector3 {
    return new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH));
  }

  private readonly resize = () => {
    const w = this.el.clientWidth || 1;
    const h = this.el.clientHeight || 1;
    this.size.w = w;
    this.size.h = h;
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    // The camera never turns: it looks at the room's middle and the frame slides over the view plane instead.
    const target = new THREE.Vector3(
      (ROOM.bounds.x0 + ROOM.bounds.x1) / 2,
      ROOM.wallHeight / 4,
      (ROOM.bounds.z0 + ROOM.bounds.z1) / 2,
    );
    this.camera.position.copy(target).addScaledVector(this.cameraOffset(), CAMERA_DISTANCE);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
    const project = (points: readonly (readonly [number, number, number])[]): ViewBounds => {
      const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      for (const [x, y, z] of points) {
        const q = new THREE.Vector3(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
        bounds.minX = Math.min(bounds.minX, q.x);
        bounds.maxX = Math.max(bounds.maxX, q.x);
        bounds.minY = Math.min(bounds.minY, q.y);
        bounds.maxY = Math.max(bounds.maxY, q.y);
      }
      return bounds;
    };
    const box = (b: { x0: number; z0: number; x1: number; z1: number }): [number, number, number][] => [
      [b.x0, 0, b.z0],
      [b.x1, 0, b.z0],
      [b.x0, 0, b.z1],
      [b.x1, 0, b.z1],
      [b.x0, ROOM.wallHeight, b.z0],
      [b.x1, ROOM.wallHeight, b.z0],
    ];
    this.view = {
      world: project(CAMERA_OUTLINE),
      size: { w, h },
      pixelsPerUnit: pixelsPerUnitFor(w, h, CHARACTER_HEIGHT * Math.cos(PITCH)),
    };
    this.buildingView = project(box(ROOM.bounds));
    this.zoom = clampZoom(this.zoom, maxZoom(this.view));
    this.aim(true);
    // draw at once: a resized canvas is blank until the next frame, which reads as a flash
    if (this.clock.running) this.renderNow();
  };

  private renderNow(): void {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  /**
   * At the default zoom a character is about 65 px tall on a 1040 px-high canvas and the camera follows the visitor
   * through a small dead zone with a gentle lerp, never past the building and the street in front of it. The
   * dashboard shows the same frame (its panels lie over the edges).
   */
  private aim(snap: boolean, dt = 0): void {
    const v = new THREE.Vector3(this.visitorPos.x, 0.5, this.visitorPos.z).applyMatrix4(this.camera.matrixWorldInverse);
    const visitor = { x: v.x, y: v.y };
    const restored = this.restoredFocus;
    this.restoredFocus = null;
    if (restored) this.camFocus = restored;
    else this.camFocus = snap || !this.camFocus ? visitor : followFocus(this.camFocus, visitor, deadZone(this.frame));
    const want: Frame = frameWorld(this.view, this.camFocus, this.zoom);
    // keep the focus inside what the camera can show, so walking back from an edge pans at once
    this.camFocus = { x: want.cx, y: want.cy };
    if (snap || this.options.reducedMotion) {
      this.frame = want;
    } else {
      this.frame = stepFrame(this.frame, want, lerpFactor(dt), lerpFactor(dt, 12));
    }
    const { cx, cy, hw, hh } = this.frame;
    this.insetShown = snap || this.options.reducedMotion ? this.insetRight : this.insetShown + (this.insetRight - this.insetShown) * lerpFactor(dt, 10);
    // half the covered width, in view units: the focus sits in the middle of the uncovered part
    const shift = (this.insetShown / 2) * ((2 * hw) / Math.max(1, this.size.w));
    this.camera.left = cx - hw + shift;
    this.camera.right = cx + hw + shift;
    this.camera.top = cy + hh;
    this.camera.bottom = cy - hh;
    this.camera.updateProjectionMatrix();
  }

  private stepAmbient(dt: number, t: number): void {
    if (!this.options.reducedMotion) {
      for (const candle of this.candles) candle.group.position.y = candle.base + Math.sin(t * 1.2 + candle.phase) * 0.09;
      for (const particles of this.particles) {
        if (!particles.points.visible) continue;
        const attribute = particles.points.geometry.getAttribute("position") as THREE.BufferAttribute;
        particles.step(attribute.array as Float32Array, dt, t);
        attribute.needsUpdate = true;
      }
    }
    // the z's float up from her head and drift to the screen's right
    const right = { x: Math.cos(YAW), z: -Math.sin(YAW) };
    const head = { x: BED_SPRITE.x + right.x * 0.6, z: BED_SPRITE.z + right.z * 0.6 };
    this.zees.forEach((zee, i) => {
      const life = this.options.reducedMotion ? 0.3 + i * 0.4 : (t * 0.3 + i / 2) % 1;
      const drift = 0.1 + life * 0.3;
      zee.position.set(head.x + right.x * drift, SLEEP_HEIGHT + 0.3 + life * 0.55, head.z + right.z * drift);
      zee.material.opacity = this.options.reducedMotion ? 0.95 : Math.min(1, Math.sin(life * Math.PI) * 1.4);
    });
    for (const entry of this.hits) {
      const member = entry.mesh.userData.follow as CrewMember | undefined;
      if (member) entry.mesh.position.set(member.pos.x, 0.5, member.pos.z);
      const creature = entry.mesh.userData.creature as { pos: Point; y: number } | undefined;
      if (creature) entry.mesh.position.set(creature.pos.x, creature.y + 0.3, creature.pos.z);
    }
    for (const creature of this.creatures) creature.step(dt, t);
    if (!this.options.reducedMotion) {
      for (const plaque of this.plaques) plaque.mesh.rotation.z = Math.sin(t * 0.8 + plaque.phase) * 0.05;
    }
    this.stepFront(dt);
  }

  private readonly loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    if (!this.visible || document.visibilityState === "hidden") return;
    const t = this.clock.elapsedTime;
    this.stepVisitor(dt, t);
    for (const member of this.crew.values()) this.stepCrew(member, dt, t);
    this.stepCreator(t);
    this.stepDrops(dt);
    this.stepAmbient(dt, t);
    this.aim(false, dt);
    this.placeLabels();
    this.renderNow();
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointerdown", this.onPointerDown);
    canvas.removeEventListener("pointermove", this.onPointerMove);
    canvas.removeEventListener("pointerup", this.onPointerUp);
    canvas.removeEventListener("pointercancel", this.onPointerUp);
    canvas.removeEventListener("wheel", this.onWheel);
    canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.el.removeEventListener("keydown", this.onKeyDown);
    this.el.removeEventListener("keyup", this.onKeyUp);
    this.el.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("resize", this.resize);
    this.resizeObserver?.disconnect();
    this.intersection?.disconnect();
    this.handles.forEach((handle) => handle.dispose());
    this.visitor?.dispose();
    this.creator?.dispose();
    for (const member of this.crew.values()) member.actor.dispose();
    for (const actor of this.creatureActors) actor.dispose();
    for (const plaque of this.plaques) {
      plaque.mesh.geometry.dispose();
      const material = plaque.mesh.material as THREE.MeshStandardMaterial;
      material.map?.dispose();
      material.dispose();
    }
    for (const sprite of [...this.stackBadges.values(), ...this.zees]) disposeSprite(sprite);
    for (const particles of this.particles) {
      particles.points.geometry.dispose();
      (particles.points.material as THREE.Material).dispose();
    }
    this.root.traverse((object) => {
      if (object instanceof THREE.Mesh && object.geometry instanceof THREE.CircleGeometry) {
        object.geometry.dispose();
        (object.material as THREE.Material).dispose();
      }
    });
    for (const entry of this.hits) entry.mesh.geometry.dispose();
    this.cardMaterial.map?.dispose();
    this.cardMaterial.dispose();
    clearSheetCache();
    if (this.shopSign) {
      this.shopSign.geometry.dispose();
      for (const material of this.shopSign.material) {
        material.map?.dispose();
        material.dispose();
      }
    }
    if (this.creatorBusy) {
      disposeSprite(this.creatorBusy.dots);
      this.creatorBusy.papers.traverse((object) => {
        if (object instanceof THREE.Mesh) object.geometry.dispose();
      });
      const sheet = this.creatorBusy.papers.children[0];
      if (sheet instanceof THREE.Mesh) (sheet.material as THREE.Material).dispose();
    }
    this.labelLayer?.remove();
    this.setEditSelection(null);
    if (this.board) {
      this.board.mesh.geometry.dispose();
      this.board.mesh.material.dispose();
      this.board.texture.dispose();
    }
    this.sky?.dispose();
    for (const plane of [this.ground, this.canal]) {
      if (!plane) continue;
      plane.geometry.dispose();
      plane.material.map?.dispose();
      plane.material.dispose();
    }
    this.composer?.dispose();
    this.renderer.dispose();
    canvas.remove();
  }
}
