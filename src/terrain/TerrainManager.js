import * as THREE from "three";
import { fetchElevationTile, worldOrigin } from "./DogamiSource.js";
import { createTerrainMesh } from "./TerrainTile.js";
import { LOD_LEVELS, TILE_SIZE_FEET } from "./config.js";

export class TerrainManager {
  constructor(scene) {
    this.scene = scene;
    this.origin = worldOrigin();
    this.tiles = new Map();
    this.pending = new Map();
    this.queue = [];
    this.activeRequests = 0;
    this.maxConcurrentRequests = 6;
    this.materials = LOD_LEVELS.map(() => new THREE.MeshStandardMaterial({
      roughness: 1, vertexColors: true, side: THREE.DoubleSide
    }));
  }

  start() {
    this.update(0, 0);
  }

  selectLOD(distanceFeet) {
    return LOD_LEVELS.find((lod) => distanceFeet <= lod.maxDistance) ?? LOD_LEVELS.at(-1);
  }

  update(localX, localZ) {
    const worldX = this.origin.x + localX / 0.3048;
    const worldY = this.origin.y - localZ / 0.3048;
    const centerX = Math.floor(worldX / TILE_SIZE_FEET);
    const centerY = Math.floor(worldY / TILE_SIZE_FEET);
    const radius = 7;

    for (let y = centerY - radius; y <= centerY + radius; y++) {
      for (let x = centerX - radius; x <= centerX + radius; x++) {
        const centerLocalX = (x * TILE_SIZE_FEET + TILE_SIZE_FEET / 2 - this.origin.x) * 0.3048;
        const centerLocalZ = -(y * TILE_SIZE_FEET + TILE_SIZE_FEET / 2 - this.origin.y) * 0.3048;
        const distanceFeet = Math.hypot(centerLocalX - localX, centerLocalZ - localZ) / 0.3048;
        this.ensureTile(x, y, this.selectLOD(distanceFeet));
      }
    }
    this.evictDistant(centerX, centerY, radius + 2);
    this.pumpQueue();
  }

  ensureTile(x, y, lod) {
    const key = x + ":" + y;
    const existing = this.tiles.get(key);
    if (existing?.lod === lod.level || this.pending.has(key)) return;
    const token = Symbol(key);
    this.pending.set(key, token);
    this.queue.push({ x, y, lod, key, token });
  }

  pumpQueue() {
    while (this.activeRequests < this.maxConcurrentRequests && this.queue.length) {
      const job = this.queue.shift();
      if (this.pending.get(job.key) !== job.token) continue;
      this.activeRequests++;
      this.loadTile(job).finally(() => {
        this.activeRequests--;
        this.pumpQueue();
      });
    }
  }

  async loadTile({ x, y, lod, key, token }) {
    try {
      const values = await fetchElevationTile(x, y, lod);
      if (this.pending.get(key) !== token) return;
      const built = createTerrainMesh(values, x, y, lod, this.origin);
      if (!Number.isFinite(built.min) || !Number.isFinite(built.max)) return;
      const mesh = new THREE.Mesh(built.geometry, this.materials[lod.level]);
      mesh.userData.tileKey = key;
      mesh.userData.lod = lod.level;
      const previous = this.tiles.get(key);
      if (previous) {
        this.scene.remove(previous.mesh);
        previous.mesh.geometry.dispose();
      }
      this.scene.add(mesh);
      this.tiles.set(key, { mesh, lod: lod.level });
    } catch (error) {
      console.error("Terrain tile", key, error);
    } finally {
      if (this.pending.get(key) === token) this.pending.delete(key);
    }
  }

  evictDistant(centerX, centerY, radius) {
    for (const [key, tile] of this.tiles) {
      const [x, y] = key.split(":").map(Number);
      if (Math.abs(x - centerX) <= radius && Math.abs(y - centerY) <= radius) continue;
      this.scene.remove(tile.mesh);
      tile.mesh.geometry.dispose();
      this.tiles.delete(key);
    }
  }
}
