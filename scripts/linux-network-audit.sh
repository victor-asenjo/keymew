#!/usr/bin/env bash
# Network audit (Linux, CI): run the built app for about 25 s under Xvfb while
# faking typing and mouse input, record every socket call of the whole process
# tree with strace, and fail if any IPv4/IPv6 socket is created, bound, connected
# or sent to.
# Usage: DISPLAY=:99 scripts/linux-network-audit.sh <path-to-keymew-binary>
set -euo pipefail
bin="$1"
name="$(basename "$bin")"
log="$(mktemp)"
export XDG_CONFIG_HOME="$(mktemp -d)"
# Detach output so no leftover process keeps the CI step's pipe open.
strace -f -qq -e trace=socket,connect,sendto,sendmsg,bind -o "$log" "$bin" >/dev/null 2>&1 &
tracer=$!
sleep 10
for k in a s d f j k l space Return; do xdotool key "$k"; sleep 0.15; done
xdotool mousemove 200 200 click 1 mousemove 600 400
sleep 12
pkill -TERM -x "$name" || true
sleep 2
pkill -KILL -x "$name" || true
kill "$tracer" 2>/dev/null || true
wait "$tracer" 2>/dev/null || true
echo "socket calls recorded: $(wc -l < "$log")"
echo "address families used:"; grep -oE 'AF_[A-Z0-9]+' "$log" | sort | uniq -c || true
if grep -E 'AF_INET6?|sin_port|sin6_port' "$log"; then
  echo "FAIL: an IPv4/IPv6 socket was used" >&2
  exit 1
fi
echo "PASS: no IPv4/IPv6 network activity (only local sockets such as AF_UNIX/AF_NETLINK, if any)"
