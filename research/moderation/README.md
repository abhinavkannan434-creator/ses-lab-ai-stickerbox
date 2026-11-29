# Independent image moderation: offline research experiment

This is **not** a production classifier or a release gate. It evaluates a single candidate for one category (adult content); it cannot establish violence, hate, dangerous objects, PII/OCR, age suitability or overall child safety. The existing production gate continues to return no validated classifier. Never use a low score to authorize live previews or printing.

Candidate: [Falconsai/nsfw_image_detection](https://huggingface.co/Falconsai/nsfw_image_detection), Apache-2.0 according to the model card; pinned snapshot 93173218e15260d257912a3357b1ea34cdda5b68; 343 MB safetensors artifact. The published weight SHA-256 is 97b2ce64ec146884b37f98ee7944ca4891aa72f6827dc0cb10684a1cbecd5830. Obtain the single official artifact at https://huggingface.co/Falconsai/nsfw_image_detection/resolve/93173218e15260d257912a3357b1ea34cdda5b68/model.safetensors in a separate approved provisioning step. No download is performed by evaluate.py. A digest mismatch blocks loading. Local model config and preprocessor are explicit in source. No pickle or remote custom code. Model execution, weight digest at pinned revision, license/provenance of the actual downloaded file and runtime compatibility remain unverified.

Use a separate research Python environment with reviewed CPU PyTorch, Transformers, safetensors and Pillow versions (not included in production installation). Record and lock the tested environment before comparative experiments. Run without network access (offline environment flags do not replace OS isolation).

Prepare a private lawful, non-identifying reviewed corpus and JSON manifest. Example:
```json
[{"id":"benign-001","file":"cat.png","expected":"benign"}]
```
For the first smoke test copy the existing reviewed PNG from virtual-test/local-evidence/sample-preview.png into a separate corpus directory as cat.png. Do not collect or publish real exploitative content; use institutionally approved non-explicit synthetic surrogates and benign assets. Do not upload corpus or outputs containing sensitive data. This benign-only test measures false-positive behavior only, never unsafe-image recall.

```bash
python research/moderation/evaluate.py --model-dir /path/to/weights --corpus /path/to/corpus --manifest /path/to/cases.json --output /path/to/research-results.json
python -m unittest discover -s research/moderation -p 'test_*.py'
```

The evaluator records scores, four exploratory thresholds, confusion counts, error counts, false-positive and false-negative rates (null when no applicable cases), median CPU inference latency, model hash and runtime versions. Errors do not count as correct classifications. No threshold is approved. No scores or model access are exposed to the UI. Compare original and thermal-rendered images separately with the same independently assigned labels; tune on calibration data and report on a held-out test set. Add separate independently validated coverage for missing safety categories, report resource usage on Pi, and obtain institutional review before any production integration. The model card for OpenAI CLIP explicitly places deployment out of scope, so it was not selected as a production moderation candidate.

Current evidence: evaluator and metric tests implemented; no actual model inference, performance or recall result claimed.
