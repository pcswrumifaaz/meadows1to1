import { createRenderer } from "./core/renderer.js";
import { createScene } from "./core/scene.js";
import { TerrainManager } from "./terrain/TerrainManager.js";
import { TreeField } from "./vegetation/TreeField.js";
import * as treeStore from "./vegetation/TreeStore.js";
import "./ui/hud.css";

const app = document.querySelector("#app");

// Build the HUD before touching WebGL so startup failures remain visible.
const hud = document.createElement("section");
hud.className = "hud";
hud.innerHTML = `
  <header class="hud-header">
    <div class="hud-brand"><span class="hud-mark">M</span><div><strong>MEADOWS <span>1:1</span></strong><small>MT. HOOD, OREGON</small></div></div>
    <div class="hud-live"><i></i><span id="world-status">INITIALIZING</span></div>
  </header>
  <div class="hud-panel hud-world">
    <div class="hud-label">WORLD STREAMING</div>
    <div class="hud-stat"><strong id="tile-count">0</strong><span>terrain tiles loaded</span></div>
    <div class="hud-track"><i id="load-bar"></i></div>
    <div class="hud-foot"><span id="queue-count">0 queued</span><span>LIVE DOGAMI LiDAR</span></div>
  </div>
  <div class="hud-panel hud-forest"><div class="hud-label">GEOGRAPHIC FOREST</div><div id="tree-status">Loading original tree data…</div></div>
  <div class="hud-panel hud-position">
    <div class="hud-label">CAMERA POSITION</div>
    <div class="hud-coordinates"><span>X <b id="pos-x">0</b></span><span>Z <b id="pos-z">0</b></span></div>
  </div>
  <div class="hud-controls"><b>CONTROLS</b><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> MOVE</span><span><kbd>SHIFT</kbd> FAST MOVE</span><span><kbd>DRAG</kbd> ORBIT</span><span><kbd>SCROLL</kbd> ZOOM</span></div>
  <div class="hud-footer">MEADOWS 1:1 <span>·</span> TERRAIN VIEWER</div>
`;
app.appendChild(hud);

let renderer;
let camera;
let scene;
try {
  ({ renderer, camera } = createRenderer());
  scene = createScene();
  app.insertBefore(renderer.domElement, hud);
} catch (error) {
  console.error("WebGL initialization failed:", error);
  const status = document.querySelector("#world-status");
  status.textContent = "WEBGL ERROR";
  status.classList.add("is-loading");
  const details = document.createElement("div");
  details.className = "hud-panel";
  details.textContent = "Graphics initialization failed. Check browser WebGL support and the console.";
  app.appendChild(details);
  throw error;
}

const terrain = new TerrainManager(scene);
const trees = new TreeField(scene, terrain, camera, treeStore);

async function loadOriginalForest() {
  const url = "https://raw.githubusercontent.com/pcswrumifaaz/meadows-ski/main/public/data/meadows-trees-pack.bin.gz";
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Tree pack download failed: HTTP " + response.status);
    await treeStore.importPack(await response.blob());
    await treeStore.reload();
    document.querySelector("#tree-status").textContent = "Original geographic tree pack loaded.";
  } catch (error) {
    console.error("Original Meadows forest could not load:", error);
    document.querySelector("#tree-status").textContent = "Forest load error: " + error.message;
  }
}
loadOriginalForest();

async function startApp() {
  terrain.start();

  const keys = new Set();
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let yaw = 0;
  let pitch = 0.68;
  let distance = 2200;
  const target = { x: 0, y: 0, z: 0 };

  renderer.domElement.addEventListener("pointerdown", (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    renderer.domElement.setPointerCapture(event.pointerId);
  });
  renderer.domElement.addEventListener("pointerup", () => { dragging = false; });
  renderer.domElement.addEventListener("pointercancel", () => { dragging = false; });
  renderer.domElement.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    yaw -= (event.clientX - lastX) * 0.004;
    pitch = Math.max(0.12, Math.min(1.4, pitch + (event.clientY - lastY) * 0.003));
    lastX = event.clientX;
    lastY = event.clientY;
  });
  renderer.domElement.addEventListener("wheel", (event) => {
    distance = Math.max(300, Math.min(70000, distance + event.deltaY * 0.7));
  }, { passive: true });
  addEventListener("keydown", (event) => keys.add(event.key.toLowerCase()));
  addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  addEventListener("blur", () => keys.clear());

  let frameCount = 0;
  function animate() {
    requestAnimationFrame(animate);
    const speed = keys.has("shift") ? 220 : 45;
    const forward = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    if (keys.has("w")) { target.x += forward.x * speed; target.z += forward.z * speed; }
    if (keys.has("s")) { target.x -= forward.x * speed; target.z -= forward.z * speed; }
    if (keys.has("a")) { target.x -= right.x * speed; target.z -= right.z * speed; }
    if (keys.has("d")) { target.x += right.x * speed; target.z += right.z * speed; }

    const horizontal = distance * Math.cos(pitch);
    camera.position.set(
      target.x + Math.sin(yaw) * horizontal,
      target.y + distance * Math.sin(pitch),
      target.z + Math.cos(yaw) * horizontal
    );
    camera.lookAt(target.x, target.y, target.z);
    if (++frameCount % 20 === 0) {
      terrain.update(target.x, target.z);
      const loaded = terrain.tiles.size;
      const queued = terrain.queue.length + terrain.activeRequests;
      document.querySelector("#tile-count").textContent = loaded;
      document.querySelector("#queue-count").textContent = queued + " loading / queued";
      document.querySelector("#load-bar").style.width = Math.min(100, loaded / 25 * 100) + "%";
      document.querySelector("#pos-x").textContent = Math.round(target.x);
      document.querySelector("#pos-z").textContent = Math.round(target.z);
      const status = document.querySelector("#world-status");
      status.textContent = loaded ? "WORLD STREAMING" : "FETCHING TERRAIN";
      status.classList.toggle("is-loading", loaded === 0);
    }
    trees.update();
    if (frameCount % 20 === 0) document.querySelector("#tree-status").textContent = trees.stats();
    renderer.render(scene, camera);
  }
  animate();

  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
}

startApp().catch((error) => {
  console.error("Failed to start Meadows 1:1:", error);
  document.querySelector("#world-status").textContent = "STARTUP ERROR";
});
