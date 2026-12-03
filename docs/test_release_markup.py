"""Keep video preservation strict when a page also uses responsive pictures."""
import unittest
from check_release import Tags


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


if __name__ == '__main__':
    unittest.main()
