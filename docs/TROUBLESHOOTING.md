# Troubleshooting

## Everyone

**The cat doesn't react when I type.**
Open Settings (right-click the cat, or the tray / menu-bar icon) and look at "Keyboard and mouse". It says what
works and what is missing. Also check that privacy mode isn't on (it still taps, but shows no key names).

**The cat is in the way of my clicks.**
Clicks on its see-through parts go through already. To make clicks pass through the cat itself, lock it:
Ctrl+Alt+L (⌘⌥L on Mac) or "Lock" in the tray menu. Press the shortcut again to unlock.

**I lost the cat.**
Settings → Size and position → Move to → Bottom right. If it's hidden, use "Show the cat" in the tray menu.

**OBS shows a black box.**
Turn on "Green screen" in Settings, capture the Keymew window, add a Chroma Key filter (green). On Windows, Game
Capture → "Capture specific window" → Keymew with "Allow transparency" also works.

**A shortcut doesn't work.**
Another app may already use Ctrl+Alt+P or Ctrl+Alt+L. Settings shows a note when that happens; use the tray menu
instead.

**Where are my settings?** One file you can delete any time:
Windows `%APPDATA%\io.github.victorasenjo.keymew\settings.json`,
macOS `~/Library/Application Support/io.github.victorasenjo.keymew/settings.json`,
Linux `~/.config/io.github.victorasenjo.keymew/settings.json`.

## Windows

**"Windows protected your PC".** Keymew isn't code-signed (certificates cost money every year). Click
**More info → Run anyway**. Compare the file's SHA-256 with `SHA256SUMS.txt` first if you like:
`Get-FileHash .\Keymew-Windows-x64-Setup.exe`.

**The cat ignores typing in one particular app.** Windows doesn't let normal apps see input going to apps
running as administrator, or on the sign-in / UAC screens. That's a Windows security rule.

**WebView2 is missing.** Windows 10 and 11 normally include it. If not, install the "Evergreen Standalone
Installer" (x64) from Microsoft's WebView2 page, then run Keymew again.

## macOS

**"Keymew can't be opened because Apple cannot check it".** Open System Settings → Privacy & Security, scroll to
the message about Keymew and click **Open Anyway**. This happens because notarisation needs a paid Apple account.

**The cat doesn't see my typing.** Allow Keymew in System Settings → Privacy & Security → **Input Monitoring**.
The cat starts listening within two seconds of the permission being granted. After updating Keymew, macOS may
ask again (unsigned apps get a new identity with each build): remove the old entry with "–" and allow the new one.

**It stops reacting while I type a password.** That's macOS Secure Event Input protecting you; the cat shows a
padlock and comes back when you leave the field. Some apps (certain terminals and password managers) keep secure
input on while focused.

## Linux

**Black background instead of transparency.** You need a compositor. GNOME, KDE Plasma, Cinnamon and XFCE (with
compositing on) all have one.

**Wayland: the cat only reacts in some apps.** Wayland doesn't let apps observe input meant for other apps. By
default Keymew runs through XWayland and sees typing in X11 apps only. To let it see everything, add your
account to the `input` group, then log out and back in:

```sh
sudo usermod -aG input "$USER"
```

Be aware that this lets any program you run read keyboards and mice directly. Keymew itself only reads key
positions and forgets them on release, but the group applies to every program.

**No tray icon on GNOME.** GNOME hides tray icons unless the "AppIndicator and KStatusNotifierItem Support"
extension is installed. Right-click the cat instead.

**Key names are off.** On Linux they start off because Linux can't detect password fields. Turn them on in
Settings → Behaviour if you like, and use privacy mode (Ctrl+Alt+P) before typing secrets.

**AppImage won't start.** Make it executable (right-click → Properties → Permissions), and on some newer
distributions install `libfuse2` (or run it with `--appimage-extract-and-run`).
