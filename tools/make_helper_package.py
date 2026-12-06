#!/usr/bin/env python3
"""tools/make_helper_package.py - builds the folder that is copied to the second PC to run THE HELPER: the
manuals' question box with a local model, in a browser window of its own (MANUAL_ASSISTANT_PLAN.md section 18).

    python tools/make_helper_package.py                       # -> dist/asv-helper/ and dist/asv-helper.zip
    python tools/make_helper_package.py --out E:\\asv-helper    # straight onto a USB stick (no zip)
    python tools/make_helper_package.py --pc NAME             # PC A's network name, if not this PC's

What goes in it:
  ask_manuals.py              the program, docs/ask_manuals.py, byte for byte
  ask_helper.json             its settings: the manuals PC A shares, the console on PC A, a local model
  start_helper.bat            starts the helper and opens it in the browser
  check_helper.bat            checks everything the settings name, and asks one question
  measure_helper.bat          scores the model on the question set (phase 3's networked-machine numbers)
  HELPER_SETUP.txt            the steps, on PC A and on PC B
  manuals/                    a copy of the manuals, for when the share cannot be reached
  questions/                  the question set, tests/fixtures/ask_manuals_eval.json
  PACKAGE.txt                 what was built, when, from which commit, and each file's SHA-256

The templates are tools/helper/*; {PC}, {SHARE}, {PORT}, {DATE} and {COMMIT} are filled in here. Text files are
written with CRLF line endings, for Notepad and cmd.exe. Standard library only.
"""
import argparse
import datetime
import hashlib
import importlib.util
import json
import os
import re
import shutil
import socket
import subprocess
import sys

APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
TEMPLATES = os.path.join(APP, "tools", "helper")
DOCS = os.path.join(APP, "docs")
PROGRAM = os.path.join(DOCS, "ask_manuals.py")
QUESTIONS = os.path.join(APP, "tests", "fixtures", "ask_manuals_eval.json")
SHARE = "asv-docs"                          # the share name tools/helper/share_manuals.ps1 makes
CONSOLE_PORT = 8791                         # asv_console.py's DEFAULT_WEB_PORT
FILLED = ["ask_helper.json", "start_helper.bat", "check_helper.bat", "measure_helper.bat", "HELPER_SETUP.txt"]
MARK = "PACKAGE.txt"


def load_program():
    spec = importlib.util.spec_from_file_location("ask_manuals_for_package", PROGRAM)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def commit():
    try:
        h = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=APP, capture_output=True, text=True,
                           timeout=20).stdout.strip()
        dirty = subprocess.run(["git", "status", "--porcelain", "--untracked-files=no"], cwd=APP,
                               capture_output=True, text=True, timeout=20).stdout.strip()
        return (h or "unknown") + (" with changes not yet committed" if dirty else "")
    except Exception:                                         # noqa: BLE001
        return "unknown"


def crlf(text):
    return text.replace("\r\n", "\n").replace("\n", "\r\n").encode("ascii")


def build(out, pc, date=None, zip_too=True):
    """Build the package in `out`; -> the list of files written (relative, "/"-separated)."""
    if not re.match(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$", pc):
        raise SystemExit("--pc must be a network name: letters, digits, '.', '-' or '_' (not %r)" % pc)
    if os.path.exists(out):
        if os.listdir(out) and not os.path.isfile(os.path.join(out, MARK)):
            raise SystemExit("%s is not empty and is not a helper package: choose another --out" % out)
        shutil.rmtree(out)
    os.makedirs(out)
    AM = load_program()
    fill = {"{PC}": pc, "{SHARE}": SHARE, "{PORT}": str(CONSOLE_PORT),
            "{DATE}": date or datetime.date.today().isoformat(), "{COMMIT}": commit()}
    written = []

    def put(rel, data):
        full = os.path.join(out, *rel.split("/"))
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "wb") as f:
            f.write(data)
        written.append(rel)

    shutil.copyfile(PROGRAM, os.path.join(out, "ask_manuals.py"))
    written.append("ask_manuals.py")
    for name in FILLED:
        with open(os.path.join(TEMPLATES, name), encoding="utf-8") as f:
            text = f.read()
        for k, v in fill.items():
            text = text.replace(k, v)
        left = re.findall(r"\{[A-Z]+\}", text)
        if left:
            raise SystemExit("%s still has %s after filling it in" % (name, ", ".join(sorted(set(left)))))
        put(name, crlf(text))
    settings = json.loads(open(os.path.join(out, "ask_helper.json"), encoding="utf-8").read())
    cfg, problems = AM.clean_helper_settings(settings)
    if problems:
        raise SystemExit("the settings template does not pass the program's own checks: " + "; ".join(problems))
    # the manuals, as the program itself picks them from docs/ by docs/ask_manuals.json - and that file, so the copy
    # is read the same way (its titles, what it leaves out)
    plan, skipped, excluded, errors = AM.scan_folder(DOCS, AM._load_config(DOCS, local=False))
    if not plan or errors:
        raise SystemExit("the manuals could not be read from %s (%s)" % (DOCS, errors or "none found"))
    for rel in sorted({p["source"] for p in plan.values()} | {p["view"] for p in plan.values()} | {AM.CONFIG_NAME}):
        with open(os.path.join(DOCS, *rel.split("/")), "rb") as f:
            put("manuals/" + rel, f.read())
    with open(QUESTIONS, "rb") as f:
        put("questions/ask_manuals_eval.json", f.read())
    lines = ["THE HELPER - PACKAGE", "", "Built %s on %s, from commit %s." % (fill["{DATE}"], pc, fill["{COMMIT}"]),
             "Read HELPER_SETUP.txt first.", "", "SHA-256 of each file:"]
    for rel in sorted(written):
        with open(os.path.join(out, *rel.split("/")), "rb") as f:
            lines.append("  %s  %s" % (hashlib.sha256(f.read()).hexdigest(), rel))
    put(MARK, crlf("\n".join(lines) + "\n"))
    if zip_too:
        z = shutil.make_archive(out, "zip", root_dir=os.path.dirname(out), base_dir=os.path.basename(out))
        print("zip:     %s" % z)
    return written


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build the helper's package for the second PC.")
    ap.add_argument("--out", help="the folder to build (default: dist/asv-helper, with a zip beside it)")
    ap.add_argument("--pc", default=socket.gethostname(), help="PC A's network name (default: this PC's)")
    ap.add_argument("--no-zip", action="store_true")
    a = ap.parse_args(argv)
    out = os.path.abspath(a.out or os.path.join(APP, "dist", "asv-helper"))
    files = build(out, a.pc, zip_too=not (a.no_zip or a.out))
    print("package: %s  (%d files; PC A is %s)" % (out, len(files), a.pc))
    return 0


if __name__ == "__main__":
    sys.exit(main())
