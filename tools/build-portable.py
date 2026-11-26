"""Build from a checksum-verified official Windows Electron archive."""
import argparse
import hashlib
import shutil
import struct
import zipfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
APP_FILES = (
    'index.html', 'package.json', 'server.js', 'desktop.js',
    'desktop-preload.js', 'mini-preload.js', 'mini.html', 'mini.js',
    'setup-import.bat', 'README-桌面版.md', 'LICENSE', 'README.md',
)
PREFIX = 'StudyPlanner-1.0/'


def sha256(path):
    with open(path, 'rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def build(runtime, expected, output):
    # 先检查官方哈希及许可证，再复制运行时。 / Verify the runtime before copying it.
    if sha256(runtime).lower() != expected.lower():
        raise ValueError('Electron SHA-256 mismatch')
    if runtime.resolve() == output.resolve():
        raise ValueError('Output must not overwrite the runtime')
    with zipfile.ZipFile(runtime) as src:
        names = set(src.namelist())
        required = {'electron.exe', 'LICENSE', 'LICENSES.chromium.html', 'resources.pak'}
        if not required <= names:
            raise ValueError('Expected official flat Windows Electron ZIP with license notices')
        h = src.read('electron.exe')[:4096]
        pe = struct.unpack_from('<I', h, 60)[0]
        if h[:2] != b'MZ' or h[pe:pe+4] != b'PE\0\0' or struct.unpack_from('<H', h, pe+4)[0] != 0x8664:
            raise ValueError('Expected Windows x64 executable')
        output.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=3) as out:
            for entry in src.infolist():
                rel = PurePosixPath(entry.filename)
                if entry.is_dir() or rel.is_absolute() or '..' in rel.parts or '\\' in entry.filename or ':' in entry.filename:
                    continue
                if str(rel).startswith('resources/app/') or str(rel) == 'resources/app.asar':
                    continue
                name = 'StudyPlanner.exe' if str(rel) == 'electron.exe' else str(rel)
                with src.open(entry) as inp, out.open(PREFIX + name, 'w') as dest:
                    shutil.copyfileobj(inp, dest)
            for name in APP_FILES:
                out.write(ROOT / name, PREFIX + 'resources/app/' + name)
            for folder in ('src', 'tools', 'examples'):
                for path in sorted((ROOT / folder).rglob('*')):
                    if path.is_file() and '__pycache__' not in path.parts and path.suffix != '.pyc':
                        out.write(path, PREFIX + 'resources/app/' + path.relative_to(ROOT).as_posix())
            out.write(ROOT / 'README-桌面版.md', PREFIX + 'README-桌面版.md')
    with zipfile.ZipFile(output) as result:
        if result.testzip() is not None:
            raise ValueError('Output archive failed CRC verification')
    print(f'{sha256(output)}  {output.name}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('runtime', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--sha256', required=True, help='Expected digest from the official Electron SHASUMS256.txt')
    args = parser.parse_args()
    build(args.runtime, args.sha256, args.output)
