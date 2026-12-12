"""Private readiness check; no database rows or credentials are read."""
import json
import sys
import urllib.request

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
for arg in sys.argv[1:]:
    endpoint = {"3001": "/api/health", "8787": "/health"}.get(arg)
    if endpoint is None:
        sys.exit(1)
    try:
        with opener.open(f"http://127.0.0.1:{arg}{endpoint}", timeout=2) as res:
            if res.status != 200 or json.load(res).get("ok") is not True:
                sys.exit(1)
    except (OSError, ValueError):
        sys.exit(1)
