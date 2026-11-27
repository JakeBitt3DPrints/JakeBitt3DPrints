#!/usr/bin/env bash
# JakeBitt3DPrints – install the receipt / giveaway / gift card hooks into PocketBase on TrueNAS.
#
# Paste into TrueNAS → System → Shell:
#   curl -fsSL https://raw.githubusercontent.com/JakeBitt3DPrints/jakebitt3dprints/main/pocketbase/install-hooks.sh | sudo bash
#
# Optional: put the pb_hooks folder path after "bash -s --" to skip auto-detection:
#   curl -fsSL .../install-hooks.sh | sudo bash -s -- /mnt/BittnerNAS/apps/pocketbase/pb_hooks
#
# What it does: finds your PocketBase container and the folder its pb_hooks live in, backs up any older copies,
# writes jb_lib.js + jb_receipts.pb.js, asks for your Resend key (once), restarts PocketBase and checks it worked.
set -u

RAW="https://raw.githubusercontent.com/JakeBitt3DPrints/jakebitt3dprints/main/pocketbase/pb_hooks"
FILES="jb_lib.js jb_receipts.pb.js"
STAMP="$(date +%Y%m%d-%H%M%S)"
B="\033[1m"; G="\033[32m"; Y="\033[33m"; R="\033[31m"; N="\033[0m"
say()  { printf "%b\n" "$*"; }
ok()   { say "${G}✔${N} $*"; }
warn() { say "${Y}!${N} $*"; }
die()  { say "${R}✘ $*${N}"; exit 1; }

embedded_file() { # filled in only in the standalone (no-download) version of this script
  # @@EMBED@@
  return 1
}

[ "$(id -u)" = "0" ] || die "Please run it with sudo:  ... | sudo bash"

say "${B}JakeBitt3DPrints – PocketBase hooks installer${N}"

HOST_HOOKS="${1:-}"
CONTAINER=""
C_HOOKS=""
NEED_MOUNT=""

# ── 1. find the PocketBase container (TrueNAS 24.10+ apps run on Docker) ──
if [ -z "$HOST_HOOKS" ] && command -v docker >/dev/null 2>&1; then
  CANDS="$(docker ps --format '{{.ID}} {{.Image}} {{.Names}}' 2>/dev/null | grep -i pocketbase || true)"
  if [ -n "$CANDS" ]; then
    COUNT="$(printf "%s\n" "$CANDS" | wc -l | tr -d ' ')"
    CONTAINER="$(printf "%s\n" "$CANDS" | head -n1 | awk '{print $1}')"
    CNAME="$(printf "%s\n" "$CANDS" | head -n1 | awk '{print $3}')"
    APPNAME="$(printf "%s" "$CNAME" | sed -E 's/^ix-(.+)-[^-]+-[0-9]+$/\1/')"
    ok "Found PocketBase container: $CNAME"
    [ "$COUNT" -gt 1 ] && warn "More than one PocketBase container is running – using $CNAME. (Others: $(printf "%s\n" "$CANDS" | tail -n +2 | awk '{print $3}' | tr '\n' ' '))"

    ARGS="$(docker inspect -f '{{join .Config.Entrypoint " "}} {{join .Config.Cmd " "}} {{join .Args " "}}' "$CONTAINER" 2>/dev/null)"
    C_HOOKS="$(printf "%s" "$ARGS" | grep -oE -- '--hooksDir(=| )[^ ]+' | head -n1 | sed -E 's/--hooksDir(=| )//')"
    C_DATA="$(printf "%s" "$ARGS" | grep -oE -- '--dir(=| )[^ ]+' | head -n1 | sed -E 's/--dir(=| )//')"
    MOUNTS="$(docker inspect -f '{{range .Mounts}}{{.Source}}|{{.Destination}}{{"\n"}}{{end}}' "$CONTAINER" 2>/dev/null)"
    if [ -z "$C_DATA" ]; then
      C_DATA="$(printf "%s\n" "$MOUNTS" | awk -F'|' '$2 ~ /pb_data\/?$/ {print $2; exit}')"
    fi
    if [ -z "$C_HOOKS" ]; then
      # PocketBase's default: a pb_hooks folder next to pb_data
      if [ -n "$C_DATA" ]; then C_HOOKS="$(dirname "$C_DATA")/pb_hooks"; C_HOOKS="${C_HOOKS#//}"; case "$C_HOOKS" in /*) ;; *) C_HOOKS="/$C_HOOKS";; esac
      else C_HOOKS="/pb_hooks"; fi
    fi
    say "  PocketBase reads hooks from ${B}$C_HOOKS${N} inside the container."

    # which host folder is mounted there? (longest matching mount)
    BEST_SRC=""; BEST_DST=""
    while IFS='|' read -r SRC DST; do
      [ -z "$DST" ] && continue
      case "$C_HOOKS/" in
        "$DST"/*|"$DST/") if [ ${#DST} -gt ${#BEST_DST} ]; then BEST_SRC="$SRC"; BEST_DST="$DST"; fi ;;
      esac
    done <<EOF
$MOUNTS
EOF
    if [ -n "$BEST_DST" ] && [ "$BEST_DST" != "/" ]; then
      REST="${C_HOOKS#$BEST_DST}"
      HOST_HOOKS="${BEST_SRC}${REST}"
      ok "That's this folder on your NAS: ${B}$HOST_HOOKS${N}"
    else
      NEED_MOUNT="yes"
      DATA_SRC="$(printf "%s\n" "$MOUNTS" | awk -F'|' -v d="$C_DATA" '$2==d {print $1; exit}')"
      if [ -n "$DATA_SRC" ]; then HOST_HOOKS="$(dirname "$DATA_SRC")/pb_hooks"; else HOST_HOOKS="/mnt/.ix-apps/pb_hooks-$CNAME"; fi
      warn "PocketBase can't see any folder at $C_HOOKS yet (nothing is mounted there)."
    fi
  fi
fi

# ── 2. no container found: look for a pb_data folder on the pools ──
if [ -z "$HOST_HOOKS" ]; then
  warn "Couldn't find a running PocketBase container – searching your pools for pb_data…"
  FOUND="$(find /mnt -maxdepth 7 -type d -name pb_data -not -path '*/.zfs/*' 2>/dev/null | head -n 10)"
  N_FOUND="$(printf "%s" "$FOUND" | grep -c . || true)"
  if [ "$N_FOUND" = "1" ]; then
    HOST_HOOKS="$(dirname "$FOUND")/pb_hooks"
    ok "Found $FOUND – using $HOST_HOOKS"
  elif [ "$N_FOUND" -gt 1 ]; then
    say "Found more than one pb_data folder:"; printf "  %s\n" $FOUND
    die "Run it again with the right pb_hooks path, e.g.:  curl -fsSL ${RAW%/pb_hooks}/install-hooks.sh | sudo bash -s -- /path/to/pb_hooks"
  else
    die "No PocketBase found. Run it again with your pb_hooks path:  curl -fsSL ${RAW%/pb_hooks}/install-hooks.sh | sudo bash -s -- /path/to/pb_hooks"
  fi
fi

# ── 3. write the files ──
mkdir -p "$HOST_HOOKS" || die "Couldn't create $HOST_HOOKS"
OWNER="$(stat -c '%u:%g' "$(dirname "$HOST_HOOKS")" 2>/dev/null || echo 0:0)"
[ -d "$(dirname "$HOST_HOOKS")/pb_data" ] && OWNER="$(stat -c '%u:%g' "$(dirname "$HOST_HOOKS")/pb_data")"

BACKUP=""
for f in $FILES; do
  if [ -f "$HOST_HOOKS/$f" ]; then
    [ -z "$BACKUP" ] && BACKUP="$HOST_HOOKS/_backup-$STAMP" && mkdir -p "$BACKUP"
    cp -p "$HOST_HOOKS/$f" "$BACKUP/"
  fi
done

# Older giveaway/receipt hooks would register the same routes and stop PocketBase from starting: park them.
for old in "$HOST_HOOKS"/*.pb.js; do
  [ -f "$old" ] || continue
  case "$(basename "$old")" in jb_receipts.pb.js) continue;; esac
  if grep -qE '"/api/(giveaway|receipt|voucher)/' "$old" 2>/dev/null || grep -qE "'/api/(giveaway|receipt|voucher)/" "$old" 2>/dev/null; then
    DIS="$HOST_HOOKS/_disabled-$STAMP"; mkdir -p "$DIS"; mv "$old" "$DIS/"
    [ -f "$HOST_HOOKS/giveaway_lib.js" ] && mv "$HOST_HOOKS/giveaway_lib.js" "$DIS/" 2>/dev/null
    warn "Moved older hook $(basename "$old") to $DIS (it used the same routes). Move it back if you need it."
  fi
done

TMP="$(mktemp -d)"
for f in $FILES; do
  if embedded_file "$f" > "$TMP/$f" 2>/dev/null && [ -s "$TMP/$f" ]; then :;
  elif command -v curl >/dev/null 2>&1; then curl -fsSL "$RAW/$f?$STAMP" -o "$TMP/$f" || die "Download failed: $RAW/$f";
  else wget -qO "$TMP/$f" "$RAW/$f" || die "Download failed: $RAW/$f"; fi
  grep -q "JakeBitt3DPrints" "$TMP/$f" || die "$f didn't download correctly."
done
for f in $FILES; do install -m 644 "$TMP/$f" "$HOST_HOOKS/$f"; done
rm -rf "$TMP"
ok "Wrote $FILES"

# ── 4. Resend key for email receipts (asked once; saved in jb_secrets.json, readable only by PocketBase) ──
SECRETS="$HOST_HOOKS/jb_secrets.json"
if [ ! -f "$SECRETS" ]; then
  KEY="${RESEND_API_KEY:-}"
  if [ -z "$KEY" ] && (exec </dev/tty) 2>/dev/null; then
    printf "\nPaste your Resend API key for email receipts (starts with re_), or just press Enter to skip:\n> " > /dev/tty
    read -r KEY < /dev/tty 2>/dev/null || KEY=""
  fi
  KEY="$(printf "%s" "$KEY" | tr -d '[:space:]"\\')"
  if [ -n "$KEY" ]; then
    printf '{\n  "RESEND_API_KEY": "%s"\n}\n' "$KEY" > "$SECRETS"
    chmod 600 "$SECRETS"
    ok "Saved your Resend key."
  else
    warn "No Resend key – email receipts stay off (the app keeps using its own key). Run this again any time to add it."
  fi
else
  ok "Kept your existing jb_secrets.json"
fi
chown -R "$OWNER" "$HOST_HOOKS" 2>/dev/null || true

# ── 5. PocketBase can't see the folder: tell exactly what to change ──
if [ -n "$NEED_MOUNT" ]; then
  say ""
  say "${Y}${B}One more step – let PocketBase see the hooks folder:${N}"
  say "  1. TrueNAS → ${B}Apps${N} → click ${B}$APPNAME${N} → ${B}Edit${N}"
  say "  2. Scroll to ${B}Storage Configuration${N} → next to Additional Storage click ${B}Add${N}"
  say "  3. Type: ${B}Host Path${N}"
  say "     Mount Path:  ${B}$C_HOOKS${N}"
  say "     Host Path:   ${B}$HOST_HOOKS${N}"
  say "     (If you installed PocketBase with a custom YAML instead, add this line under its 'volumes:'  ${B}- $HOST_HOOKS:$C_HOOKS${N})"
  say "  4. Click ${B}Update${N}. PocketBase restarts and loads the hooks."
  say "  5. Paste this same command again to check everything worked."
  say ""
  ls -la "$HOST_HOOKS"
  exit 0
fi

# ── 6. restart PocketBase and check ──
if [ -n "$CONTAINER" ]; then
  say "Restarting PocketBase…"
  docker restart "$CONTAINER" >/dev/null 2>&1 || warn "Couldn't restart it – restart the PocketBase app in TrueNAS → Apps."
  PING=""
  for i in 1 2 3 4 5 6 7 8 9 10; do
    sleep 2
    PING="$(docker exec "$CONTAINER" sh -c 'wget -qO- http://127.0.0.1:8090/api/jb/ping 2>/dev/null || curl -fsS http://127.0.0.1:8090/api/jb/ping 2>/dev/null' 2>/dev/null)"
    [ -z "$PING" ] && PING="$(curl -fsS http://127.0.0.1:8090/api/jb/ping 2>/dev/null)"
    [ -n "$PING" ] && break
  done
  if printf "%s" "$PING" | grep -q '"ok":true'; then
    ok "PocketBase is running the new hooks: $PING"
  else
    warn "Couldn't confirm yet. Check https://pb.jakebitt3dprints.com/api/jb/ping in a browser in a minute."
  fi
  say "\nLatest PocketBase messages:"
  docker logs --tail 40 "$CONTAINER" 2>&1 | grep -E '\[jb\]|rror|panic' | tail -n 15
else
  warn "Restart the PocketBase app in TrueNAS → Apps, then open https://pb.jakebitt3dprints.com/api/jb/ping"
fi

say "\n${B}Your pb_hooks folder ($HOST_HOOKS):${N}"
ls -la "$HOST_HOOKS"
[ -n "$BACKUP" ] && say "Older copies were saved in $BACKUP"
say "\n${G}${B}Done.${N}"
