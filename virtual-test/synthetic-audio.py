"""Generate synthetic phrases only; no microphone, child audio or cloud TTS."""
import pathlib
import shutil
import subprocess
import sys
import tempfile
import wave

out = pathlib.Path(sys.argv[1]) if len(sys.argv) == 2 else pathlib.Path('/tmp/stickerbox-audio')
out.mkdir(parents=True, exist_ok=True)
voice = shutil.which('espeak-ng') or shutil.which('espeak')
if not voice:
    raise SystemExit('eSpeak is required')
with tempfile.TemporaryDirectory() as temp:
    for locale, lang, phrase in [('en', 'en-us', 'a cat'), ('de', 'de', 'eine Katze')]:
        raw = pathlib.Path(temp) / f'{locale}.wav'
        subprocess.run([voice, '-v', lang, '-s', '135', '-w', str(raw), phrase], check=True)
        wav = out / f'{locale}.wav'
        webm = out / f'{locale}.webm'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-af',
                        'adelay=700,apad', '-t', '6', '-ac', '1', '-ar', '48000',
                        '-c:a', 'pcm_s16le', str(wav)], check=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-c:a', 'libopus',
                        '-b:a', '32k', str(webm)], check=True)
        with wave.open(str(wav)) as w:
            assert (w.getnchannels(), w.getframerate(), w.getsampwidth(), w.getnframes()) == (1, 48000, 2, 288000)
        assert 0 < webm.stat().st_size < 2 * 1024 * 1024
        print(f'Synthetic {locale}: 6 seconds, WAV and WebM/Opus', flush=True)
