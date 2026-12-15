# Offline hand tracking

The classic worker uses the SIMD build of Google MediaPipe Tasks Vision, @mediapipe/tasks-vision 0.10.21 (Apache-2.0, see LICENSE.txt). vision.js is the unmodified vision_bundle.cjs renamed for local serving. The two vision_wasm_internal files are copied from the same package's wasm directory.

[MediaPipe Hand Landmarker, float16 version 1](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) is the Google hand detection and landmark bundle. SHA-256 fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1.

No third-party URLs are used during inference.
