import hashlib
import json
import os
import re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
EV_DIR = os.path.dirname(os.path.abspath(__file__))

with open(os.path.join(ROOT, "mcp-server", "src", "index.ts"), encoding="utf-8") as f:
    src = f.read()

tools = [
    {"index": i + 1, "name": m.group(1), "description": m.group(2)}
    for i, m in enumerate(re.finditer(r"server\.tool\(\s*['\"]([^'\"]+)['\"]\s*,\s*['\"]([^'\"]+)['\"]", src))
]

with open(os.path.join(EV_DIR, "mcp-tools.json"), "w", encoding="utf-8") as f:
    json.dump({"count": len(tools), "tools": tools}, f, indent=2)

files = []
for root, dirs, fnames in os.walk(ROOT):
    dirs[:] = sorted(d for d in dirs if d not in ("node_modules", ".git", "dist"))
    for fn in sorted(fnames):
        p = os.path.join(root, fn)
        with open(p, "rb") as fp:
            b = fp.read()
        files.append(
            {
                "path": os.path.relpath(p, ROOT).replace("\\", "/"),
                "bytes": len(b),
                "sha256": hashlib.sha256(b).hexdigest(),
            }
        )

with open(os.path.join(EV_DIR, "file-inventory.json"), "w", encoding="utf-8") as f:
    json.dump({"totalFiles": len(files), "files": files}, f, indent=2)

print(f"Tools: {len(tools)}, Files: {len(files)}")
