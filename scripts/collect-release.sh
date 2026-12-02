#!/usr/bin/env bash
# Copy the bundles of one CI build into release-assets/ under stable names, so the
# website can link to .../releases/latest/download/<name> for every version.
set -euo pipefail
name="$1"
out=release-assets
T=app/src-tauri/target
mkdir -p "$out"
one() { # one <glob> <dest>: exactly one match required
  local matches=( $1 )
  if [ "${#matches[@]}" -ne 1 ] || [ ! -e "${matches[0]}" ]; then echo "expected one file for $1, got: ${matches[*]}" >&2; exit 1; fi
  cp "${matches[0]}" "$out/$2"
}
case "$name" in
  windows)
    one "$T/release/bundle/nsis/*-setup.exe" Keymew-Windows-x64-Setup.exe
    one "$T/release/keymew.exe" Keymew-Windows-x64-Portable.exe ;;
  macos)
    one "$T/universal-apple-darwin/release/bundle/dmg/*.dmg" Keymew-macOS-Universal.dmg ;;
  linux-x64)
    one "$T/release/bundle/appimage/*.AppImage" Keymew-Linux-x86_64.AppImage
    one "$T/release/bundle/deb/*.deb" Keymew-Linux-amd64.deb
    one "$T/release/bundle/rpm/*.rpm" Keymew-Linux-x86_64.rpm ;;
  linux-arm64)
    one "$T/release/bundle/appimage/*.AppImage" Keymew-Linux-aarch64.AppImage
    one "$T/release/bundle/deb/*.deb" Keymew-Linux-arm64.deb
    one "$T/release/bundle/rpm/*.rpm" Keymew-Linux-aarch64.rpm ;;
  *) echo "unknown build $name" >&2; exit 1 ;;
esac
ls -la "$out"
