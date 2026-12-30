export type Vec2 = { x: number; z: number };

export type RoofType = 'gable' | 'steep' | 'hip' | 'flat';
export type BuildingStyle = 'cottage' | 'lodge' | 'shop' | 'tower' | 'barn' | 'modern' | 'adobe' | 'farmhouse' | 'workshop' | 'boathouse';

export interface BuildingSpec {
  id: string;
  name: string;
  style: BuildingStyle;
  x: number; z: number; rotY: number;
  w: number; d: number; floors: number; floorH: number;
  wall: string; wall2: string; trim: string; roof: string; stone: string;
  roofType: RoofType; roofH: number;
  doorInteractive: boolean;
  balcony: boolean;
  awning: boolean;
  chimney: boolean;
  shutters: boolean;
  bigWindows: boolean;
}

export type HairStyle = 'cap' | 'bun' | 'long' | 'mohawk' | 'bald' | 'ponytail';
export type Accessory = 'none' | 'hat' | 'cap' | 'scarf' | 'satchel' | 'backpack';

export interface CharacterSpec {
  id: string;
  name: string;
  role: string;
  skin: string;
  hairColor: string;
  hair: HairStyle;
  shirt: string;
  pants: string;
  shoes: string;
  accessory: Accessory;
  accessoryColor: string;
  scale: number;
  build: number; // 0.85 slim .. 1.2 broad
}

export interface NPCSpec {
  character: CharacterSpec;
  home: Vec2;
  wanderRadius: number;
  lines: string[];
}

export interface TreeInstance { x: number; y: number; z: number; type: 'pine' | 'broad'; scale: number; rot: number; tint: number; chunkX: number; chunkZ: number; }
export interface RockInstance { x: number; y: number; z: number; scale: number; rot: number; squash: number; tint: number; }
export interface ScatterInstance { x: number; y: number; z: number; scale: number; rot: number; color: string; }

export type InteractKind = 'sign' | 'pickup' | 'campfire' | 'chest' | 'door' | 'vehicle' | 'well';
export interface Interactable {
  id: string;
  kind: InteractKind;
  x: number; z: number;
  label: string;
  title?: string;
  text?: string;
  buildingId?: string;
  color?: string;
}

export interface VehicleSpec { id: string; x: number; z: number; rotY: number; color: string; kind: 'car' | 'cart' | 'pickup'; label: string; }

export interface WorldData {
  seed: number;
  heightAt: (x: number, z: number) => number;
  moistureAt: (x: number, z: number) => number;
  slopeAt: (x: number, z: number) => number;
  roadDistAt: (x: number, z: number) => number;
  buildings: BuildingSpec[];
  npcs: NPCSpec[];
  trees: TreeInstance[];
  rocks: RockInstance[];
  grass: ScatterInstance[];
  flowers: ScatterInstance[];
  mushrooms: ScatterInstance[];
  cacti: ScatterInstance[];
  lamps: Vec2[];
  crates: { x: number; z: number; rot: number; s: number }[];
  barrels: Vec2[];
  fences: { x: number; z: number; rot: number; len: number }[];
  stalls: { x: number; z: number; rot: number; color: string }[];
  interactables: Interactable[];
  vehicles: VehicleSpec[];
  colliders: { x: number; z: number; r: number }[];
  roadPaths: { points: Vec2[]; width: number; kind: 'path' | 'road' | 'trail' }[];
  trafficPath: Vec2[];
  spawn: Vec2;
  village: Vec2;
  lake: Vec2;
  pond: Vec2;
  waterfall: Vec2;
  plaza: Vec2;
}
