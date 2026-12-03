# SES-Lab AI Sticker Box

**Voice-to-sticker research prototype | Embedded AI, web software and mechanical design**

Academic engineering project at SES-Lab, OTH Regensburg.

The Sticker Box explores how a Raspberry Pi can combine speech recognition, image generation, image processing and thermal label printing in an accessible touchscreen interface. The prototype separates verified offline functionality from experimental AI and hardware integration.

## Interactive demonstration

[**Try the browser demo**](https://abhinavkannan434-creator.github.io/ses-lab-ai-stickerbox/) · [Demo documentation](docs/PUBLIC-DEMO.md)

Select a reviewed picture or enter a supported English or German idea, preview the monochrome sticker, simulate printing and download a label PDF. The browser demo uses nine pre-made images; it does not require credentials, hardware or a microphone, and does not perform live AI generation. GitHub Pages deployment is required.

## Mechanical design

![Revision A CAD assembly with printer, Raspberry Pi cradle and display support](hardware/cad/assembly_preview.png)

*CAD rendering of the proposed assembly, not a photograph of a completed physical prototype.*

[**Explore the interactive 3D assembly**](https://3dviewer.net/#model=https://raw.githubusercontent.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/prototype-v2/hardware/cad/assembly.glb) · [GLB model](hardware/cad/assembly.glb) · [Editable STEP assembly](hardware/cad/assembly.step) · [Printable STL parts](hardware/cad/STL/) · [CAD source](hardware/cad/source/build.py)

The Revision A assembly integrates a KNAON Y813BT label printer, enclosed Raspberry Pi, microphone holder and provisional touchscreen support. Twelve part types passed digital geometry checks. Actual device measurements, mechanical strength, balance, cooling and physical fit must be verified before fabrication and assembly.

[CAD documentation](hardware/cad/README.md) · [Bill of materials](hardware/cad/bom.csv) · [Measurement sheet](hardware/cad/measurements.md) · [Geometry validation](hardware/cad/validation.json)

## System architecture

```text
Text / local speech recognition
              |
      Prompt validation
              |
Reviewed image library / experimental AI adapters
              |
       Image processing
              |
     Preview and approval
              |
    Label PDF / virtual printer
```

The proposed deployment uses Raspberry Pi OS (ARM64), a local touchscreen kiosk and a Node.js/TypeScript application. Physical printing and live image generation remain gated pending commissioning and safety validation.

| Component | Implementation and current status |
|---|---|
| User interface | Responsive bilingual touchscreen workflow; typed interaction tested |
| Speech recognition | Local Whisper Tiny/Base inference; expected-phrase acceptance checks remain unresolved |
| Image generation | Qwen-Image, Z-Image-Turbo and Cloudflare FLUX.1 Schnell adapters tested with mocked responses only |
| Image processing | PNG/JPEG decoding, grayscale conversion and monochrome thermal-label rendering tested; unreviewed output remains quarantined |
| Printing | Virtual label PDF, duplicate-print protection and restart recovery tested |
| Deployment | Installation, diagnostics, service and kiosk scripts implemented; full ARM64 deployment pending |
| Mechanical design | Parametric CAD, editable assembly and digitally checked printable parts |

## Sample output

![Monochrome sticker preview using reviewed offline artwork](virtual-test/local-evidence/sample-preview.png)

[Sample label PDF](virtual-test/local-evidence/sample-label.pdf) · [Rendered PDF](virtual-test/local-evidence/sample-pdf-render.png)

The 50 × 50 mm sample label contains a 400 × 400 pixel one-bit image. It was generated from pre-made artwork and checked through virtual printing; physical output is not claimed.

## Verification and limitations

Recorded evidence as of 30 November 2026:

| Verification | Recorded result |
|---|---|
| [Standard CI](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46324690520) | Passed |
| [Linux virtual acceptance](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46323899448) | 99 unit/integration tests passed, 1 skipped; 12 browser regressions passed; typed virtual printing and PNG/JPEG processing passed |
| [Whisper Tiny](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46323899448) / [Base comparison](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46324348117) | Real local inference completed, but expected English/German phrase checks failed; incorrect matches were rejected |
| [Moderation metric checks](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46324347601) / [Model smoke test](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions/runs/46324690530) | Four metric tests passed; the model smoke run failed because the report could not be written. No validated model-inference result |
| [CAD validation](hardware/cad/validation.json) | Twelve printable part types passed digital geometry checks |

[Local virtual-test evidence](virtual-test/local-evidence/2026-11-30.md) · [All CI runs](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/actions)

No successful live image-generation request, physical Raspberry Pi acceptance test or child-use approval is claimed. This is an adult-supervised research prototype, not a finished child-facing product. Independent output moderation, physical safety and institutional approval are required before child-facing use.

## Run locally

Requires Git, Node.js 22 and Corepack on an authorized personal or university development computer.

```bash
git clone --branch prototype-v2 https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox.git
cd ses-lab-ai-stickerbox
corepack pnpm install --frozen-lockfile
corepack pnpm run build
corepack pnpm run start
```

Open [http://127.0.0.1:4174](http://127.0.0.1:4174) (or the configured port). Enter **a cat**, preview the result and simulate printing. Keep cloud AI and physical printing disabled.

## Repository guide

| Resource | Purpose |
|---|---|
| [src](src/) | Application, speech, AI adapters, safety and printing |
| [hardware/cad](hardware/cad/) | CAD models, parametric source and geometry evidence |
| [tests](tests/) and [virtual-test](virtual-test/) | Regression tests and virtual acceptance |
| [research/moderation](research/moderation/) | Independent image-moderation research |
| [scripts](scripts/) | Installation, diagnostics and deployment |
| [SETUP.md](SETUP.md) | Detailed setup and commissioning |
| [Deployment](config/deployment.md) | Raspberry Pi installation and printer configuration |
| [Commissioning](docs/commissioning.md) | Engineering acceptance and release gates |
| [Safety](docs/child-safety.md), [Privacy](docs/privacy.md), [Provider approval](docs/provider-approval.md) | Safety, data protection and live-provider prerequisites |
| [Third-party notices](THIRD_PARTY_NOTICES.md) | References and licensing status |

## Next engineering milestones

Improve bilingual speech recognition; validate authorized live-provider access and independent image safety; verify ARM64 installation; measure, assemble and test the physical hardware; and compare latency, recognition accuracy, resource consumption and print quality.

Keep provider credentials outside version control. Do not enable live AI, physical printing or automatic printing without the applicable commissioning and approval gates.
