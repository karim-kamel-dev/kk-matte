# Third-party components

This project is licensed under GPL-3.0 because it distributes and runs the Robust Video Matting model, which is GPL-3.0. The full source of this application is in this repository, which satisfies GPL-3.0 for the distributed builds.

## Robust Video Matting (RVM) — model and architecture

- Upstream: https://github.com/PeterL1n/RobustVideoMatting
- Copyright: ByteDance Inc., Lin Shan, et al.
- Paper: "Robust High-Resolution Video Matting with Temporal Guidance", WACV 2022
- License: **GNU GPL-3.0**
- What is bundled: `models/rvm_mobilenetv3_fp32.onnx`, the official ONNX export of the MobileNetV3 variant, downloaded unmodified from the upstream v1.0.0 release
  (https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/rvm_mobilenetv3_fp32.onnx).

Because GPL-3.0 is a strong copyleft licence, the whole of this repository is distributed under GPL-3.0. See `LICENSE`.

## onnxruntime-web

- Upstream: https://github.com/microsoft/onnxruntime
- Copyright: Microsoft Corporation
- License: **MIT**
- Bundled as: `vendor/ort/ort.wasm.min.mjs`, `vendor/ort/ort-wasm-simd-threaded.mjs`, `vendor/ort/ort-wasm-simd-threaded.wasm` (version 1.20.1, unmodified from the npm package).

## mp4box.js

- Upstream: https://github.com/gpac/mp4box.js
- Copyright (c) 2012, Telecom ParisTech/TSI/MM/GPAC, Cyril Concolato
- License: **BSD-3-Clause**
- Bundled as: `vendor/mp4box/mp4box.all.mjs` and its two runtime chunks (version 2.6.0).

## webm-muxer

- Upstream: https://github.com/Vanilagy/webm-muxer
- Copyright (c) 2022 Vanilagy
- License: **MIT**
- Bundled as: `vendor/webm-muxer.mjs`.

## mp4-muxer

- Upstream: https://github.com/Vanilagy/mp4-muxer
- Copyright (c) 2023 Vanilagy
- License: **MIT**
- Bundled as: `vendor/mp4-muxer.mjs`.

## Test footage

The clips used while building this were CC-licensed footage from Wikimedia Commons. No test footage is included in this repository.
