import * as THREE from "three";
import { FEET_TO_METERS, TILE_SIZE_FEET } from "./config.js";

function terrainColor(meters) {
  const stops = [
    [1450, 0x254c32], [1600, 0x527343], [1800, 0x8b8054],
    [2050, 0xa69b87], [2300, 0xe5e8e6]
  ];
  if (meters <= stops[0][0]) return new THREE.Color(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    if (meters <= stops[i][0]) {
      return new THREE.Color(stops[i - 1][1]).lerp(
        new THREE.Color(stops[i][1]),
        (meters - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])
      );
    }
  }
  return new THREE.Color(stops.at(-1)[1]);
}

export function createTerrainMesh(values, tileX, tileY, lod, origin) {
  const n = lod.pixels;
  const stepFeet = TILE_SIZE_FEET / (n - 1);
  const baseCount = n * n;
  const skirtDepth = 90;
  const positions = new Float32Array((baseCount + n * 8) * 3);
  const colors = new Float32Array((baseCount + n * 8) * 3);
  const indices = [];
  let min = Infinity;
  let max = -Infinity;

  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const index = row * n + col;
      const value = Number(values[index]);
      const valid = Number.isFinite(value) && Math.abs(value) < 100000;
      const elevation = valid ? value : 0;
      if (valid) { min = Math.min(min, elevation); max = Math.max(max, elevation); }

      positions[index * 3] = (tileX * TILE_SIZE_FEET + col * stepFeet - origin.x) * FEET_TO_METERS;
      positions[index * 3 + 1] = elevation * FEET_TO_METERS;
      positions[index * 3 + 2] = -(tileY * TILE_SIZE_FEET + (n - 1 - row) * stepFeet - origin.y) * FEET_TO_METERS;

      const color = terrainColor(elevation * FEET_TO_METERS);
      colors.set([color.r, color.g, color.b], index * 3);
    }
  }

  for (let row = 0; row < n - 1; row++) {
    for (let col = 0; col < n - 1; col++) {
      const a = row * n + col, b = a + 1, c = a + n, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Duplicate each border and extend it downward. These skirts conceal cracks
  // where adjacent LiDAR tiles or different-resolution LOD meshes do not align.
  let skirtVertex = baseCount;
  const addSkirt = (edge) => {
    const first = skirtVertex;
    for (const source of edge) {
      const p = source * 3;
      positions.set([positions[p], positions[p + 1] - skirtDepth, positions[p + 2]], skirtVertex * 3);
      colors.set([colors[p], colors[p + 1], colors[p + 2]], skirtVertex * 3);
      skirtVertex++;
    }
    for (let i = 0; i < edge.length - 1; i++) {
      const topA = edge[i], topB = edge[i + 1];
      const lowA = first + i, lowB = first + i + 1;
      indices.push(topA, lowA, topB, topB, lowA, lowB);
    }
  };

  const north = [], south = [], west = [], east = [];
  for (let i = 0; i < n; i++) {
    north.push(i);
    south.push((n - 1) * n + (n - 1 - i));
    west.push((n - 1 - i) * n);
    east.push(i * n + n - 1);
  }
  addSkirt(north);
  addSkirt(south);
  addSkirt(west);
  addSkirt(east);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, min, max };
}
