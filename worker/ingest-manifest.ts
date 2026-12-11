// Files the one-time ingest route may copy into the models bucket: pinned sources with the exact
// size and SHA-256 each must have. Nothing else can be written, so the route is safe to expose.
export interface IngestFile {
  key: string;
  url: string;
  bytes: number;
  sha256: string;
}
export const INGEST: IngestFile[] = [
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/duration_predictor.onnx",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/duration_predictor.onnx",
    bytes: 3700147,
    sha256: "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/text_encoder.onnx",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/text_encoder.onnx",
    bytes: 36416150,
    sha256: "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/vector_estimator.onnx",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/vector_estimator.onnx",
    bytes: 256534781,
    sha256: "883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/vocoder.onnx",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/vocoder.onnx",
    bytes: 101424195,
    sha256: "085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/tts.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/tts.json",
    bytes: 8253,
    sha256: "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/unicode_indexer.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/unicode_indexer.json",
    bytes: 277676,
    sha256: "9bf7346e43883a81f8645c81224f786d43c5b57f3641f6e7671a7d6c493cb24f",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/F1.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/F1.json",
    bytes: 292046,
    sha256: "bbdec6ee00231c2c742ad05483df5334cab3b52fda3ba38e6a07059c4563dbc2",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/F2.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/F2.json",
    bytes: 292423,
    sha256: "7c722c6a72707b1a77f035d67f0d1351ba187738e06f7683e8c72b1df3477fc6",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/F3.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/F3.json",
    bytes: 290794,
    sha256: "12f6ef2573baa2defa1128069cb59f203e3ab67c92af77b42df8a0e3a2f7c6ab",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/F4.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/F4.json",
    bytes: 291808,
    sha256: "c2fa764c1225a76dfc3e2c73e8aa4f70d9ee48793860eb34c295fff01c2e032b",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/F5.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/F5.json",
    bytes: 291479,
    sha256: "45966e73316415626cf41a7d1c6f3b4c70dbc1ba2bee5c1978ef0ce33244fc8d",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/M1.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/M1.json",
    bytes: 291748,
    sha256: "e35604687f5d23694b8e91593a93eec0e4eca6c0b02bb8ed69139ab2ea6b0a5b",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/M2.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/M2.json",
    bytes: 292055,
    sha256: "b76cbf62bac707c710cf0ae5aba5e31eea1a6339a9734bfae33ab98499534a50",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/M3.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/M3.json",
    bytes: 290198,
    sha256: "ea1ac35ccb91b0d7ecad533a2fbd0eec10c91513d8951e3b25fbba99954e159b",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/M4.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/M4.json",
    bytes: 291522,
    sha256: "ca8eefad4fcd989c9379032ff3e50738adc547eeb5e221b82593a6d7b3bac303",
  },
  {
    key: "supertonic-3/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/M5.json",
    url: "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/voice_styles/M5.json",
    bytes: 291469,
    sha256: "dd22b92740314321f8ae11c5e87f8dd60d060f15dd3a632b5adf77f471f77af2",
  },
  {
    key: "runtime/ort-1.31.1/ort-wasm-simd-threaded.mjs",
    url: "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.mjs",
    bytes: 24738,
    sha256: "30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3",
  },
  {
    key: "runtime/ort-1.31.1/ort-wasm-simd-threaded.wasm",
    url: "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm",
    bytes: 14848852,
    sha256: "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d",
  },
  {
    key: "runtime/ort-1.31.1/ort-wasm-simd-threaded.jsep.mjs",
    url: "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.jsep.mjs",
    bytes: 47250,
    sha256: "7838b4b2e77d6f1a739cd0de800e7f18a089328b365e6af4d416a88a94fd7fd3",
  },
  {
    key: "runtime/ort-1.31.1/ort-wasm-simd-threaded.jsep.wasm",
    url: "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.jsep.wasm",
    bytes: 29520971,
    sha256: "5ab8361783822d02a57d1e97cf2514bceb451a628f2b29ae0d7b6e618201ff8f",
  },
];
