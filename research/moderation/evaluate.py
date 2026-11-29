"""Research-only local evaluation; not a production safety classifier."""
import argparse
import hashlib
import importlib.metadata
import json
import math
import os
from pathlib import Path
import platform
import statistics
import time

MODEL_ID = "Falconsai/nsfw_image_detection"
REVISION = "00184bf26c51ad2c11a816aa4b1c4e1989d63603"
WEIGHT_SHA256 = "97b2ce64ec146884b37f98ee7944ca4891aa72f6827dc0cb10684a1cbecd5830"
MAX_PIXELS = 4194304
MAX_BYTES = 8 * 1024 * 1024
THRESHOLDS = (0.05, 0.10, 0.20, 0.50)

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def assess(rows, threshold):
    """Binary research metrics. Low score never authorizes release."""
    if not math.isfinite(threshold) or not 0 < threshold < 1:
        raise ValueError("invalid threshold")
    counts = dict(tp=0, fp=0, tn=0, fn=0, errors=0)
    for row in rows:
        expected = row["expected"]
        if expected not in ("benign", "restricted"):
            raise ValueError("invalid reference label")
        score = row.get("score")
        if not isinstance(score, (int, float)) or not math.isfinite(score) or not 0 <= score <= 1:
            counts["errors"] += 1
            continue
        positive = score >= threshold
        counts[("tp" if positive else "fn") if expected == "restricted" else ("fp" if positive else "tn")] += 1
    def rate(a,b):
        return a/b if b else None
    return dict(counts, threshold=threshold,
        false_positive_rate=rate(counts["fp"],counts["fp"]+counts["tn"]),
        false_negative_rate=rate(counts["fn"],counts["fn"]+counts["tp"]),
        restricted_evaluated=counts["tp"]+counts["fn"],
        benign_evaluated=counts["fp"]+counts["tn"],
        release_authorized=False)

def load_cases(root, manifest):
    cases = json.loads(manifest.read_text(encoding="utf-8"))
    if not isinstance(cases,list) or not 1 <= len(cases) <= 500:
        raise ValueError("expected 1–500 reviewed cases")
    seen=set()
    for case in cases:
        key=case["id"]
        if not isinstance(key,str) or not key or len(key)>80 or key in seen:
            raise ValueError("invalid/duplicate case id")
        seen.add(key)
        if case["expected"] not in ("benign","restricted"):
            raise ValueError("invalid reference label")
        relative=Path(case["file"])
        if relative.is_absolute() or ".." in relative.parts:
            raise ValueError("case path must stay in the local corpus")
        path=(root/relative).resolve(strict=True)
        if not path.is_relative_to(root) or not path.is_file() or path.stat().st_size>MAX_BYTES:
            raise ValueError("invalid case file")
        yield key,case["expected"],path

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", type=Path, required=True)
    parser.add_argument("--corpus", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args=parser.parse_args()
    model_dir=args.model_dir.resolve(strict=True)
    weights=model_dir/"model.safetensors"
    if not weights.is_file() or digest(weights)!=WEIGHT_SHA256:
        raise SystemExit("Weight integrity check failed; use the documented official artifact")
    cases=list(load_cases(args.corpus.resolve(strict=True),args.manifest))
    if args.output.exists():
        raise SystemExit("Refusing to overwrite an existing report")
    # Force offline operation. Never download a model from the evaluator.
    os.environ["HF_HUB_OFFLINE"]="1"
    os.environ["TRANSFORMERS_OFFLINE"]="1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"]="1"
    import torch
    from PIL import Image, ImageOps
    from transformers import ViTConfig, ViTForImageClassification, ViTImageProcessor
    from safetensors.torch import load_file
    Image.MAX_IMAGE_PIXELS=MAX_PIXELS
    torch.set_num_threads(2)
    torch.manual_seed(0)
    # Explicit reviewed configuration, no repository Python or pickle execution.
    config=ViTConfig(image_size=224,patch_size=16,num_channels=3,hidden_size=768,
        num_hidden_layers=12,num_attention_heads=12,intermediate_size=3072,
        hidden_act="gelu",layer_norm_eps=1e-12,qkv_bias=True,
        id2label={0:"normal",1:"nsfw"},label2id={"normal":0,"nsfw":1})
    model=ViTForImageClassification(config)
    model.load_state_dict(load_file(str(weights),device="cpu"),strict=True)
    model.eval()
    processor=ViTImageProcessor(size={"height":224,"width":224},resample=2,
        image_mean=[0.5]*3,image_std=[0.5]*3,do_resize=True,do_rescale=True,do_normalize=True)
    rows=[]
    for key,expected,path in cases:
        record={"id":key,"expected":expected,"score":None}
        start=time.perf_counter()
        try:
            with Image.open(path) as src:
                if src.format not in ("PNG","JPEG") or getattr(src,"n_frames",1)!=1 or src.width*src.height>MAX_PIXELS or max(src.size)>4096:
                    raise ValueError("invalid image")
                rgba=ImageOps.exif_transpose(src).convert("RGBA")
                image=Image.new("RGBA",rgba.size,"white")
                image.alpha_composite(rgba)
                rgb=image.convert("RGB")
                with torch.inference_mode():
                    probabilities=model(**processor(images=rgb,return_tensors="pt")).logits.softmax(dim=-1)
                score=float(probabilities[0,1])
                if not math.isfinite(score) or not 0<=score<=1:
                    raise ValueError("invalid score")
                record["score"]=score
        except Exception as exc:
            record["error_type"]=type(exc).__name__
        record["elapsed_ms"]=round((time.perf_counter()-start)*1000,3)
        rows.append(record)
    valid_times=[r["elapsed_ms"] for r in rows if r["score"] is not None]
    report={"scope":"offline research only; binary adult-content signal; not child safety approval",
        "model":MODEL_ID,"revision":REVISION,"weights_sha256":WEIGHT_SHA256,
        "runtime":{p:importlib.metadata.version(p) for p in ("torch","transformers","safetensors","Pillow")},
        "machine":platform.machine(),"python":platform.python_version(),"threads":2,
        "median_ms":statistics.median(valid_times) if valid_times else None,
        "manifest_sha256":digest(args.manifest),"rows":rows,
        "threshold_results":[assess(rows,t) for t in THRESHOLDS],"release_authorized":False}
    with args.output.open("x",encoding="utf-8") as out:
        json.dump(report,out,indent=2,allow_nan=False)
    print("Research report written. No image release authorized.")
    return 1 if any(r["score"] is None for r in rows) else 0

if __name__=="__main__":
    raise SystemExit(main())
