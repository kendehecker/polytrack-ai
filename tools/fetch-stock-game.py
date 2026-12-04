#!/usr/bin/env python3
"""Fetch the official PolyTrack 0.6.3 assets used by the noncommercial mod."""
import concurrent.futures
import pathlib
import re
import subprocess
import urllib.parse

BASE = "https://app-polytrack.kodub.com/0.6.3/"
OUT = pathlib.Path(__file__).resolve().parents[1] / "docs/game"

def download(relative):
    url = BASE + urllib.parse.quote(relative, safe="/")
    destination = OUT / relative
    if destination.exists():
        return
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".tmp")
    subprocess.run(["curl", "-fsSL", "--retry", "1", "--max-time", "18", url, "-o", str(temporary)],
                   check=True, stderr=subprocess.DEVNULL)
    temporary.replace(destination)

required = [
    "index.html", "main.bundle.js", "error_screen.bundle.js", "simulation_worker.bundle.js",
    "polytrack_physics.wasm", "lib/polytrack_physics.js", "lib/draco/draco_decoder.wasm",
    "lib/draco/draco_wasm_wrapper.js",
    "manifest.json", "forced_square.woff", "forced_square.woff2", "forced_square.ttf", "forced_square.json",
]
for number in (57,112,168,186,321,535,546,604,615,657,789):
    required.append(f"{number}.bundle.js")
download("main.bundle.js")
bundle = (OUT / "main.bundle.js").read_text(encoding="utf-8")
required += re.findall(r"""["']((?:images|models|audio|tracks)/[\w./ -]+\.[a-zA-Z0-9]+)["']""", bundle)
with concurrent.futures.ThreadPoolExecutor(max_workers=12) as executor:
    futures = {executor.submit(download, item): item for item in sorted(set(required))}
    for future in concurrent.futures.as_completed(futures):
        try:
            future.result()
        except Exception as error:
            print(f"{futures[future]}: {error}")
