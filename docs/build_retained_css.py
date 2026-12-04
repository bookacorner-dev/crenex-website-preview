#!/usr/bin/env python3
"""Refresh the CSS subset for pages retained from the previous marketing site.

Install the authoring dependencies with --require-hashes --only-binary=:all:
  python3 -m pip install --require-hashes --only-binary=:all: -r docs/requirements-retained-css.txt
Run without arguments to check or with --write to refresh the checked-in sheet.
The original styles.css is the source and remains available at its public URL.
"""
import argparse
import hashlib
from html.parser import HTMLParser
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

import tinycss2 as css

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'assets/css/styles.css'
OUTPUT = ROOT / 'assets/css/retained-layout.css'
ASSET_PATH = '/' + OUTPUT.relative_to(ROOT).as_posix()
HEADER = '/* Shared layout of the public pages retained from the previous website. */\n'


def public_files():
    for directory, children, files in os.walk(ROOT):
        children[:] = [name for name in children if not name.startswith('.') and name not in {'docs', 'node_modules', '_bundle', '__pycache__'}]
        for name in files:
            path = Path(directory) / name
            if path.suffix.lower() in {'.html', '.js', '.svg', '.json'}:
                yield path


def public_words(paths):
    """Keep every identifier seen anywhere in markup, script, SVG or public data."""
    words = set()
    for path in paths:
        words.update(re.findall(r'[\w-]+', path.read_text(encoding='utf-8')))
    return words


def unused_selector_list(tokens, words):
    """Every comma alternative must begin with a literal positive class selector."""
    alternatives = [[]]
    for token in tokens:
        if token.type == 'literal' and token.value == ',':
            alternatives.append([])
        elif token.type not in {'whitespace', 'comment'}:
            alternatives[-1].append(token)
    for selector in alternatives:
        if len(selector) < 2 or selector[0].type != 'literal' or selector[0].value != '.':
            return False
        name = selector[1]
        if name.type != 'ident' or not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_-]*', name.value) or name.value in words:
            return False
    return True


def prune(rules, words):
    """Keep all declarations and conditional contexts, including unknown at-rules."""
    output = []
    pending_space = ''
    for rule in rules:
        if rule.type == 'whitespace':
            pending_space += rule.value
            continue
        if rule.type == 'qualified-rule' and unused_selector_list(rule.prelude, words):
            continue
        if rule.type == 'at-rule' and rule.lower_at_keyword == 'media' and rule.content is not None:
            nested = prune(css.parse_rule_list(rule.content), words)
            if not nested.strip():
                continue
            rule.content = css.parse_component_value_list(nested)
        if pending_space:
            pending_space = re.sub(r'[ \t]+(?=\n)', '', pending_space)
            output.append(re.sub(r'\n[ \t]*\n(?:[ \t]*\n)+', '\n\n', pending_space))
            pending_space = ''
        output.append(css.serialize([rule]))
    return ''.join(output)


class LayoutLinks(HTMLParser):
    """Locate only stylesheet links that already opt into the retained layout."""
    def __init__(self, html, url):
        super().__init__()
        self.url = url
        self.edits = []
        self.count = 0
        self.lines = [0] + [match.end() for match in re.finditer('\n', html)]
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        href = attrs.get('href') or ''
        if tag != 'link' or 'stylesheet' not in (attrs.get('rel') or '').lower().split():
            return
        if not href.startswith(ASSET_PATH) or urlsplit(href).path != ASSET_PATH:
            return
        self.count += 1
        if href == self.url:
            return
        raw = self.get_starttag_text()
        # Limit the edit to the href value. Preserve quotes, spacing and newlines.
        value_pattern = r"(?i:\shref\s*=\s*)(['\"]?)(" + re.escape(href) + r")\1(?=[\s/>])"
        matches = list(re.finditer(value_pattern, raw))
        if len(matches) != 1:
            raise ValueError(f'Cannot locate the stylesheet href unambiguously in {raw!r}')
        line, column = self.getpos()
        offset = self.lines[line - 1] + column
        start, end = matches[0].span(2)
        self.edits.append((offset + start, offset + end))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    source = css.parse_stylesheet(SOURCE.read_text(encoding='utf-8'))
    paths = list(public_files())
    result = HEADER + prune(source, public_words(paths)).strip() + '\n'
    data = result.encode('utf-8')
    url = f'{ASSET_PATH}?v={hashlib.sha256(data).hexdigest()[:12]}'
    changed = []
    references = 0
    for path in sorted(p for p in paths if p.suffix.lower() == '.html'):
        html = path.read_bytes().decode('utf-8')
        links = LayoutLinks(html, url)
        references += links.count
        if links.edits:
            changed.append(path.relative_to(ROOT).as_posix())
            if args.write:
                for start, end in reversed(links.edits):
                    html = html[:start] + url + html[end:]
                path.write_bytes(html.encode('utf-8'))
    if args.write:
        OUTPUT.write_bytes(data)
        print(f'Updated {OUTPUT.relative_to(ROOT)} and {len(changed)} HTML files ({references} stylesheet references).')
    elif not OUTPUT.is_file() or OUTPUT.read_bytes() != data or changed:
        details = ', '.join(changed) or 'stylesheet bytes'
        raise SystemExit(f'Retained layout needs regeneration ({details}). Run docs/build_retained_css.py --write and review the diff.')
    else:
        print(f'PASS: retained layout and all {references} stylesheet fingerprints match ({url}).')


if __name__ == '__main__':
    main()
