# skreen

Remove the background from a video, on an Android phone, without sending the video anywhere.

skreen takes an mp4 or mov from the phone's gallery, runs a segmentation model on the device, and gives the subject back with a real alpha channel: a transparent WebM, a PNG sequence, or a green screen MP4 for editors that cannot read alpha. The APK does not ask for the internet permission, so the footage cannot leave the phone even by accident.

It is for video editors who need a clean cutout from phone footage, and for anyone who wants that without a subscription, an upload or a green screen on set. The interface is in Arabic and English.

| | |
|---|---|
| <img src="docs/screenshots/01-home.png" width="230" alt="skreen home screen"> | <img src="docs/screenshots/02-result.png" width="230" alt="result tab after a render"> |
| Pick a clip. Nothing is uploaded. | After a render: the cutout on a checkerboard, and the files. |

## What it does

- **On the device, offline.** The manifest has no `android.permission.INTERNET`, and the build fails if that permission ever appears in the APK. All models, the wasm runtime, the fonts and the page itself are inside the APK, so it works in airplane mode.
- **Transparent video.** WebM with VP9 and an alpha channel, plus a PNG sequence for editors that only take images.
- **Green screen MP4.** H.264 on `#00b140`, for chroma key in any editor.
- **Matte MP4.** White on black, for checking the cut or for use as a luma matte.
- **A single still.** One PNG frame with alpha, to check the edges before a long render.
- **Five output sizes.** 480, 720, 1080, 1440 or 1920 on the long edge.
- **Half the frames.** Renders every other frame, so a 30 fps source comes out at 15 fps and takes half the time.
- **The edit room.** Edge feather, matte grow and shrink, green spill removal, despeckle, background colour (green, blue or black) and trim in and out. It works on the matte already stored from the render, so changing the look does not run the model again.
- **The mask brush.** Paint on the preview to add to or remove from the matte, then stamp the stroke forward from the frame you are on.
- **Scrub preview.** Drag the slider and the app runs that one frame through the model to show what the matte looks like there.
- **Stop and resume.** Stop in the middle of a render, then continue from the frame it stopped at instead of starting over.
- **Audio.** Carried into both the MP4 and the WebM export.
- **Two models.** People (Robust Video Matting, better on hair) or objects and animals (U²-Net small).
- **Arabic and English**, and the choice is remembered.

| | |
|---|---|
| <img src="docs/screenshots/03-quality.png" width="230" alt="quality tab"> | <img src="docs/screenshots/04-edit.png" width="230" alt="edit room"> |
| Quality tab: model, output size, frames, alpha export. | Edit room: the preview stays pinned while the controls scroll. |

## What it does not do

The same list the app's own notes keep, because finding this out after a render is worse than reading it now.

- **The objects model is weak on hair.** It is about five times slower than the people model and softer on fine edges. Use it for animals and things, not for people.
- **The brush does not follow motion.** A stroke is stamped as a fixed shape from the current frame onward. It does not track the subject as it moves, it only applies forward, and strokes cannot be undone one at a time.
- **Resume does not survive closing the app.** The partial render lives in memory while the page is open. Close the app or reload and it is gone.
- **The transparent WebM needs a player that reads alpha.** Chrome does, and so do some editors. Many do not, which is what the green MP4 and the PNG sequence are for.
- **Audio only survives if the source is AAC.** Anything else exports silent, and the log says so.
- **1920 is the ceiling.** No 4K output, and no upscaling of a smaller source.
- **No live preview of the whole clip.** Rendering is a batch job. A long clip at 1080p takes minutes on a phone, and you watch the frame counter.
- **It is a cutout tool, not an editor.** No compositing, no captions, no timeline.
- **It is not on Google Play.** It is an APK from the releases page, so Android will warn about installing from outside the store.

## Install

1. Download the APK: [kk-matte-release.apk](https://github.com/karim-kamel-dev/kk-matte/releases/latest/download/kk-matte-release.apk) (about 25 MB).
2. Open the file on the phone. Android will ask you to allow installs from this source for the app you opened it with. That warning is expected for any app installed outside the store.
3. Android 8.0 (API 26) or newer. Release APKs are signed with the same key, so a newer one installs over an older one without uninstalling first. That has been true since v2.1.0; an older build was signed with a debug key and has to be uninstalled once.

There is also [a web page running the same build](https://karim-kamel-dev.github.io/kk-matte/), for trying the pipeline in desktop Chrome without installing anything. It is the test harness, not the product: the APK is the supported way to run it.

## How it works

The app is one page in a WebView. Everything below happens in that page, on the device.

**The page.** `index.html` and `app.js` are the whole interface. `build/build.sh` bundles them into a single `dist/kk-matte.html` with the models, the wasm runtime and the fonts inlined as base64, and that one file is what ships inside the APK.

**Segmentation.** ONNX Runtime Web, running on WebAssembly with SIMD and several threads when the page is cross origin isolated. The people model is RVM MobileNetV3 fp32 and keeps a recurrent state between frames, which is what makes the matte stable over time. The objects model is u2netp, which returns a mask only, so the foreground is just the source frame and the state is reset for every frame.

**Decoding.** WebCodecs `VideoDecoder` with mp4box.js for demuxing, about 20 ms a frame. If WebCodecs or the container fails, it falls back to seeking a `<video>` element, which is slower but works on more files.

**Compositing.** Each frame is drawn to a canvas with the matte applied, on a transparent canvas, on a green, blue or black background, or as the raw black and white matte. The edit room's controls are applied to the stored alpha at this point.

**Encoding.** H.264 in MP4 through WebCodecs `VideoEncoder` and mp4-muxer. The transparent video goes out through `MediaRecorder` from a canvas stream as VP9, because Chrome cannot encode alpha directly. PNG frames are drawn one by one and zipped in the page.

**The Android wrapper.** One Activity with a WebView, and two pieces of native plumbing. The page is served over `https://appassets.androidplatform.net` through `WebViewAssetLoader` with COOP and COEP headers, which makes the page cross origin isolated so `SharedArrayBuffer` exists and the model gets more than one wasm thread; on `file://` those headers cannot be set and it ran single threaded. Finished files are written into Downloads through `MediaStore` by a `JavascriptInterface`, because a WebView will not save a blob on its own.

There is no networking code anywhere in the app.

## Build from source

Needs Node 20, JDK 17, Android SDK platform 34, build-tools 34.0.0 and Gradle 8.7.

```bash
git clone https://github.com/karim-kamel-dev/kk-matte.git
cd kk-matte

npm install --no-save --no-audit --no-fund esbuild@0.28.2
bash build/build.sh          # -> dist/kk-matte.html, models and wasm inlined
node tools/apk-assets.js     # -> android/app/src/main/assets/www/kk-matte.html

cd android
gradle assembleDebug         # -> android/app/build/outputs/apk/debug/
```

For a release build, `gradle assembleRelease` signs from four environment variables: `KEYSTORE_PATH`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`. With no keystore set, the release build still runs and signs with the debug key, which is enough for testing but cannot be installed over a release APK.

CI does the same thing on a tag: `.github/workflows/build-apk.yml` builds the page, assembles the APK, checks that it has no `INTERNET` permission, verifies the signature, and attaches the APK to the release. The keystore is read from the Actions secrets `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` and `KEY_PASSWORD`.

The models are committed, so a clone builds with no downloads:

| File | What it is | Size |
|---|---|---|
| `models/rvm_mobilenetv3_fp32.onnx` | People model. Official ONNX export from the RVM v1.0.0 release. | 14,975,696 B |
| `models/u2netp.onnx` | Objects and animals model. Small U²-Net, ONNX. | 4,574,861 B |
| `models/rvm_qdq.onnx` | int8 quantisation of the people model. Not used by the app: it is slower and punches holes in the matte. Kept for experiments. | 4,195,189 B |

`?model=./models/rvm_qdq.onnx` in the page URL loads the quantised model if you want to see that for yourself.

## Using the outputs

| File | What to do with it |
|---|---|
| `cutout_green.mp4` | Chroma key it in any editor. The key colour is `#00b140`. |
| `cutout_alpha.webm` | Drop it straight into an editor that reads VP9 alpha. |
| `frames_png.zip` | For editors that want an image sequence. Heavy: about 3.6 MB for 15 frames at 608×1080 output, so a minute of footage runs to hundreds of MB. |
| `matte.mp4` | White on black. Check the cut, or use it as a luma matte in an editor. |
| `still.png` | One frame with alpha, for checking the edges before committing to a long render. |
| edited MP4 | What the edit room exports: the same clip with your feather, choke, spill, despeckle, background colour and trim applied. |

## Speed

Rendering is CPU work. On a single core test container the people model takes about 190 ms of inference per frame and the whole pipeline runs at about 3.9 fps at 1080p output; the objects model is roughly five times slower. A phone has more cores than that container but also less headroom, so treat those numbers as orientation, not a promise. Halving the frames or dropping the output size is the fastest way to shorten a render.

## License

GPL-3.0. See [LICENSE](LICENSE).

The reason is the people model: Robust Video Matting is GPL-3.0, and it ships inside the app, so the distributed work as a whole is GPL-3.0 and the full source is here, which is what that license asks for. The objects model (U²-Net) is Apache-2.0 and imposes nothing. Replacing the people model with a permissively licensed one is the only way this repository could carry a permissive license.

## Credits

- **Robust Video Matting**, ByteDance, Lin Shan et al. GPL-3.0. https://github.com/PeterL1n/RobustVideoMatting
- **U²-Net**, Xuebin Qin. Apache-2.0. https://github.com/xuebinqin/U-2-Net
- **ONNX Runtime**, Microsoft. MIT.
- **mp4box.js**, Telecom ParisTech / GPAC, Cyril Concolato. BSD-3-Clause.
- **webm-muxer** and **mp4-muxer**, Vanilagy. MIT.
- **IBM Plex Sans** and **IBM Plex Sans Arabic**, IBM. SIL OFL 1.1.

Per component details, versions and the files they live in: [THIRD-PARTY.md](THIRD-PARTY.md).

A note on the name: the repository, the Android package id (`dev.karim.kkmatte`) and the APK file name still carry the project's old name, kk-matte. The app is skreen.
