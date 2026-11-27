#!/usr/bin/env python3
# Rebuilds install-hooks-standalone.sh: the same installer with the hook files built in (no download needed).
import base64, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, "install-hooks.sh")).read()
cases = ['  case "$1" in']
for f in ["jb_lib.js", "jb_receipts.pb.js"]:
    b64 = base64.b64encode(open(os.path.join(here, "pb_hooks", f), "rb").read()).decode()
    lines = "\n".join(b64[i:i + 76] for i in range(0, len(b64), 76))
    cases.append(f"    {f}) base64 -d <<'JBEOF'\n{lines}\nJBEOF\n      return 0;;")
cases.append("  esac")
out = src.replace("  # @@EMBED@@", "\n".join(cases))
out = out.replace("# Paste into TrueNAS → System → Shell:", "# STANDALONE copy: the hook files are built in, nothing is downloaded. Paste the whole file into TrueNAS → System → Shell\n# after typing:  sudo bash <<'JBINSTALL'   (and end with a line that says JBINSTALL)\n# Or the normal one-liner:")
open(os.path.join(here, "install-hooks-standalone.sh"), "w").write(out)
print("wrote install-hooks-standalone.sh", len(out), "bytes")
