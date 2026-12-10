# MediaPipe Hand Landmarker assets

The hand-tracking model and WASM runtime are served locally so camera data never
leaves the browser and the game has no runtime CDN dependency.

- Model: `hand_landmarker.task`
- Source: <https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task>
- Runtime: `@mediapipe/tasks-vision` 0.10.21 (pinned).

Version 0.10.21 is intentionally pinned because later releases include usage
telemetry and do not provide an opt-out API. This version does not contain the
telemetry endpoint, so the game can run without third-party network requests.

MediaPipe is distributed under the Apache License 2.0.
