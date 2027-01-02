# Changelog

What changed in each [release](https://github.com/mitarthpathak/Doxentra/releases). Versions
follow [semantic versioning](https://semver.org/). Add new changes under an `## Unreleased`
heading; [releasing.md](docs/releasing.md) explains the rest.

## Unreleased

- Amounts written with the minus sign after the currency, such as `₹ -1,250.50`, now stay negative instead of turning into a positive charge.
- Flag impossible month-first dates such as February 29, 2023 in document review.

## 1.0.0

The first formal release.

- Reads PDFs, scans and photos: document type, fields, tables and a summary, each value with a confidence score and its place on the page.
- Checks Aadhaar, PAN and GSTIN numbers, GST and marksheet arithmetic, dates and missing fields.
- Compares documents, finds duplicate invoice numbers, and shows changes between versions.
- Review with an audit trail, insights and deadlines, and packets checked against a circular.
- Search and questions with citations, in English and Hindi.
- Concept maps and quizzes.
- High-Privacy Mode, which reads and masks documents without cloud AI, a database or cloud storage.
- Accounts, guest workspaces, data export and deletion.
- A phone layout that can be installed on the home screen.

Known limits: accuracy has been measured on the invented documents in `samples/`, not on a large
set of real ones. Check important values yourself. Local OCR reads English only.
