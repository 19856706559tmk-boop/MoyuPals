"""Install optional native CPU translation dependencies in this checkout only."""
import hashlib
import os
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
URL = 'https://argos-net.com/v1/translate-en_zh-1_9.argosmodel'
SHA256 = '433e7c4f034d87fbe2353161e05f18646d7999452f801a4e1f0378522b9850ab'
MODEL_SHA256 = '1a039114d9456b6528fabb65b455b6f156319634a0f984b1f6018f7737d67598'
FILES = ('README.md', 'metadata.json', 'sentencepiece.model', 'model/config.json',
         'model/model.bin', 'model/shared_vocabulary.json')


def digest(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def install_model():
    root = ROOT / 'en-zh'
    if all((root / name).is_file() for name in FILES) and digest(root / 'model/model.bin') == MODEL_SHA256:
        return
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        if len(sys.argv) == 2:
            package = Path(sys.argv[1])
        else:
            package = Path(tmp) / 'translation.zip'
            with urllib.request.urlopen(URL, timeout=90) as remote, package.open('wb') as out:
                while chunk := remote.read(1024 * 256):
                    out.write(chunk)
        if digest(package) != SHA256:
            raise RuntimeError('Unexpected language package checksum')
        with zipfile.ZipFile(package) as model:
            for name in FILES:
                target = root / name
                target.parent.mkdir(parents=True, exist_ok=True)
                temp = Path(tmp) / target.name
                temp.write_bytes(model.read('translate-en_zh-1_9/' + name))
                os.replace(temp, target)


def main():
    if sys.version_info < (3, 11):
        raise SystemExit('Python 3.11+ x64 required')
    deps = ROOT / 'deps'
    if not all((deps / name).is_dir() for name in ('ctranslate2-4.9.5.dist-info', 'sentencepiece-0.2.3.dist-info')):
        # This CPU-only path uses the prebuilt inference and tokenizer wheels directly.
        subprocess.run([sys.executable, '-m', 'pip', 'install', '--target', str(deps),
                        '--disable-pip-version-check', '--no-deps', '--no-compile', '--upgrade', '--only-binary=:all:',
                        'ctranslate2==4.9.5', 'sentencepiece==0.2.3'], check=True)
    install_model()


if __name__ == '__main__':
    main()
