#!/bin/sh
set -eu

FILE="$1"
OVERRIDES="${2:-}"

[ -n "$OVERRIDES" ] || exit 0

FILE="$FILE" OVERRIDES="$OVERRIDES" python3 - <<'PY'
import os
import re

path = os.environ["FILE"]
pairs = []

for raw in os.environ["OVERRIDES"].splitlines():
    line = raw.strip()
    if not line or line.startswith("#"):
        continue
    if "=" not in line:
        raise SystemExit(f"not KEY=VALUE: {line!r}")
    key, value = line.split("=", 1)
    pairs.append((key.strip(), value.strip()))

with open(path, encoding="utf-8") as handle:
    lines = handle.read().splitlines()

values = {key: value for key, value in pairs}
seen = set()
output = []

for line in lines:
    match = re.match(r"^([A-Za-z_][A-Za-z0-9_]*)=", line)
    if match and match.group(1) in values:
        key = match.group(1)
        if key in seen:
            continue
        output.append(f"{key}={values[key]}")
        seen.add(key)
    else:
        output.append(line)

for key, value in pairs:
    if key not in seen:
        output.append(f"{key}={value}")
        seen.add(key)

with open(path, "w", encoding="utf-8") as handle:
    handle.write("\n".join(output) + "\n")
PY
