# Third-party components

skreen is distributed under **GPL-3.0**, because it ships and runs the Robust Video Matting model, which is GPL-3.0. The complete source of the application is in this repository, which is what GPL-3.0 asks for when binaries are distributed. See [LICENSE](LICENSE).

Everything below is what actually ships in the app or in this repository.

## Robust Video Matting (RVM): people model

- Upstream: https://github.com/PeterL1n/RobustVideoMatting
- Copyright: ByteDance Inc., Lin Shan et al.
- Paper: "Robust High-Resolution Video Matting with Temporal Guidance", WACV 2022
- License: **GNU GPL-3.0** (the upstream repository's license, https://github.com/PeterL1n/RobustVideoMatting/blob/master/LICENSE)
- Bundled as: `models/rvm_mobilenetv3_fp32.onnx`, 14,975,696 bytes. The official ONNX export of the MobileNetV3 variant, downloaded unmodified from the upstream v1.0.0 release:
  https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/rvm_mobilenetv3_fp32.onnx
- Also bundled: `models/rvm_qdq.onnx`, 4,195,189 bytes. An int8 quantisation of the same model, produced from the file above, so it carries the same license. The app does not load it unless it is asked for with `?model=./models/rvm_qdq.onnx`; it is slower than the fp32 model and loses detail on the edges.

Because GPL-3.0 is a strong copyleft license, the whole of this repository is distributed under GPL-3.0.

## U²-Net (u2netp): objects and animals model

- Upstream: https://github.com/xuebinqin/U-2-Net
- Copyright: Xuebin Qin
- Paper: "U²-Net: Going Deeper with Nested U-Structure for Salient Object Detection", Pattern Recognition 2020
- License: **Apache-2.0** (https://github.com/xuebinqin/U-2-Net/blob/master/LICENSE)
- Bundled as: `models/u2netp.onnx`, 4,574,861 bytes, the small `u2netp` variant exported to ONNX.

Provenance note: the ONNX file records its exporter (PyTorch 1.9) but not where it was downloaded from, and the URL was not written down when the model was added. If you need a byte-for-byte traceable copy, export `u2netp` from the upstream PyTorch weights yourself, or take the `u2netp.onnx` published by rembg, and check the size and the input shape (`input.1`, 320×320, 3 channels) before replacing it.

## onnxruntime-web

- Upstream: https://github.com/microsoft/onnxruntime
- Copyright: Microsoft Corporation
- License: **MIT**
- Bundled as: `vendor/ort/ort.wasm.min.mjs`, `vendor/ort/ort-wasm-simd-threaded.mjs`, `vendor/ort/ort-wasm-simd-threaded.wasm` (version 1.20.1, unmodified from the npm package). `vendor/ort/ort.bundle.min.mjs` is the same build with its wasm loader inlined, which is what `build/build.sh` substitutes so the page can be one file.

## mp4box.js

- Upstream: https://github.com/gpac/mp4box.js
- Copyright (c) 2012, Telecom ParisTech/TSI/MM/GPAC, Cyril Concolato
- License: **BSD-3-Clause**
- Bundled as: `vendor/mp4box/mp4box.all.mjs` and its two runtime chunks (version 2.6.0).

## webm-muxer

- Upstream: https://github.com/Vanilagy/webm-muxer
- Copyright (c) 2022 Vanilagy
- License: **MIT**
- Bundled as: `vendor/webm-muxer.mjs` (version 5.1.4).

## mp4-muxer

- Upstream: https://github.com/Vanilagy/mp4-muxer
- Copyright (c) 2023 Vanilagy
- License: **MIT**
- Bundled as: `vendor/mp4-muxer.mjs` (version 5.2.2).

## Fonts

- **IBM Plex Sans Arabic** and **IBM Plex Sans**
- Copyright: IBM Corp.
- License: **SIL Open Font License 1.1** (https://github.com/IBM/plex/blob/master/LICENSE.txt)
- Bundled as: `fonts.css`, which embeds the woff2 files as base64 so the app needs no network. The Latin and Arabic subsets are kept; the other unicode ranges from the upstream CSS are dropped.

## AndroidX WebKit

- Upstream: https://github.com/androidx/androidx
- Copyright: The Android Open Source Project
- License: **Apache-2.0**
- Used by: the Android wrapper, `androidx.webkit:webkit:1.11.0`, for `WebViewAssetLoader`.

## Test footage

The clips used while building this were CC-licensed footage from Wikimedia Commons. No test footage is included in this repository.
