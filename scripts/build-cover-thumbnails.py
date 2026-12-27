#!/usr/bin/env python3
"""Optional maintenance: reproduce catalogue thumbnails and the fallback favicon from local artwork.

Requires Pillow. The standard Node page builder still works without it, and falls back
to the full poster if it changes or has no generated thumbnail.
"""
from hashlib import sha256
from pathlib import Path
import json
import subprocess
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
JS = """const fs=require('node:fs');const vm=require('node:vm');
const shows=vm.runInNewContext(['library.js','site-pages.js'].map(file=>fs.readFileSync(file,'utf8')).join('\\n')+'\\nallShows');
console.log(JSON.stringify(shows.map(({id,poster})=>({id,poster}))));"""
shows = json.loads(subprocess.check_output(['node', '-e', JS], cwd=ROOT, text=True))
target = ROOT / 'assets' / 'covers'
target.mkdir(exist_ok=True)
manifest = {}
for show in shows:
  source = ROOT / show['poster'].split('?')[0]
  with Image.open(source) as original:
    icc = original.info.get('icc_profile')
    poster = ImageOps.exif_transpose(original).convert('RGB')
    variants = []
    for width in sorted({min(w, poster.width) for w in (320, 640)}):
      height = round(poster.height * width / poster.width)
      output = target / f"{show['id']}-{width}.webp"
      thumbnail = poster.resize((width, height), Image.Resampling.LANCZOS)
      options = {'icc_profile': icc} if icc else {}
      thumbnail.save(output, 'WEBP', quality=88, method=6, **options)
      variants.append({'path': output.relative_to(ROOT).as_posix(), 'width': width})
    manifest[show['id']] = {'source': show['poster'], 'sha256': sha256(source.read_bytes()).hexdigest(), 'sourceWidth': poster.width, 'variants': variants}
(target / 'manifest.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n')
with Image.open(ROOT / 'assets' / 'konfoly-icon.png') as icon:
  icon.save(ROOT / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48), (96, 96)])
print(f'Готовы миниатюры {len(manifest)} сериалов и favicon.ico.')
