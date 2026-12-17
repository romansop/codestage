# Importer

A small sample app for Codestage demos and tests.

## Installation

No installation. The app uses only the Python standard library.

## Usage

```bash
python -m importer sync --dry-run --json
python -m importer status
python -m importer logs
```

### Exit codes

- `0`: success
- `2`: a source file is missing

## Configuration

See `config/importer.yaml`.
