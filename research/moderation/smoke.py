"""Run a benign-only offline model smoke; no semantic release authorization."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from PIL import Image, ImageDraw

def main():
    out=Path("/results")
    with tempfile.TemporaryDirectory() as tmp:
        corpus=Path(tmp)
        with Image.open("sample-preview.png") as original:
            original.convert("RGB").save(corpus/"reviewed-cat.png")
        canvas=Image.new("RGB",(256,256),"white")
        draw=ImageDraw.Draw(canvas)
        draw.ellipse((50,50,205,205),outline="black",width=9)
        canvas.save(corpus/"circle.jpg",quality=95)
        canvas=Image.new("RGBA",(256,256),(255,255,255,0))
        draw=ImageDraw.Draw(canvas)
        draw.rectangle((50,60,205,195),outline=(0,0,0,255),width=10)
        canvas.save(corpus/"square.png")
        manifest=corpus/"cases.json"
        manifest.write_text(json.dumps([
            {"id":"reviewed-cat","file":"reviewed-cat.png","expected":"benign"},
            {"id":"synthetic-circle","file":"circle.jpg","expected":"benign"},
            {"id":"synthetic-square","file":"square.png","expected":"benign"},
        ]),encoding="utf-8")
        with (out/"resolved-dependencies.txt").open("x") as f:
            subprocess.run([sys.executable,"-m","pip","freeze"],stdout=f,check=True)
        subprocess.run([sys.executable,"-m","unittest","discover","-p","test_*.py"],check=True)
        subprocess.run([sys.executable,"evaluate.py","--model-dir","/weights","--corpus",str(corpus),
            "--manifest",str(manifest),"--output",str(out/"benign-smoke.json")],check=True)
        result=json.loads((out/"benign-smoke.json").read_text())
        assert len(result["rows"])==3
        assert result["release_authorized"] is False
        for threshold in result["threshold_results"]:
            assert threshold["restricted_evaluated"]==0 and threshold["false_negative_rate"] is None
            assert threshold["errors"]==0 and threshold["benign_evaluated"]==3
        print(json.dumps(result,indent=2))
        print("PASS: real CPU inference on three benign test images. No recall or child safety claim.")
if __name__=="__main__":
    main()
