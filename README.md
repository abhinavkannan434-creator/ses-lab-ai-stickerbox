# SES-Lab AI Sticker Box

**A machine that turns your ideas into stickers.**

Master's thesis engineering project · SES-Lab · OTH Regensburg

Imagine saying, “I want a cat sticker.” The idea is to let a small computer listen to you, create a picture, show it on a screen and print it as a sticker. I am building and testing that machine using a Raspberry Pi, a microphone, a touchscreen and a label printer.

**Current status (30 November 2026):** The laptop demo works with typed ideas and nine pre-made pictures. The computer can prepare a real printable PDF. Voice recognition, new AI-generated pictures and the physical machine are not fully working yet. This is a research prototype for adult-supervised testing, not a finished product for children.

## Try the interactive web demo

**[Open the public Sticker Box demo](https://abhinavkannan434-creator.github.io/ses-lab-ai-stickerbox/)** (available once GitHub Pages is enabled). Choose one of nine pictures, type a reviewed idea in English or German, preview a black-and-white label, simulate printing and download a PDF. No installation, account, API key, microphone or hardware is needed. This is a browser-only demonstration using pre-made pictures, not live AI generation.

[Demo details and publication instructions](docs/PUBLIC-DEMO.md)

## What the machine will look like

![Revision A CAD model of the Sticker Box, with the touchscreen above the printer and the Raspberry Pi beside it](hardware/cad/assembly_preview.png)

*This is my computer-designed 3D assembly, not a photograph of an assembled machine.*

**[Open the full 3D model — rotate, zoom and look around](https://3dviewer.net/#model=https://raw.githubusercontent.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/prototype-v2/hardware/cad/assembly.glb)**

The link opens the public GLB assembly in [Online 3D Viewer](https://3dviewer.net/info/). If the viewer cannot load it, [download or open the GLB model file](hardware/cad/assembly.glb) in a compatible 3D viewer.

| File | What it is for |
|---|---|
| [CAD preview (PNG)](hardware/cad/assembly_preview.png) | A picture of the entire design |
| [Full editable assembly (STEP)](hardware/cad/assembly.step) | Open and edit the assembly in a CAD program |
| [Full 3D model (GLB)](hardware/cad/assembly.glb) | Explore the shape in a 3D viewer |
| [All 12 printable part types (STL)](hardware/cad/STL/) | Individual parts for 3D printing |
| [Example: Raspberry Pi holder (STL)](hardware/cad/STL/pi_cradle.stl) | Inspect one part in GitHub's 3D file view |
| [Editable individual parts (STEP)](hardware/cad/STEP/) | Modify individual pieces |
| [CAD design source](hardware/cad/source/build.py) | Change the dimensions using code |
| [Parts list](hardware/cad/bom.csv) · [Measurement sheet](hardware/cad/measurements.md) | What to buy and what to measure before building |

I designed a connected base for the existing KNAON Y813BT label printer and the enclosed Raspberry Pi. The design has a holder for the microphone and a support for a 10-inch-class touchscreen. The original printer and Pi case do not need to be drilled. All 12 part types passed digital geometry checks, but I still need to measure the actual devices and check strength, balance, cooling and fit before fabrication or mounting the screen. [CAD details](hardware/cad/README.md) · [Recorded geometry checks](hardware/cad/validation.json)

## How it works

The planned flow is simple:

1. **Say or type an idea.** The microphone records only when the user asks it to.
2. **Turn speech into words.** A local Whisper model runs on the computer; the recording does not need to go to a cloud speech service.
3. **Check the words.** The current demo accepts only a small list of reviewed ideas.
4. **Get a picture.** Today the demo chooses a pre-made picture. The goal is to create a fresh picture with an AI image model in a separately approved live mode.
5. **Make it printable.** The computer converts the image into a black-and-white sticker.
6. **Show and print.** Review the sticker first, then confirm printing. The demo currently uses simulated printing; real printer output must be checked separately.

## What I have built so far

| Part | Progress in simple words |
|---|---|
| Screen and controls | Built a touchscreen-friendly browser app with English and German choices, recording controls, text entry, preview and error messages. Typed demo tested. |
| Sticker library | Nine reviewed offline pictures, including a cat, flower, rainbow, robot and apple. No API key needed. |
| Speech recognition | Local Whisper Tiny and Base run real inference. The current synthetic voice tests fail to recognize the expected phrases accurately enough; the strict filter rejects them. |
| AI picture services | Adapters for Qwen-Image, Z-Image-Turbo and Cloudflare FLUX.1 Schnell have mock-response tests. They are not yet a working live picture service. |
| Image processing | Real PNG and JPEG decoding, grayscale conversion and black-and-white thermal label rendering tested in Linux. New images remain quarantined (not released to the user). |
| Virtual printer | A simulated printer writes a genuine one-page label PDF. Duplicate-print protection and restart recovery have been tested. No physical paper output yet. |
| Safety and privacy | Reviewed offline images, restricted prompts, adult PIN controls, protected printing and local speech handling. The separate image-moderation research tool is not a validated safety filter. |
| Installation | Raspberry Pi installation, diagnostics, service and kiosk scripts are in the repository. A complete ARM64 installation and real hardware test are still pending. |
| Mechanical CAD | Revision A assembly, editable design files and 12 digitally checked printable part types. Physical assembly is pending. |

## A sticker made by the current demo

![Black and white sticker generated from a reviewed offline picture, ready for virtual printing](virtual-test/local-evidence/sample-preview.png)

[Open the sample label PDF](virtual-test/local-evidence/sample-label.pdf) · [See the rendered PDF](virtual-test/local-evidence/sample-pdf-render.png)

The sample is a 50 × 50 mm label with a 400 × 400 pixel, one-bit black-and-white image. It uses pre-made artwork, not fresh AI generation. The file was made and checked in virtual testing, not printed on the real device.

## What I have tested

I use GitHub Actions to run the software automatically and keep evidence of failures as well as successes.

| Test | Result | Evidence |
|---|---|---|
| Latest completed standard CI | Passed | [CI results](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46324690520) |
| Full Linux virtual test | 99 unit/integration tests passed, 1 skipped; 12 browser regressions passed; real PNG/JPEG tests and typed virtual printing passed | [Whisper stdout correction run](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46323899448) |
| English and German speech with Tiny | Failed the expected-phrase acceptance checks | [Tiny test](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46323899448) |
| English and German speech with Base | Failed: “a cat” was heard as “Okay.” and “eine Katze” as “Einer Katze”. The application rejected both instead of choosing a wrong sticker. | [Base comparison](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46324348117) |
| Independent moderation | Four metric unit tests passed. Real model smoke test failed because the test container could not write its report; no model inference result yet. | [Metric checks](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46324347601) · [Model smoke](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46324690530) |
| CAD | 12 part types passed digital mesh checks | [CAD validation](hardware/cad/validation.json) |

[All GitHub test runs](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions) · [Local virtual test evidence](virtual-test/local-evidence/2026-11-30.md)

A passing software test does not prove that the real printer, screen, microphone or mechanical assembly works. No successful live image-generation API call, real Raspberry Pi acceptance test or child-use approval is claimed.

## Try the current demo on a laptop

You need Git, Node.js 22 and Corepack (the tool that runs the pinned pnpm package manager). Use an authorized personal or university development computer.

```bash
git clone --branch prototype-v2 https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox.git
cd ses-lab-ai-stickerbox
corepack pnpm install --frozen-lockfile
corepack pnpm run build
corepack pnpm run start
```

Open [http://127.0.0.1:4174](http://127.0.0.1:4174) in your browser (the default development port; check the terminal if you changed PORT). Type **a cat**, create a sticker and try the simulated print. Keep cloud AI and physical printing disabled. No API key, Pi or printer is required for this typed demo. The first dependency installation needs internet access.

For more detail: [full setup and commissioning instructions](SETUP.md) · [virtual testing guide](virtual-test/README.md) · [Raspberry Pi installation and printer setup](config/deployment.md).

## What I am working on next

- [ ] Fix and measure English/German speech recognition using suitable synthetic or consented adult audio.
- [ ] Complete an authorized live image-generation research workflow and test real provider access.
- [ ] Evaluate independent image safety checks; do not enable live child mode before validation and approval.
- [ ] Test installation on ARM64 Linux with systemd.
- [ ] Measure and assemble the physical devices, calibrate the printer and verify a real sticker.
- [ ] Compare latency, recognition accuracy, resources and print quality for the thesis experiments.

The research is about more than making a sticker machine: I want to measure how well a small embedded computer can combine speech, AI image generation and thermal printing, and understand where the system is reliable and where it fails.

## Project files

| Folder | Contents |
|---|---|
| [src](src/) | Application, speech, AI adapters, safety and printing code |
| [hardware/cad](hardware/cad/) | CAD model, drawings, printable parts and design source |
| [scripts](scripts/) | Setup, diagnostics and deployment scripts |
| [tests](tests/) | Software regression tests |
| [virtual-test](virtual-test/) | Virtual hardware acceptance tests and sample output |
| [research/moderation](research/moderation/) | Independent image classifier research and evaluation |
| [docs](docs/) | Architecture, safety, commissioning and research notes |

## Optional live AI configuration

The intended cloud models are [Qwen-Image](https://www.modelscope.cn/models/Qwen/Qwen-Image), [Z-Image-Turbo](https://www.modelscope.cn/models/Tongyi-MAI/Z-Image-Turbo) and [FLUX.1 Schnell](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/). Mock protocol tests do not establish hosted model availability, free quota or real inference. Live AI is currently disabled. API keys are the last commissioning step, not a requirement for today's demo.

See [the full setup instructions](SETUP.md#optional-live-ai-configuration), [provider approval checklist](docs/provider-approval.md), [privacy notes](docs/privacy.md) and [child-safety requirements](docs/child-safety.md). Keep the prototype adult-supervised. Do not put keys in GitHub. Never activate an unimplemented path by editing environment variables alone.
