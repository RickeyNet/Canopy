---
name: run-skilltree
description: Use when launching Skilltree to see a change working, taking a screenshot of the app, or driving it from the keyboard for a check.
---

# Run Skilltree and verify a change

1. Launch (PowerShell, run in background; first build ~2 min, later ~10 s):
   `$env:Path += ";$env:USERPROFILE\.cargo\bin"; Set-Location <repo>; npm run tauri dev`
   Ready when the output shows `Running \`target\debug\skilltree.exe\``. Frontend edits hot-reload; Rust edits rebuild.
2. Screenshot the window (save to the session scratchpad, then Read the PNG):
   ```powershell
   Add-Type -AssemblyName System.Drawing
   Add-Type 'using System;using System.Runtime.InteropServices;public class W{[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out RECT r);public struct RECT{public int L,T,R,B;}}'
   $p = Get-Process skilltree | ? { $_.MainWindowHandle -ne 0 } | select -First 1
   [W]::SetForegroundWindow($p.MainWindowHandle) | Out-Null; Start-Sleep -m 500
   $r = New-Object W+RECT; [W]::GetWindowRect($p.MainWindowHandle,[ref]$r) | Out-Null
   $b = New-Object System.Drawing.Bitmap ($r.R-$r.L),($r.B-$r.T)
   [System.Drawing.Graphics]::FromImage($b).CopyFromScreen($r.L,$r.T,0,0,$b.Size); $b.Save("<scratchpad>\shot.png")
   ```
3. Drive it: after focusing the window, `Add-Type -AssemblyName System.Windows.Forms;
   [System.Windows.Forms.SendKeys]::SendWait("l")` opens the log dialog; `{TAB}`, `^a`, `{ENTER}` work as usual.
4. Check saved state directly: `Get-Content "$env:APPDATA\com.skilltree.app\data.json" -Raw | ConvertFrom-Json`.
   **This is the user's real data.** Don't leave test entries in it: delete them in History, or back up
   `data.json` first and restore it after.
5. Stop only the dev process you started (TaskStop on its task id).
