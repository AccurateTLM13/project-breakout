"""Reproducible staging and portable packaging. Only Python stdlib is required."""
import argparse
import hashlib
import json
import shutil
import struct
import tempfile
import urllib.request
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'out'
APP = OUT / 'app'
EXPORT = ROOT / 'public' / 'downloads'
VERSION = '45.7.0'
RUNTIME = f'electron-v{VERSION}-win32-x64.zip'
SHA = '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82'
LIBS = ('react', 'react-dom', 'scheduler', 'three', 'lucide-react', 'tailwindcss',
        '@fontsource/barlow', '@fontsource/barlow-condensed')


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as file:
        for block in iter(lambda: file.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def notices():
    parts = ['Project Breakout / third-party notices\n']
    for lib in LIBS:
        text = (ROOT / 'node_modules' / lib / 'LICENSE').read_text(encoding='utf-8')
        parts.append(f'\n{lib}\n' + text)
    (ROOT / 'THIRD_PARTY.txt').write_text('\n'.join(parts), encoding='utf-8')


def stage():
    if not (ROOT / 'dist' / 'index.html').is_file():
        raise SystemExit('Run npm run build first.')
    notices()
    APP.mkdir(parents=True, exist_ok=True)
    for name in ('main.cjs', 'icon.png'):
        shutil.copyfile(ROOT / 'desktop' / name, APP / name)
    for name in ('index.html', 'mark.svg'):
        shutil.copyfile(ROOT / 'dist' / name, APP / name)
    config = {'name': 'project-breakout', 'productName': 'Project Breakout',
              'version': '1.0.0', 'main': 'main.cjs', 'private': True}
    (APP / 'package.json').write_text(json.dumps(config), encoding='utf-8')
    print('Staged locally:', APP)


def get_runtime():
    cache = Path(tempfile.gettempdir()) / RUNTIME
    if not cache.exists():
        url = f'https://github.com/electron/electron/releases/download/v{VERSION}/{RUNTIME}'
        print('Downloading', url)
        with urllib.request.urlopen(url, timeout=100) as data, cache.open('wb') as f:
            shutil.copyfileobj(data, f)
    if digest(cache) != SHA:
        raise SystemExit(f'Untrusted runtime. Delete {cache} and retry.')
    return cache


def finish(path):
    with ZipFile(path) as result:
        bad = result.testzip()
        if bad:
            raise RuntimeError(f'CRC mismatch in {bad}')
    filehash = digest(path)
    path.with_suffix('.sha256').write_text(f'{filehash}  {path.name}\n', encoding='ascii')
    print(f'{path.name}: {path.stat().st_size:,} bytes, SHA-256 {filehash}')


def windows():
    stage()
    target = EXPORT / 'Breakout-Windows-x64.zip'
    with ZipFile(get_runtime()) as runtime, ZipFile(target, 'w', ZIP_DEFLATED, compresslevel=6) as package:
        rename = {'electron.exe': 'Breakout.exe', 'electron_wer.dll': 'Breakout_wer.dll'}
        for name in runtime.namelist():
            if name.endswith('/') or name == 'resources/default_app.asar':
                continue
            with runtime.open(name) as data, package.open('Breakout/' + rename.get(name, name), 'w') as out:
                shutil.copyfileobj(data, out)
        for path in APP.iterdir():
            package.write(path, 'Breakout/resources/app/' + path.name)
        package.write(ROOT / 'THIRD_PARTY.txt', 'Breakout/THIRD_PARTY.txt')
        package.write(ROOT / 'desktop' / 'START.txt', 'Breakout/START.txt')
    inspect(target)
    finish(target)


def inspect(target):
    with ZipFile(target) as package:
        prefix = 'Breakout/resources/app/'
        metadata = json.loads(package.read(prefix + 'package.json'))
        assert package.read(prefix + metadata['main']) == (ROOT / 'desktop' / 'main.cjs').read_bytes()
        assert package.read(prefix + 'index.html') == (ROOT / 'dist' / 'index.html').read_bytes()
        assert 'Breakout/resources/default_app.asar' not in package.namelist()
        with package.open('Breakout/Breakout.exe') as exe:
            block = exe.read(4096)
            assert block[:2] == b'MZ'
            off, = struct.unpack_from('<I', block, 0x3c)
            assert block[off:off+6] == b'PE\0\0\x64\x86'
        for file in ('Breakout_wer.dll', 'icudtl.dat', 'LICENSE', 'LICENSES.chromium.html', 'locales/en-US.pak'):
            assert 'Breakout/' + file in package.namelist(), file
        print('Validated x86-64 PE, runtime structure and bundled source bytes')


def source():
    notices()
    target = EXPORT / 'Breakout-Source.zip'
    paths = [ROOT / p for p in ('.gitignore', 'index.html', 'JOURNAL.md', 'README.md', 'THIRD_PARTY.txt',
                                'package.json', 'package-lock.json', 'tsconfig.json', 'tsconfig.test.json', 'vite.config.ts', 'public/mark.svg')]
    for directory in ('src', 'tests', 'tools', 'desktop', 'docs', 'reports'):
        paths.extend(p for p in (ROOT / directory).rglob('*') if p.is_file() and '__pycache__' not in p.parts)
    with ZipFile(target, 'w', ZIP_DEFLATED) as output:
        for path in sorted(paths):
            output.write(path, 'Breakout-Source/' + path.relative_to(ROOT).as_posix())
    finish(target)


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('mode', choices=['stage', 'windows', 'source', 'all', 'inspect'])
    mode = cli.parse_args().mode
    EXPORT.mkdir(parents=True, exist_ok=True)
    if mode == 'stage':
        stage()
    if mode in ('windows', 'all'):
        windows()
    if mode in ('source', 'all'):
        source()
    if mode == 'inspect':
        inspect(EXPORT / 'Breakout-Windows-x64.zip')
