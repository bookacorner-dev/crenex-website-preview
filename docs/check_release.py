#!/usr/bin/env python3
"""Offline launch gate; Python standard library. Run: python3 docs/check_release.py.

seo-migration-baseline.json records production commit 741c769 and the launch contract.
Never refresh hashes just to make this gate pass. For a reviewed, intentional future
article/asset edit, update only its affected regions()/digest() values, record the
reason in baseline intentional_updates, and review the content diff in the same PR.
Runtime form/consent behaviour is checked separately by check_demo_measurement.cjs.
"""
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://crenex.io'


def require(ok, message):
    if not ok:
        raise AssertionError(message)


def digest(value):
    return hashlib.sha256(value.encode() if isinstance(value, str) else value).hexdigest()


class Tags(HTMLParser):
    VOID = frozenset('area base br col embed hr img input link meta param source track wbr'.split())

    def __init__(self, text):
        super().__init__()
        self.tags, self.ancestors, self.stack = [], [], []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
        self.ancestors.append(tuple(self.stack))
        if tag not in self.VOID:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag in self.stack:
            index = len(self.stack) - 1 - self.stack[::-1].index(tag)
            del self.stack[index:]

    def get(self, tag, within=None):
        return [attrs for (name, attrs), parents in zip(self.tags, self.ancestors)
                if name == tag and (within is None or within in parents)]


def regions(text):
    head = re.search(r'<head\b[^>]*>.*?</head>', text, re.S).group()
    meta = re.findall(r'<title\b[^>]*>.*?</title>|<meta\b[^>]*>|<link\b(?=[^>]*rel=["\']canonical["\'])[^>]*>', head, re.S)
    schema = re.findall(r'<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>.*?</script>', text, re.S)
    return {'main': digest(re.search(r'<main\b[^>]*>.*?</main>', text, re.S).group()),
            'metadata': digest('\n'.join(meta)), 'jsonld': digest('\n'.join(schema))}


def local(url):
    parts = urlsplit(url)
    require(not parts.netloc or parts.netloc == 'crenex.io', 'Expected local asset: ' + url)
    return ROOT / (parts.path.lstrip('/') or 'index.html')


def redirects(text):
    """Expand only the finite alias syntax in this site's Apache rules; no SPA fallback."""
    mappings, origins = {}, 0
    lines = [line.strip() for line in text.splitlines() if line.strip() and not line.lstrip().startswith('#')]
    require(lines.count('RewriteEngine On') == 1, 'Apache RewriteEngine must be enabled once')
    require(not any(re.match(r'^(Redirect(?:Match)?|FallbackResource)\b', line, re.I) for line in lines), 'Unreviewed redirect/fallback directive')
    for i, line in enumerate(lines):
        if not re.match(r'^RewriteRule\s', line, re.I):
            continue
        _, pattern, target, flags = line.split()
        require(set(flags.strip('[]').split(',')) == {'R=301', 'L'}, 'Only explicit permanent redirects are allowed')
        if (pattern, target) == ('^', ORIGIN + '%{REQUEST_URI}'):
            require(lines[i-2:i] == ['RewriteCond %{HTTP_HOST} ^www\\.crenex\\.io$ [NC,OR]', 'RewriteCond %{HTTPS} off'], 'Origin redirect conditions changed')
            origins += 1
            continue
        if pattern == r'^index\.html$':
            require(lines[i-1] == r'RewriteCond %{THE_REQUEST} \s/+index\.html[?\s] [NC]', 'index.html redirect must guard internal resolution')
        else:
            require(not re.match(r'^RewriteCond\s', lines[i-1], re.I), 'Unexpected condition on a preserved redirect')
        require(pattern.startswith('^') and pattern.endswith('$'), 'Unbounded rewrite: ' + pattern)
        require(not re.search(r'(?<!\\)\.', pattern), 'Wildcard rewrite: ' + pattern)
        body = pattern[1:-1].removesuffix('/?')
        group = re.search(r'\(([^()]*)\)', body)
        aliases = [body[:group.start()] + part + body[group.end():] for part in group[1].split('|')] if group else [body]
        for alias in aliases:
            alias = alias.replace(r'\.', '.')
            require(re.fullmatch(r'[a-z0-9./-]+', alias), 'Broad/unsupported rewrite pattern: ' + pattern)
            match = re.fullmatch(pattern, alias)
            require(match is not None, 'Invalid finite rewrite: ' + pattern)
            result = re.sub(r'\$(\d+)', lambda m: match[int(m[1])], target)
            require(result.startswith(ORIGIN + '/'), 'Noncanonical redirect destination')
            require('/' + alias not in mappings, 'Duplicate redirect source')
            mappings['/' + alias] = result[len(ORIGIN):]
            if pattern.endswith('/?$'):
                require(re.fullmatch(pattern, alias + '/'), 'Trailing-slash alias missing')
    require(origins == 1 and [line for line in lines if re.match(r'^ErrorDocument\s+404\b', line, re.I)] == ['ErrorDocument 404 /404.html'], 'Origin redirect and real custom 404 must be retained once')
    return mappings


def check():
    baseline = json.loads((ROOT / 'docs/seo-migration-baseline.json').read_text())
    urls = {node.text for node in ET.parse(ROOT / 'sitemap.xml').findall('.//{*}loc')}
    require(len(baseline['canonical_urls']) == 20 and set(baseline['canonical_urls']) <= urls, 'A production canonical URL was removed')
    for path, hashes in baseline['blog_regions'].items():
        require(regions((ROOT / path).read_bytes().decode()) == hashes, path + ': preserved blog content/SEO changed')
    require(len(baseline['blog_regions']) == 7, 'Expected six articles and blog index')
    for path, sha in {**baseline['blog_images'], **baseline['runtime_assets']}.items():
        require(digest((ROOT / path).read_bytes()) == sha, path + ': protected asset changed')
    for url in urls:
        page = Tags(local(url).read_text())
        require([a.get('href') for a in page.get('link') if a.get('rel') == 'canonical'] == [url], url + ': canonical changed')
        require(not any('noindex' in a.get('content', '').lower() for a in page.get('meta') if a.get('name') == 'robots'), url + ': noindex')
        for tag, attr, expected in [('script', 'src', '/assets/js/analytics.js'), ('link', 'href', '/assets/css/measurement.css')]:
            require(sum(urlsplit(a.get(attr, '')).path == expected for a in page.get(tag)) == 1, url + ': missing/duplicate consent asset ' + expected)
    error = Tags((ROOT / '404.html').read_text())
    require(any('noindex' in a.get('content', '') for a in error.get('meta') if a.get('name') == 'robots'), '404 must be noindex')
    require(not any(a.get('rel') == 'canonical' for a in error.get('link')), '404 must not canonicalize to another page')
    demo = Tags((ROOT / 'demo.html').read_text())
    forms = demo.get('form'); require(len(forms) == 1, 'Demo must have one commercial form')
    form = forms[0]
    require(form.get('action') == baseline['demo_action'] and form.get('method', '').upper() == 'POST'
            and local(baseline['demo_action']).is_file(), 'Demo must POST to the deployed Crenex handler')
    require(form.get('id') == 'demo-form' and 'data-demo-form' in form and 'onsubmit' not in form, 'Production form hook changed')
    fields = {a.get('name'): a for tag in ('input', 'select', 'textarea') for a in demo.get(tag, within='form')}
    require(all('required' in fields.get(n, {}) for n in ('name', 'company', 'email', 'operation')), 'Required enquiry fields missing')
    require(fields['email'].get('type') == 'email' and fields['operation'].get('id') == 'demo-operation' and fields['interest'].get('id') == 'demo-interest', 'Demo field types/IDs changed')
    receipt = fields.get('request_id', {})
    require(receipt.get('type') == 'hidden' and not receipt.get('value') and 'disabled' not in receipt,
            'Each JavaScript submission must be able to set its own request ID')
    require('hidden' in fields.get('_honey', {}) and not fields['_honey'].get('value'), 'Empty honeypot missing')
    require(not {'_subject', '_template', '_next', '_captcha'} & fields.keys(), 'Obsolete form provider fields remain')
    apache = (ROOT / '.htaccess').read_text()
    policies = re.findall(r'(?im)^\s*Header\s+always\s+set\s+Content-Security-Policy\s+"([^"\n]+)"\s*$', apache)
    require(len(policies) == 1 and [directive.split() for directive in policies[0].split(';')
            if directive.strip().startswith('form-action ')] == [['form-action', "'self'"]],
            'Demo submissions must stay on the website origin')
    confirmation = next(a for _, a in demo.tags if a.get('id') == 'demo-confirmation')
    require('hidden' in confirmation and confirmation.get('role') == 'status', 'Confirmation must start hidden')
    require(any('form-status' in a.get('class', '').split() and a.get('aria-live') == 'polite' for _, a in demo.tags), 'Accessible form status missing')
    require(sum(urlsplit(a.get('src', '')).path == '/assets/js/demo-form.js' for a in demo.get('script')) == 1, 'Production form handler missing/duplicated')
    app = (ROOT / 'static/app.js').read_text()
    require('demo-confirmation' not in app and not re.search(r'(?:matches|closest)\([^)]*\.demo-form', app), 'Shared app must not intercept commercial submission or fake success')
    for path, expected in baseline['videos'].items():
        page = Tags((ROOT / path).read_text())
        require(len(page.get('video')) == 1 and 'controls' in page.get('video')[0], path + ': video controls missing')
        require([a.get('src') for a in page.get('source', within='video')] == [expected['source']], path + ': wrong video source')
        tracks = page.get('track', within='video')
        require(len(tracks) == 1 and tracks[0].get('src') == expected['captions'] and tracks[0].get('srclang') == 'en' and tracks[0].get('kind') == 'captions', path + ': captions missing/wrong')
        with local(expected['source']).open('rb') as video:
            require(b'ftyp' in video.read(32), path + ': source is not an MP4 payload')
        captions = local(expected['captions']).read_text(encoding='utf-8-sig')
        require(captions.startswith('WEBVTT') and re.search(r'\d{2}:\d{2}:\d{2}\.\d{3}\s+-->', captions), path + ': invalid/empty WEBVTT')
    require(len(baseline['videos']) == 6 and len({v['source'] for v in baseline['videos'].values()}) == 6, 'Expected six distinct approved videos')
    require(not Tags((ROOT / 'ai-agent.html').read_text()).get('video'), 'AI must not reuse the generic home video')
    mapping = json.loads((ROOT / 'docs/seo-redirects.json').read_text())
    require(mapping == baseline['redirects'] and len(mapping) == 50, 'Reviewed redirect inventory changed')
    require(redirects(apache) == mapping, 'Apache rules do not implement exactly the 50 mappings')
    print(f'PASS: 20 preserved URLs, 6 articles + index, {len(baseline["blog_images"])} unchanged blog images, '
          f'{len(urls)} consent integrations, real demo POST, 6 captioned videos, 50 finite redirects and 404.')


if __name__ == '__main__':
    check()
