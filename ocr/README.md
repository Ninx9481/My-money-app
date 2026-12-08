# ocr/ — the bank-slip reader

The "Read slip" button on the Add page reads slips on the device. The picture never leaves the phone.

| File | From |
|---|---|
| `tesseract.min.js`, `worker.min.js` | [tesseract.js](https://github.com/naptha/tesseract.js) 5.1.1 (`dist/`) |
| `tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js` | tesseract.js-core 5.1.1 (LSTM engine only, with and without SIMD) |
| `lang/tha.traineddata.gz`, `lang/eng.traineddata.gz` | [tessdata](https://github.com/tesseract-ocr/tessdata) 4.0.0 best_int, via `@tesseract.js-data/tha` and `@tesseract.js-data/eng` |

All are Apache License 2.0 (see `LICENSE`).

- `slip.js` in the root loads these files only when someone taps "Read slip".
- `sw.js` keeps them in a separate cache, so the next app version does not download them again.
