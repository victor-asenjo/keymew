# Live test of the Windows build: launches Keymew, injects harmless key presses
# (Shift keys and F13 only, so nothing types into the focused app), captures the
# cat window, and measures memory, CPU and network endpoints of its process tree.
#
# Usage: powershell -ExecutionPolicy Bypass -File scripts/windows-live-test.ps1 -Exe <path> -Out <dir> [-IdleSeconds 20]
param(
  [Parameter(Mandatory = $true)][string]$Exe,
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$IdleSeconds = 20,
  # Move the pointer 1 px back and forth at 60 Hz during the CPU window (the 'using the mouse' case).
  [switch]$Jiggle,
  # Pixels per jiggle step (1 = barely moving; 30 = a real mouse movement).
  [int]$JiggleAmp = 1
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null

Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class KmWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO i);
  /// Milliseconds since the last keyboard or mouse input from anyone (injected or real).
  [DllImport("user32.dll")] static extern void mouse_event(uint f, int dx, int dy, uint d, UIntPtr e);
  static volatile bool jiggling;
  public static void StartJiggle(int amp) { jiggling = true; new System.Threading.Thread(() => { int d = amp; while (jiggling) { mouse_event(1, d, 0, 0, UIntPtr.Zero); d = -d; System.Threading.Thread.Sleep(16); } }) { IsBackground = true }.Start(); }
  public static void StopJiggle() { jiggling = false; }
  public static uint IdleMs() { var i = new LASTINPUTINFO(); i.cbSize = 8; GetLastInputInfo(ref i); return (uint)Environment.TickCount - i.dwTime; }
  // Inject from a worker thread: injecting from the PowerShell main thread was not
  // always delivered to other processes' low-level hooks in testing.
  public static void Key(byte vk, byte scan, bool down) {
    var t = new System.Threading.Thread(() => keybd_event(vk, scan, down ? 0u : 2u, UIntPtr.Zero));
    t.Start(); t.Join();
  }
}
'@
[KmWin]::SetProcessDPIAware() | Out-Null

# Start from a known state without the first-run welcome window.
$cfg = Join-Path $env:APPDATA 'io.github.victorasenjo.keymew'
New-Item -ItemType Directory -Force $cfg | Out-Null
$settingsFile = Join-Path $cfg 'settings.json'
$backup = $null
if (Test-Path $settingsFile) { $backup = Get-Content -Raw $settingsFile }
[IO.File]::WriteAllText($settingsFile, '{"welcomed":true,"keyLabels":true}')

$proc = Start-Process -FilePath $Exe -PassThru
$h = [IntPtr]::Zero
for ($i = 0; $i -lt 60 -and $h -eq [IntPtr]::Zero; $i++) {
  Start-Sleep -Milliseconds 500
  $h = [KmWin]::FindWindow('Tauri Window', 'Keymew')
}
if ($h -eq [IntPtr]::Zero) { Stop-Process -Id $proc.Id -ErrorAction SilentlyContinue; throw 'Cat window not found' }
Start-Sleep -Seconds 3  # let the webview draw its first frames
$r = New-Object KmWin+RECT
[KmWin]::GetWindowRect($h, [ref]$r) | Out-Null
$w = $r.Right - $r.Left; $hgt = $r.Bottom - $r.Top
"window: $($r.Left),$($r.Top) ${w}x$hgt"

function Save-Shot([string]$name) {
  $bmp = New-Object System.Drawing.Bitmap $w, $hgt
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($r.Left, $r.Top, 0, 0, $bmp.Size)
  $bmp.Save((Join-Path $Out "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}
function Key([byte]$vk, [byte]$scan, [bool]$down) { [KmWin]::Key($vk, $scan, $down) }

Save-Shot '01-idle'
Key 0xA0 0x2A $true; Start-Sleep -Milliseconds 300; Save-Shot '02-left-shift'
Key 0xA1 0x36 $true; Start-Sleep -Milliseconds 300; Save-Shot '03-both-shifts'
Key 0xA1 0x36 $false; Key 0xA0 0x2A $false; Start-Sleep -Milliseconds 120; Save-Shot '04-released'
Key 0x7C 0x64 $true; Start-Sleep -Milliseconds 120; Save-Shot '05-f13'; Key 0x7C 0x64 $false

# Process tree: keymew.exe plus its WebView2 helpers.
function Get-Tree([int]$root) {
  $all = Get-CimInstance Win32_Process
  $ids = @($root); $added = $true
  while ($added) {
    $added = $false
    foreach ($p in $all) { if ($ids -contains $p.ParentProcessId -and -not ($ids -contains $p.ProcessId)) { $ids += $p.ProcessId; $added = $true } }
  }
  return $ids
}
Start-Sleep -Seconds 3
$ids = Get-Tree $proc.Id
$procs = Get-Process -Id $ids -ErrorAction SilentlyContinue
$ws = ($procs | Measure-Object WorkingSet64 -Sum).Sum / 1MB
$priv = ($procs | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB
$main = Get-Process -Id $proc.Id
"processes: $($procs.Count) ($((($procs | ForEach-Object { $_.ProcessName }) | Sort-Object -Unique) -join ', '))"
"memory: working set {0:N1} MB, private {1:N1} MB (keymew.exe alone: {2:N1} MB private)" -f $ws, $priv, ($main.PrivateMemorySize64 / 1MB)

# CPU while idle (no input injected).
$cpu0 = ($procs | ForEach-Object { $_.TotalProcessorTime.TotalMilliseconds } | Measure-Object -Sum).Sum
$t0 = Get-Date
if ($Jiggle) { [KmWin]::StartJiggle($JiggleAmp) }
Start-Sleep -Seconds $IdleSeconds
if ($Jiggle) { [KmWin]::StopJiggle() }
$procs = Get-Process -Id $ids -ErrorAction SilentlyContinue
$cpu1 = ($procs | ForEach-Object { $_.TotalProcessorTime.TotalMilliseconds } | Measure-Object -Sum).Sum
$elapsed = ((Get-Date) - $t0).TotalMilliseconds
$cores = [Environment]::ProcessorCount
$idleMs = [KmWin]::IdleMs()
$quiet = $idleMs -ge ($IdleSeconds * 1000 - 500)
if ($Jiggle) { "mode: pointer moving $JiggleAmp px back and forth at 60 Hz for the whole window" }
"input during the window: $(if ($quiet) { 'none (true idle measurement)' } else { "yes, last input ${idleMs} ms ago (the cat was awake and following it)" })"
"idle CPU over ${IdleSeconds}s: {0:N2}% of one core ({1:N3}% of all {2} cores)" -f ((($cpu1 - $cpu0) / $elapsed) * 100), ((($cpu1 - $cpu0) / $elapsed / $cores) * 100), $cores
Save-Shot '06-after-idle'

# Network endpoints owned by any process in the tree.
$tcp = Get-NetTCPConnection -ErrorAction SilentlyContinue | Where-Object { $ids -contains $_.OwningProcess }
$udp = Get-NetUDPEndpoint -ErrorAction SilentlyContinue | Where-Object { $ids -contains $_.OwningProcess }
"tcp endpoints: $(@($tcp).Count)"
$tcp | ForEach-Object { "  tcp $($_.LocalAddress):$($_.LocalPort) -> $($_.RemoteAddress):$($_.RemotePort) $($_.State) pid=$($_.OwningProcess)" }
"udp endpoints: $(@($udp).Count)"
$udp | ForEach-Object { "  udp $($_.LocalAddress):$($_.LocalPort) pid=$($_.OwningProcess)" }

Stop-Process -Id $proc.Id
Start-Sleep -Seconds 1
if ($null -ne $backup) { [IO.File]::WriteAllText($settingsFile, $backup) } else { Remove-Item $settingsFile -ErrorAction SilentlyContinue }
'done'
