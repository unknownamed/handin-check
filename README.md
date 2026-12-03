# Handin Check

[Open the browser app](https://unknownamed.github.io/handin-check/)

A student can review the right report, then accidentally hand in an older file with the same name. This small, local comparison tool checks file bytes and names before delivery. It works with any mix of individual file types and uses the Web Crypto SHA-256 implementation in the browser. There is no runtime dependency, external font, analytics script, or file-upload service.

## Try it

The built-in example includes a changed report whose size stays the same, notes with a new name, a missing poster, a new map and unchanged slides. Replace the example by selecting the files you reviewed, then select the files you intend to submit. Save a reference receipt if you want to compare again later. Opening a receipt restores only the reference fingerprints. The candidate files still come from your own device.

Receipts contain filenames, byte lengths and SHA-256 fingerprints. Keep them private when the filenames reveal private information. There is no external timestamp, signature or claim that the files reached a school. The app compares archives as individual files. Two files sharing the same bytes cannot reveal which physical copy was renamed, so repeated-byte pairings are deterministic and labelled as matching content under a different name.

## Validation

The “Differences only” control filters the on-screen list. “Download comparison” exports every comparison row, including unchanged files and both sets of fingerprints. The JSON marks whether it came from the example. A failed replacement retains the last valid selection. Files, receipts and comparisons remain local to the current page until you choose to download them. Clear files resets the session. Byte counts remain visible at mobile widths.

Run `node --test test.js` with a modern Node.js version. Ten unit tests cover fixed SHA-256 vectors, zero-byte files, Unicode names, repeated content, swaps, equal-size edits, malformed receipts and size limits. For the browser interface, serve this directory on localhost with `python -m http.server`. The optional Playwright script `browser_check.py` opens a temporary local server, exercises the browser’s real file selection and receipt download, imports the saved receipt, confirms all expected comparison rows, rejects malformed JSON and checks a phone-width layout. It also checks that the app makes no external network requests during that test. Set `HANDIN_BROWSER` to an installed Chromium binary, or install Playwright's Chromium browser.

![Example comparison](images/example.png)

## Development and credit

Prepared for Daegyeom Hwang’s LaunchPad Hacks entry during the event. The use case comes from checking exact files across repeated submission and revision workflows. OpenAI Codex designed and implemented this new app, generated the synthetic example files and tests, and prepared these screenshots and documentation. The applicant's real files and their names were never used as public demo data. The demo runs on GitHub Pages.
