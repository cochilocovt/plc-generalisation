# Studio 5000 import and verification evidence

**Blocked on 2026-11-26 IST.** The Windows host inventory found no Studio 5000 installation in the locations searched and no blank native export in the workspace. IDE build, controller catalog and revision, entitlement and baseline authorization remain unverified. An installation outside the searched locations could exist.

## Reproduce the inventory

Run in PowerShell from the repository root. The commands only enumerate local metadata.

```powershell
$vendor = 'Studio\s*5000|Logix\s*Designer|FactoryTalk.*Echo|Logix.*Echo|RSLogix\s*5000'
$registry = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
$roots = 'C:\Program Files', 'C:\Program Files (x86)', 'C:\ProgramData'
[ordered]@{
  UninstallEntries = @(Get-ItemProperty -Path $registry -ErrorAction SilentlyContinue |
    Where-Object DisplayName -Match $vendor).Count
  NamedCommands = @(Get-Command -Name LogixDesigner,RSLogix5000,FactoryTalkLogixEcho -ErrorAction SilentlyContinue).Count
  InstallRootChildren = @(Get-ChildItem -LiteralPath $roots -Directory -ErrorAction SilentlyContinue |
    Where-Object Name -Match "$vendor|Rockwell|RSLogix").Count
  StartApps = @(Get-StartApps | Where-Object Name -Match $vendor).Count
  Services = @(Get-Service | Where-Object { $_.Name -match $vendor -or $_.DisplayName -match $vendor }).Count
  Processes = @(Get-Process | Where-Object ProcessName -Match $vendor).Count
  NativeProjectFiles = @(Get-ChildItem -Path . -Recurse -File -Include *.l5x,*.l5k,*.acd).Count
} | ConvertTo-Json
```

The seven fields above each returned `0`. There are no import, verification or native re-export outputs for this run.

The first mismatch is unavailable because no baseline or candidate was imported. No native candidate revision exists. Source and fixture fingerprints are in the [offline report](rockwell-offline.md#source-fingerprint). The procedure for obtaining an authorized, version-pinned blank L5X and recording the round trip is in the [licensed-workstation handoff](../../motion-studio/native-validation/rockwell/README.md).
