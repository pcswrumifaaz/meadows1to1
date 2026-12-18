# C++ / WebGPU renderer prototype

Compiled from C++ to WebAssembly with Emscripten and Emdawnwebgpu. It renders a procedural volcanic mountain directly through the browser's WebGPU API.

First milestone:
- perspective orbit camera (drag to orbit, wheel to zoom)
- GPU-generated terrain grid
- depth testing and elevation-based grass, rock, and snow shading

This is a procedural stand-in, not DOGAMI LiDAR yet. The next milestone is loading baked LiDAR terrain tiles into this renderer.

The Pages workflow compiles this into `public/cpp-renderer/`.