import { Engine } from "@babylonjs/core/Engines/engine";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { createMeadowsScene } from "./scene.js";
import { createLighting, createTerrainMaterials } from "./lighting.js";
import { createCamera } from "./camera.js";
import { createTerrainRenderer } from "./terrainRenderer.js";
import { CONFIG } from "../core/config.js";
import { autoLoad } from "../core/autoload.js";
import * as bakedStore from "../terrain/BakedStore.js";

const canvas = document.createElement("canvas");
canvas.id = "babylon-canvas";
canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none";
document.body.appendChild(canvas);

const panel = document.createElement("div");
panel.style.cssText = "position:fixed;z-index:30;top:14px;left:14px;max-width:390px;padding:12px 15px;border:1px solid rgba(255,255,255,.22);border-radius:13px;background:rgba(17,31,47,.72);backdrop-filter:blur(18px);color:#f7fbff;font:12px/1.5 system-ui,sans-serif;pointer-events:none;box-shadow:0 10px 30px #0003";
panel.innerHTML = "<strong style='letter-spacing:.12em'>MEADOWS · BABYLON TERRAIN</strong><div id='status'>Starting renderer…</div><div id='stats' style='opacity:.72;margin-top:5px'></div><div style='opacity:.65;margin-top:8px;font-size:11px'>WASD move · mouse drag look · Shift faster · Ctrl slower</div><div style='opacity:.5;margin-top:4px;font-size:10px'>DOGAMI 1 m LiDAR · streamed terrain LOD · terrain-only build</div>";
document.body.appendChild(panel);
const statusEl = panel.querySelector("#status");
const statsEl = panel.querySelector("#stats");

async function makeEngine() {
  const supported = await WebGPUEngine.IsSupportedAsync.catch(() => false);
  if (supported) {
    let gpu;
    try {
      gpu = new WebGPUEngine(canvas, { antialias: true, adaptToDeviceRatio: true, powerPreference: "high-performance" });
      await gpu.initAsync();
      return { engine: gpu, label: "WebGPU" };
    } catch (error) {
      if (gpu) gpu.dispose();
      statusEl.textContent = "WebGPU unavailable; using WebGL 2.";
    }
  }
  return { engine: new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true, powerPreference: "high-performance" }), label: "WebGL 2" };
}

async function start() {
  const result = await makeEngine();
  const engine = result.engine;
  engine.setHardwareScalingLevel(1.25); // Render at 80% resolution to reduce GPU load on integrated graphics.

  const { scene, skyDome } = createMeadowsScene(engine);
  createLighting(scene);
  const materials = createTerrainMaterials(scene);
  const camera = createCamera(scene, canvas);
  const terrain = createTerrainRenderer(scene, materials);

  const localBase = (import.meta.env.BASE_URL || "./") + "data/";
  const bases = [localBase, CONFIG.dataUrl].filter(Boolean);
  statusEl.textContent = "Renderer: " + result.label + " · loading baked DOGAMI terrain…";
  try {
    await autoLoad([{ name: "terrain", store: bakedStore, file: "meadows-terrain-pack.bin.gz", bases }],
      message => { statusEl.textContent = "Terrain: " + message; });
  } catch (error) {
    console.warn("Baked terrain pack unavailable; live fallback will be used.", error);
  }

  terrain.update(camera.position.x, camera.position.z, true);
  statusEl.textContent = "Renderer: " + result.label + " · terrain streaming";

  let lastTerrainUpdate = 0;
  let fpsTimer = performance.now();
  let frames = 0;
  let fps = 0;
  let lastHud = 0;
  let fast = false, slow = false;
  window.addEventListener("keydown", event => {
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") fast = true;
    if (event.code === "ControlLeft" || event.code === "ControlRight") slow = true;
  });
  window.addEventListener("keyup", event => {
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") fast = false;
    if (event.code === "ControlLeft" || event.code === "ControlRight") slow = false;
  });
  window.addEventListener("blur", () => { fast = false; slow = false; });
  window.addEventListener("resize", () => engine.resize());

  engine.runRenderLoop(() => {
    const now = performance.now();
    skyDome.position.copyFrom(camera.position);
    if (now - lastTerrainUpdate > 300) {
      terrain.update(camera.position.x, camera.position.z);
      lastTerrainUpdate = now;
    }
    camera.speed = slow ? 38 : fast ? 260 : 115;
    scene.render();

    frames++;
    if (now - fpsTimer >= 1000) {
      fps = Math.round(frames * 1000 / (now - fpsTimer));
      fpsTimer = now;
      frames = 0;
    }
    if (now - lastHud > 350) {
      statsEl.textContent = fps + " FPS · " + terrain.stats();
      lastHud = now;
    }
  });
}

start().catch(error => {
  console.error("Babylon terrain startup failed:", error);
  statusEl.textContent = "Startup failed: " + (error?.message || String(error));
});
