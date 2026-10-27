"""Tests for validate_documentation.py (standard library only).

Run from the mobilityrelay/ folder:

    python3 -m unittest scripts/test_validate_documentation.py -v
"""

from __future__ import annotations

import io
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import validate_documentation as vd  # noqa: E402

README = """# Sample project

[![Badge](https://img.shields.io/badge/x-y-blue)](https://example.com)
See the [guide](docs/Guide%20One.md), the [setup section](docs/Guide%20One.md#set-up-locally)
and [this section](#results-and-evidence). Also [the code](src/) and ![logo](img/logo.svg).
Root-relative: [migration](/supabase/0001.sql). Mail: [us](mailto:team@example.com).

<a href="docs/missing.md">raw HTML link</a>

`[not a link](nowhere.md)` is inline code.

```bash
[also not a link](inside-a-fence.md)
```

[ref]: docs/Guide%20One.md "Reference definition"

## Results and evidence

Broken: [old doc](docs/OLD.md), [bad anchor](docs/Guide%20One.md#no-such-heading),
[escape](../../outside.md).
"""

GUIDE = """# Guide one

## Set up locally

Text.
"""


class ValidateDocumentationTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name).resolve()
        (self.root / ".git").mkdir()
        (self.root / "docs").mkdir()
        (self.root / "src").mkdir()
        (self.root / "img").mkdir()
        (self.root / "supabase").mkdir()
        (self.root / "docs" / "Guide One.md").write_text(GUIDE, encoding="utf-8")
        (self.root / "img" / "logo.svg").write_text("<svg/>", encoding="utf-8")
        (self.root / "supabase" / "0001.sql").write_text("select 1;", encoding="utf-8")
        self.readme = self.root / "README.md"
        self.readme.write_text(README, encoding="utf-8")

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def test_extracts_links_but_not_code(self) -> None:
        targets = [link.target for link in vd.extract_links(self.readme, README)]
        self.assertIn("docs/Guide%20One.md", targets)
        self.assertIn("docs/missing.md", targets)  # HTML href
        self.assertNotIn("nowhere.md", targets)  # inline code
        self.assertNotIn("inside-a-fence.md", targets)  # fenced block

    def test_github_slugs(self) -> None:
        self.assertEqual(vd.github_slug("Results and evidence"), "results-and-evidence")
        self.assertEqual(vd.github_slug("6. How the `matching` algorithm works!"), "6-how-the-matching-algorithm-works")
        self.assertEqual(vd.anchors_in("# A\n# A\n"), {"a", "a-1"})

    def test_reports_exactly_the_broken_links(self) -> None:
        local, external, problems = vd.validate([self.readme], self.root)
        broken = sorted(p.link.target for p in problems)
        self.assertEqual(
            broken,
            ["../../outside.md", "docs/Guide%20One.md#no-such-heading", "docs/OLD.md", "docs/missing.md"],
        )
        self.assertEqual(external, 3)  # badge image, badge link, mailto
        self.assertEqual(local, 11)

    def test_exit_codes(self) -> None:
        with redirect_stdout(io.StringIO()) as out:
            self.assertEqual(vd.main(["--root", str(self.root), str(self.readme)]), 1)
        self.assertIn("file not found: docs/OLD.md", out.getvalue())

        good = self.root / "GOOD.md"
        good.write_text("[guide](docs/Guide%20One.md#set-up-locally)\n", encoding="utf-8")
        with redirect_stdout(io.StringIO()):
            self.assertEqual(vd.main(["--root", str(self.root), str(good)]), 0)
            self.assertEqual(vd.main(["--root", str(self.root), str(self.root / "nope.md")]), 2)


if __name__ == "__main__":
    unittest.main()
