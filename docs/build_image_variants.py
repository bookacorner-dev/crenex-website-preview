#!/usr/bin/env python3
"""Reproduce public-web image variants (development dependency: Pillow).

Original assets are never overwritten. --check verifies the committed variants,
including exact RGBA preservation for logos and a bounded error for the adaptive
photographs. This is not a browser or a claim about Core Web Vitals.
"""
import argparse
from hashlib import sha256
import io
import json
import math
from pathlib import Path
from PIL import Image, ImageChops, ImageStat, features

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'assets/optimized'
LOGOS = (
    '758cbd5b71e6ba182586', '89c28c0d6b9e5c6b5fe5',
    '8fd1785fc3a97781b6d7', 'd42582b5923b9db69a1f',
    'd564af71006671088bc3', 'd7028b56d249bef3b17a',
)
SCENES = ('sl', 'dc', 'gp', 'cw', 'ma')


def digest(data):
    return sha256(data).hexdigest()


def verify_pixels(target, data, mode):
    with Image.open(io.BytesIO(data)) as decoded:
        decoded = decoded.convert(target.mode)
        if decoded.size != target.size:
            raise AssertionError('Variant dimensions changed')
        if mode == 'lossless':
            if decoded.tobytes() != target.tobytes():
                raise AssertionError('Lossless logo pixels changed')
            return {'pixel_equivalence': 'exact-original-RGBA'}
        diff = ImageChops.difference(target, decoded)
        stat = ImageStat.Stat(diff)
        mse = sum(value * value for value in stat.rms) / len(stat.rms)
        psnr = 20 * math.log10(255) - 10 * math.log10(mse)
        # A guard against accidental low-quality output, not proof of visual
        # equivalence. The reviewed photos retain the whole original frame.
        mae = sum(stat.mean) / len(stat.mean)
        comparison = 'Lanczos-resampled original, no crop'
        if mode == 'native-photograph':
            comparison = 'Original decoded RGB, full frame at native dimensions'
            if psnr < 40 or mae > 1.8:
                raise AssertionError(f'Native AVIF exceeds reviewed error: PSNR {psnr}, MAE {mae}')
        elif psnr < 39.8:
            raise AssertionError(f'Adaptive image PSNR below reviewed floor: {psnr}')
        return {'comparison': comparison,
                'psnr_db': psnr,
                'mean_absolute_error_0_255': mae,
                'max_absolute_error_0_255': max(v[1] for v in stat.extrema)}


def build(check=False):
    rows = []
    specs = [(f'assets/{name}.png', f'{name}-lossless.webp', 'lossless') for name in LOGOS]
    specs += [(f'assets/scene-{name}.jpg', f'scene-{name}-960.webp', 'adaptive-photograph') for name in SCENES]
    specs += [(f'assets/scene-{name}.jpg', None, 'native-photograph') for name in SCENES]
    manifest_path = ROOT / 'docs/image-delivery-manifest.json'
    if check:
        manifest = json.loads(manifest_path.read_text())
        native_names = {r['source']: Path(r['variant']).name for r in manifest['images']
                        if r['mode'] == 'native-photograph'}
    else:
        DEST.mkdir(exist_ok=True)
    for source_name, dest_name, mode in specs:
        source = ROOT / source_name
        original_bytes = source.read_bytes()
        with Image.open(source) as original:
            original.load()
            target = (original.resize((960, 543), Image.Resampling.LANCZOS)
                      if mode == 'adaptive-photograph' else original)
            if check:
                dest = DEST / (dest_name or native_names[source_name])
                data = dest.read_bytes()
            else:
                buffer = io.BytesIO()
                if mode == 'native-photograph':
                    target.save(buffer, format='AVIF', codec='aom', quality=75, speed=6,
                                subsampling='4:2:0', max_threads=1)
                else:
                    target.save(buffer, format='WEBP', method=6,
                                **({'lossless': True, 'exact': True} if mode == 'lossless' else {'quality': 95}))
                data = buffer.getvalue()
                dest = DEST / (dest_name or f'{source.stem}-{digest(data)[:16]}.avif')
            if len(data) >= len(original_bytes):
                raise AssertionError(f'Variant is not smaller: {dest.name}')
            if mode == 'native-photograph' and dest.name != f'{source.stem}-{digest(data)[:16]}.avif':
                raise AssertionError(f'AVIF filename does not match its content: {dest.name}')
            row = {'source': source_name, 'variant': dest.relative_to(ROOT).as_posix(),
                   'source_sha256': digest(original_bytes), 'variant_sha256': digest(data),
                   'source_bytes': len(original_bytes), 'variant_bytes': len(data),
                   'source_dimensions': list(original.size), 'variant_dimensions': list(target.size),
                   'mode': mode}
            row.update(verify_pixels(target, data, mode))
            if not check:
                dest.write_bytes(data)
            rows.append(row)
    if check:
        if rows != manifest['images']:
            raise AssertionError('Committed image delivery manifest differs')
    else:
        manifest = {'source_commit': 'fa8cae0118ee9009380da15e1151cf8e83f6c419',
                    'webp_encoder': features.version('webp'),
                    'libavif': features.version('avif'), 'images': rows}
        manifest_path.write_text(json.dumps(manifest, indent=2) + '\n')
    for mode in ('lossless', 'adaptive-photograph', 'native-photograph'):
        group = [r for r in rows if r['mode'] == mode]
        before = sum(r['source_bytes'] for r in group)
        after = sum(r['variant_bytes'] for r in group)
        print(f'{mode}: {len(group)} variants, {before} -> {after} bytes, saved {before - after} ({1 - after / before:.1%})')
    print('PASS: original source hashes, variant hashes, dimensions and pixel checks')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    build(parser.parse_args().check)
