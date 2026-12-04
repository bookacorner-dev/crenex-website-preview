"""Check image source selection and the video preservation contract."""
import json
import unittest
from check_release import ROOT, Tags


class VideoSourceScopeTests(unittest.TestCase):
    def test_picture_source_does_not_replace_or_duplicate_video_source(self):
        page = Tags('''<main><picture><source type="image/webp" srcset="/photo.webp">
            <img src="/photo.jpg"></picture><video controls>
            <source type="video/mp4" src="/approved.mp4">
            <track kind="captions" src="/approved.vtt"></video></main>''')
        self.assertEqual([x.get('src') for x in page.get('source', within='video')], ['/approved.mp4'])
        self.assertEqual([x.get('src') for x in page.get('track', within='video')], ['/approved.vtt'])
        self.assertEqual(len(page.get('source')), 2)

    def test_sources_and_captions_outside_video_cannot_satisfy_video_contract(self):
        page = Tags('''<source src="/approved.mp4"><track src="/approved.vtt">
            <video controls></video><picture><source srcset="/photo.webp">
            <img src="/photo.jpg"></picture>''')
        self.assertEqual(page.get('source', within='video'), [])
        self.assertEqual(page.get('track', within='video'), [])

    def test_extra_video_source_still_breaks_single_approved_source_contract(self):
        page = Tags('''<picture><source srcset="/photo.webp"><img src="/photo.jpg"></picture>
            <video controls><source src="/approved.mp4"><source src="/unexpected.webm">
            <track src="/approved.vtt"></video>''')
        sources = [x.get('src') for x in page.get('source', within='video')]
        self.assertEqual(sources, ['/approved.mp4', '/unexpected.webm'])
        self.assertNotEqual(sources, ['/approved.mp4'])


class HomePictureTests(unittest.TestCase):
    def test_home_prefers_bounded_webp_then_full_frame_avif_then_jpeg(self):
        manifest = json.loads((ROOT / 'docs/image-delivery-manifest.json').read_text())
        native = {'/' + row['source']: '/' + row['variant'] for row in manifest['images']
                  if row['mode'] == 'native-photograph'}
        adaptive = {'/' + row['source']: '/' + row['variant'] for row in manifest['images']
                    if row['mode'] == 'adaptive-photograph'}
        page = Tags((ROOT / 'index.html').read_text())
        pictures = []
        for (tag, attrs), parents in zip(page.tags, page.ancestors):
            if tag == 'picture':
                pictures.append([])
            elif parents[-1:] == ('picture',) and tag in ('source', 'img'):
                pictures[-1].append((tag, attrs))
        inspected = []
        for children in pictures:
            if not any(tag == 'img' and 'strip-img' in attrs.get('class', '').split()
                       for tag, attrs in children):
                continue
            self.assertEqual([tag for tag, _ in children], ['source', 'source', 'img'])
            webp, avif, image = (attrs for _, attrs in children)
            original = image['src']
            self.assertEqual(webp['type'], 'image/webp')
            self.assertIn('(max-resolution: 1dppx)', webp['media'])
            self.assertEqual(webp['srcset'], adaptive[original])
            self.assertEqual(avif, {'type': 'image/avif', 'srcset': native[original]})
            inspected.append(original)
        self.assertEqual(len(native), 5)
        self.assertCountEqual(inspected, native.keys())


if __name__ == '__main__':
    unittest.main()
