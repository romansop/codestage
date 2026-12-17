"""Command line of the sample importer. Run: python -m importer <command>."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

from . import __version__
from .retry import RetryPolicy

ROOT = Path(__file__).resolve().parent.parent
SOURCES = ROOT / "data" / "sources.json"


def load_sources() -> list[dict]:
    return json.loads(SOURCES.read_text())["sources"]


def cmd_sync(args: argparse.Namespace) -> int:
    if args.source and not (ROOT / args.source).exists():
        print(f"error: source file not found: {args.source}", file=sys.stderr)
        return 2
    plan = [
        {"source": s["name"], "rows": s["rows"], "action": "skip" if s["rows"] == 0 else "import", "retries": 0}
        for s in load_sources()
    ]
    if args.json:
        print(json.dumps(plan, indent=2))
    else:
        for p in plan:
            print(f"{p['action']:>6}  {p['source']:<12} {p['rows']:>6} rows")
    if not args.dry_run:
        print("imported", sum(p["rows"] for p in plan), "rows", file=sys.stderr)
    return 0


def cmd_status(args: argparse.Namespace) -> int:
    status = {
        "version": __version__,
        "healthy": True,
        "retry": {"max_tries": RetryPolicy().max_tries, "delays": RetryPolicy().delays()},
        "sources": {s["name"]: {"rows": s["rows"], "format": s["format"]} for s in load_sources()},
        "last_run": None,
    }
    print(json.dumps(status, indent=2 if args.pretty else None))
    return 0


def cmd_logs(args: argparse.Namespace) -> int:
    levels = ["INFO", "INFO", "WARNING", "INFO", "ERROR", "DEBUG"]
    for i in range(args.count):
        print(
            json.dumps(
                {
                    "timestamp": f"2026-12-17T10:00:{i:02d}Z",
                    "level": levels[i % len(levels)],
                    "message": f"step {i}: {'retrying request' if levels[i % len(levels)] == 'WARNING' else 'processed batch'}",
                    "batch": i,
                    "source": load_sources()[i % 3]["name"],
                }
            )
        )
    return 0


def cmd_both(args: argparse.Namespace) -> int:
    for i in range(args.count):
        print(f"out {i}", flush=True)
        print(f"err {i}", file=sys.stderr, flush=True)
        time.sleep(args.delay)
    return 0


def cmd_slow(args: argparse.Namespace) -> int:
    for i in range(args.lines):
        print(f"line {i + 1} of {args.lines}", flush=True)
        time.sleep(args.delay)
    return 0


def cmd_fail(args: argparse.Namespace) -> int:
    print("about to fail", flush=True)
    print(f"error: failing with exit code {args.code}", file=sys.stderr)
    return args.code


def cmd_ask(args: argparse.Namespace) -> int:
    name = input("Your name: ")
    print(f"Hello, {name}!")
    return 0


def cmd_env(args: argparse.Namespace) -> int:
    for name in args.names:
        print(f"{name}={os.environ.get(name, '')}")
    return 0


def cmd_children(args: argparse.Namespace) -> int:
    # Starts a child process that also sleeps. Stop must end both (RUN-7).
    child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(600)"])
    print(f"parent {os.getpid()} child {child.pid}", flush=True)
    time.sleep(600)
    return 0


def cmd_big(args: argparse.Namespace) -> int:
    # 100 bytes per line, numbered, so that a search can find one line.
    for i in range(int(args.mb * 1024 * 1024 / 100)):
        sys.stdout.write(f"line {i:07d} " + "x" * 86 + "\n")
    return 0


def cmd_ignore_term(args: argparse.Namespace) -> int:
    import signal

    signal.signal(signal.SIGTERM, signal.SIG_IGN)
    print("ignoring SIGTERM", flush=True)
    time.sleep(600)
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="importer", description="Sample importer for Codestage demos.")
    parser.add_argument("--version", action="version", version=f"importer {__version__}")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("sync", help="Import all sources")
    p.add_argument("--dry-run", action="store_true", help="Show the plan without writes")
    p.add_argument("--json", action="store_true", help="Print the plan as JSON")
    p.add_argument("--source", help="Import only this source file")
    p.set_defaults(fn=cmd_sync)

    p = sub.add_parser("status", help="Print the status as JSON")
    p.add_argument("--pretty", action="store_true")
    p.set_defaults(fn=cmd_status)

    p = sub.add_parser("logs", help="Print JSON Lines log records")
    p.add_argument("--count", type=int, default=12)
    p.set_defaults(fn=cmd_logs)

    p = sub.add_parser("both", help="Write to standard output and standard error")
    p.add_argument("--count", type=int, default=3)
    p.add_argument("--delay", type=float, default=0.05)
    p.set_defaults(fn=cmd_both)

    p = sub.add_parser("slow", help="Print lines slowly")
    p.add_argument("--lines", type=int, default=5)
    p.add_argument("--delay", type=float, default=0.4)
    p.set_defaults(fn=cmd_slow)

    p = sub.add_parser("fail", help="Exit with an exit code")
    p.add_argument("--code", type=int, default=2)
    p.set_defaults(fn=cmd_fail)

    p = sub.add_parser("ask", help="Ask for input")
    p.set_defaults(fn=cmd_ask)

    p = sub.add_parser("env", help="Print environment variables")
    p.add_argument("names", nargs="+")
    p.set_defaults(fn=cmd_env)

    p = sub.add_parser("children", help="Start a child process and wait")
    p.set_defaults(fn=cmd_children)

    p = sub.add_parser("big", help="Print a lot of output")
    p.add_argument("--mb", type=float, default=6)
    p.set_defaults(fn=cmd_big)

    p = sub.add_parser("ignore-term", help="Ignore SIGTERM and wait")
    p.set_defaults(fn=cmd_ignore_term)

    args = parser.parse_args(argv)
    return args.fn(args)


if __name__ == "__main__":
    sys.exit(main())
