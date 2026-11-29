# Verified evidence prior to packaging

Repository: https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox

## Existing software tests (actual GitHub logs)

- Stable `prototype-v2` commit `84a5e0ba9d2bc3257740942f43640265538f3bbe`: CI success, 90 tests passed and 1 skipped, 8 browser tests passed, production smoke passed. https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46319839104
- Corrected software PR head `1c504dedf35c3f2bde1f130ae67321c55ed03fd8`: PR CI success, 93 tests passed and 1 skipped, 12 browser tests passed, production smoke passed. https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46320422675
- The skipped test is real Whisper recognition with an explicit synthetic WebM fixture. The new overlay adds actual English and German test paths, but these have not yet been executed.

## Independent local checks of the overlay

- Bash script syntax, Python parsing and Node JavaScript syntax: PASS.
- Synthetic English and German audio generation with local eSpeak/FFmpeg: PASS (each 6 s, mono, 48 kHz, 16-bit WAV plus bounded WebM/Opus). This validates audio generation, not speech recognition.
- Label sample: generated locally by executing the exact current `src/imaging/raster.ts` against the exact cat SVG and grayscale master, with Git blob hashes checked against the public repository. Raster blob `5c3c0f32ecf858619555b5526ee2c6a64ddecd85`, cat blob `9305f5cc0703bb0166a84c8a1479da9d8a583846`, grayscale master blob `cefaee2e407f733afa56bad282a542114296c761`.
- `sample-label.pdf`: actual one-page 50 × 50 mm PDF, 400 × 400 px, 1-bit grayscale image at 203 DPI; verified with pdfinfo/pdfimages, rendered with pdftoppm and visually inspected. `sample-preview.png` is the production raster output. These samples test the label engine directly, not the complete virtual spooler workflow.

## Not run / blockers

The assistant environment cannot resolve GitHub or dependency-download hosts, has no Docker Engine, no ARM64 system VM and no provisioned Whisper model. The newly supplied Docker/Playwright acceptance scripts, real speech recognition, complete PrintService virtual-spooler workflow and ARM64 installer lifecycle remain unexecuted. They must be executed in an authorized environment and their results recorded. No physical printer, microphone, Pi, child user or live provider was used. No repository changes or merge were made while preparing this ZIP.

- Staging runner: PASS for synthetic checkout staging, missing-lockfile refusal, and symlink refusal. VM guard refused the non-ARM64 host before installing anything.
