"""One-command virtual acceptance runner. Run from a repo containing this overlay."""
import argparse
import datetime as dt
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
DIRECTORIES = ('src','assets','scripts','config','tests','virtual-test')
FILES = ('package.json','pnpm-lock.yaml','pnpm-workspace.yaml','tsconfig.json','vite.config.ts','vitest.config.ts','playwright.config.ts')

def ignored(_directory, names):
    return [n for n in names if n in ('.git','node_modules','dist','__pycache__','admin-pin','provider.env','.npmrc') or n.startswith('.env') or n.endswith(('.pem','.key','.pyc'))]

def run(cmd, log=None):
    print('+', subprocess.list2cmdline(cmd), flush=True)
    if log is None:
        return subprocess.run(cmd, check=False).returncode
    with log.open('w', encoding='utf-8') as f, subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace') as p:
        assert p.stdout is not None
        for line in p.stdout:
            print(line, end='', flush=True)
            f.write(line)
        return p.wait()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--model',choices=('tiny','base'),default='tiny')
    p.add_argument('--output',type=Path)
    p.add_argument('--check-only',action='store_true',help='Only verify the source checkout and staging, no Docker')
    args=p.parse_args()
    missing=[n for n in (*DIRECTORIES,*FILES) if not (ROOT/n).exists()]
    if missing:
        p.error('Extract overlay into the CURRENT GitHub project root. Missing: '+', '.join(missing))
    stamp=dt.datetime.now(dt.timezone.utc).strftime('%Y%m%d-%H%M%S-%f')
    out=(args.output or ROOT.parent / ('stickerbox-virtual-results-'+stamp)).resolve()
    if not args.check_only:
        if out.exists() and any(out.iterdir()): p.error('Choose an empty output directory to avoid mixing evidence')
        out.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='stickerbox-virtual-') as temp:
        stage=Path(temp)
        for n in DIRECTORIES:
            # Refuse symlinks to prevent copying unintended host data into the Docker context.
            if any(x.is_symlink() for x in (ROOT/n).rglob('*')) or (ROOT/n).is_symlink():
                p.error('Unexpected symlink in '+n)
            shutil.copytree(ROOT/n,stage/n,ignore=ignored)
        for n in FILES:
            if (ROOT/n).is_symlink(): p.error('Unexpected symlink: '+n)
            shutil.copy2(ROOT/n,stage/n)
        if args.check_only:
            print('PASS: source and allowlisted Docker staging; no runtime tests executed.')
            return 0
        if not shutil.which('docker'):
            p.error('Docker Desktop (Linux containers) or Docker Engine is required; alternatively use the supplied GitHub workflow.')
        revision=subprocess.run(['git','-C',str(ROOT),'rev-parse','HEAD'],capture_output=True,text=True) if shutil.which('git') else None
        sha=revision.stdout.strip() if revision and revision.returncode==0 else None
        dirty=subprocess.run(['git','-C',str(ROOT),'status','--porcelain'],capture_output=True,text=True) if sha else None
        metadata={'source_commit':sha,'source_dirty':bool(dirty.stdout.strip()) if dirty and dirty.returncode==0 else None,'model':args.model,'started_utc':dt.datetime.now(dt.timezone.utc).isoformat(),'network_during_tests':'none','hardware_passthrough':False,'scope':'software only; physical hardware and live API not tested'}
        (out/'run.json').write_text(json.dumps(metadata,indent=2),encoding='utf-8')
        image='stickerbox-virtual-acceptance:'+args.model
        code=run(['docker','build','--build-arg','WHISPER_MODEL_VARIANT='+args.model,'-t',image,'-f',str(stage/'virtual-test/Dockerfile'),str(stage)],out/'docker-build.log')
        if not code:
            code=run(['docker','run','--rm','--network','none','--shm-size','1g','--mount',f'type=bind,source={out},target=/results',image],out/'run.log')
        metadata['exit_code']=code
        (out/'run.json').write_text(json.dumps(metadata,indent=2),encoding='utf-8')
        print('Evidence:',out,flush=True)
        return code

if __name__=='__main__': sys.exit(main())
