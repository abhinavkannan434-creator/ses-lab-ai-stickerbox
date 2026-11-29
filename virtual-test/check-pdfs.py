"""Inspect the actual PDF output using Poppler; no physical printer involved."""
import pathlib
import re
import subprocess
import sys

out = pathlib.Path(sys.argv[1])
modes = sys.argv[2:] or ['typed', 'en', 'de']
assert all(mode in ('typed', 'en', 'de') for mode in modes)
for mode in modes:
    path = out / f'{mode}-virtual-label.pdf'
    info = subprocess.check_output(['pdfinfo', str(path)], text=True)
    assert re.search(r'^Pages:\s+1$', info, re.M), path
    size = re.search(r'^Page size:\s+([0-9.]+) x ([0-9.]+) pts', info, re.M)
    assert size and all(abs(float(n) - 50 * 72 / 25.4) < 0.1 for n in size.groups()), info
    images = subprocess.check_output(['pdfimages', '-list', str(path)], text=True)
    rows = [line.split() for line in images.splitlines() if re.match(r'^\s*\d+\s+\d+\s', line)]
    assert len(rows) == 1 and rows[0][3:8] == ['400','400','gray','1','1'], images
    subprocess.run(['pdftoppm', '-f', '1', '-l', '1', '-r', '203', '-png', '-singlefile', str(path), str(out / f'{mode}-pdf-render')], check=True)
    print(f'PASS: {mode}: one-page 50 × 50 mm PDF, 400 × 400 px, 1-bit grayscale')
