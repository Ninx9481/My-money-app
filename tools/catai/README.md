# CatAI: the on-device category model

Used by "Type it" on the Add page to guess each typed entry's type and category.
Nothing leaves the device: `catai.js` runs in the app, and `catai-model.json` is a static file it downloads once.

- `data.js`: the training examples, built from word lists per class plus the usual ways people write them.
- `test.tsv`: hand-written names that are **not** in the training data, for an honest score.
- `train.js`: trains the model and writes `catai-model.json` at the repo root, then prints the test score.

To improve it, add words to `data.js` (not names copied from `test.tsv`), then run:

```
node tools/catai/train.js -v
```

`-v` lists the test names it still gets wrong. Bump `VERSION` in `sw.js` so the app picks up the new model.

On top of this shared model, the app learns from each user's own entries on their device (`CatAI.trainPersonal` in `catai.js`), so their own names and categories win over time.
