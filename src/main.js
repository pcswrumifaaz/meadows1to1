import { createRenderer } from "./core/renderer.js";
import { createScene } from "./core/scene.js";
import { TerrainManager } from "./terrain/TerrainManager.js";
import "./ui/hud.css";

const { renderer, camera } = createRenderer();
const scene = createScene();
document.querySelector("#app").appendChild(renderer.domElement);

const terrain = new TerrainManager(scene);

async function startApp() {
  await terrain.start();  
  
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
    if (++frameCount % 20 === 0) terrain.update(target.x, target.z);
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
});
