# Creates a "FixFlow" shortcut on the desktop that runs FixFlow.bat.
# Used by "Setup FixFlow.bat"; safe to run repeatedly.
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$target = Join-Path $root "FixFlow.bat"
if (-not (Test-Path $target)) {
    Write-Error "FixFlow.bat not found next to the scripts folder."
    exit 1
}

$desktop = [Environment]::GetFolderPath("Desktop")
$linkPath = Join-Path $desktop "FixFlow.lnk"

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($linkPath)
$shortcut.TargetPath = $target
$shortcut.WorkingDirectory = $root
$shortcut.Description = "FixFlow - Repair Shop Management"
$shortcut.IconLocation = "$env:SystemRoot\System32\shell32.dll,21"
$shortcut.WindowStyle = 7   # start minimised (the app runs in the console window)
$shortcut.Save()

Write-Output "Shortcut created: $linkPath"
