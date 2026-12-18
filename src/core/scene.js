import * as THREE from "three";

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa9c9df);
  scene.fog = new THREE.Fog(0xa9c9df, 9000, 52000);
  scene.add(new THREE.HemisphereLight(0xe8f5ff, 0x59634c, 2));
  const sun = new THREE.DirectionalLight(0xfff0d7, 2.5);
  sun.position.set(-900, 1800, 900);
  scene.add(sun);
  return scene;
}
