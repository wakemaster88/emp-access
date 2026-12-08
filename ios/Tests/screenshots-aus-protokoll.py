#!/usr/bin/env python3
"""Liest die Bilder der Seiten aus dem Protokoll eines GitHub-Laufs.

    gh api repos/<owner>/<repo>/actions/jobs/<job-id>/logs | ios/Tests/screenshots-aus-protokoll.py <Zielordner>

Der Workflow ios.yml schreibt sie in Pull Requests klein (Base64) ins Protokoll
(ios/Tests/screenshots.sh mit PROTOKOLL=1). Die Bilder in voller Größe liegen
als Artefakt „ios-seiten“ am Lauf.
"""
import base64
import os
import re
import sys

target = sys.argv[1] if len(sys.argv) > 1 else "seiten"
os.makedirs(target, exist_ok=True)
stamp = re.compile(r"^\d{4}-\d{2}-\d{2}T[\d:.]+Z ")
name, chunks, count = None, [], 0
for raw in sys.stdin:
    # GitHub setzt mitten im Protokoll Byte-Order-Marken vor einzelne Zeilen.
    line = stamp.sub("", raw.replace("\ufeff", "").rstrip("\r\n"))
    begin = re.fullmatch(r"-----BILD ([\w-]+)-----", line)
    if begin:
        name, chunks = begin.group(1), []
    elif name and line == f"-----ENDE {name}-----":
        with open(os.path.join(target, f"{name}.jpg"), "wb") as out:
            out.write(base64.b64decode("".join(chunks)))
        name, count = None, count + 1
    elif name:
        chunks.append(line.strip())
print(f"{count} Bilder in {target}")
