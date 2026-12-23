# Third-party notices

Cinder source modifications are licensed under GPL-3.0-only; the repository's root [`LICENSE`](LICENSE) contains that notice and license text. Components keep their own terms. In particular, the checked-in [`vm/LICENSE`](vm/LICENSE) is MPL-2.0 and is separate from the root Cinder license.

This file records selected first-party TurboWarp repositories and direct TurboWarp npm dependencies found in `package-lock.json`. It is an attribution sample, not a complete inventory of the roughly 1,100 locked packages. The lockfile is the authoritative pinned dependency inventory; license terms vary by component.

## TurboWarp Scratch repositories pinned in the lockfile

| Component | Locked version | Git commit | License metadata |
|---|---:|---|---|
| `scratch-vm` | `2.1.46` | `f1e3b344fcbefa1fec65841eeb996ac249a06e3e` | MPL-2.0 |
| `scratch-parser` | `0.0.0-development` | `25881142869a4a21b183a7955cae4ddde734b8e6` | MPL-2.0 |
| `scratch-render` | `0.1.0` | `5b4834d069f240ae8e10ae5488f0eb00722f05e8` | MPL-2.0 |
| `scratch-blocks` | `0.1.0` | `906d9f2fae4db7d85b9ad93dae12b927ec80fdbc` | GPL-3.0 |
| `scratch-paint` | `2.1.61` | `260f4d6559d12f7578ae79359ded317c181e115a` | GPL-3.0 |
| `scratch-audio` | `0.1.0` | `d6cfda64016be1ddb16576b6dbdfcb1faa1f0d7e` | BSD-3-Clause |

The package versions, repository URLs, and commit IDs above are from `package-lock.json`. License identifiers match the locked package metadata and the corresponding installed package manifests. The installed `scratch-vm/addons` tree had no separate `LICENSE` or `COPYING` file.

## Direct TurboWarp npm packages

| Package | Locked version | License metadata and notice |
|---|---:|---|
| `@turbowarp/firmware` | `1.0.0` | Not specified in its package metadata; obtain written permission or determine upstream terms before redistribution. |
| `@turbowarp/jszip` | `4.0.0` | `(MIT OR GPL-3.0-or-later)`. The package permits either license; see the package's full dual-license text in [`jszip-license.markdown`](static/licenses/jszip-license.markdown). |
| `@turbowarp/nanolog` | `1.0.1` | MIT; see [`mit.txt`](static/licenses/mit.txt). |
| `@turbowarp/scratch-l10n` | `3.1001.202405101234` | BSD-3-Clause; see [`bsd-3-clause.txt`](static/licenses/bsd-3-clause.txt). |
| `@turbowarp/scratch-render-fonts` | `1.0.0` | Apache-2.0 AND OFL-1.1; see [`apache-2.0.txt`](static/licenses/apache-2.0.txt) and [`ofl-1.1.txt`](static/licenses/ofl-1.1.txt). |
| `@turbowarp/scratch-storage` | `3.0.0` | BSD-3-Clause; see [`bsd-3-clause.txt`](static/licenses/bsd-3-clause.txt). |
| `@turbowarp/scratch-svg-renderer` | `2.0.0` | MPL-2.0; see [`mpl-2.0.txt`](static/licenses/mpl-2.0.txt). |
| `@turbowarp/startaudiocontext` | `1.0.0` | MIT; see [`mit.txt`](static/licenses/mit.txt). |

No license file was present in the installed `@turbowarp/firmware@1.0.0` package, and its package metadata has no license field. Do not treat it as GPL-licensed by assumption. Resolve its terms before redistributing that package or any firmware content from it.

## License text copies

[`static/licenses/`](static/licenses.html) contains copies of license texts read from the corresponding installed package sources: GPL-3.0 from `scratch-paint`, MPL-2.0 from `scratch-vm`, BSD-3-Clause from `scratch-audio`, MIT from `@turbowarp/nanolog`, Apache-2.0 and OFL-1.1 from `@turbowarp/scratch-render-fonts`, and the complete dual-license text from `@turbowarp/jszip`. The same MPL-2.0 and BSD-3-Clause texts also appear in the corresponding packages listed above.

## Project assets and attribution

The project README identifies `static/favicon.svg` and `src/lib/default-project/cinder-ember.svg` as Cinder-authored. This notice does not attribute other artwork to Cinder.

`@turbowarp/scratch-render-fonts` is a confirmed font package and carries both Apache-2.0 and OFL-1.1 notices. Package metadata alone does not identify the provenance of project-level reused fonts, photographs, datasets, or legacy or seed artwork. Any such third-party assets included in a distribution should be listed individually with creator, source, and applicable license or permission; this package inventory does not claim those assets are Cinder-authored or establish their terms.

## Contact

For attribution or license corrections, open an issue in the [Cinder repository](https://github.com/Megiddo-Cmd/Cinder/issues).