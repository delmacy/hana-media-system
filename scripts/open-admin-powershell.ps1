$ErrorActionPreference = 'Stop'

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
$isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if ($isAdmin) {
    Write-Host "This PowerShell session already has an elevated administrator token." -ForegroundColor Green
    return
}

$scriptPath = $PSCommandPath
$arguments = @(
    '-NoExit',
    '-ExecutionPolicy', 'RemoteSigned',
    '-File', "`"$scriptPath`""
)

try {
    Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $arguments
    Write-Host 'Approve the Windows UAC prompt on the desktop. The elevated shell opens only after approval.' -ForegroundColor Yellow
} catch {
    Write-Error 'Windows did not grant elevation. Run this script in an interactive desktop session and approve UAC, or use an authorized administrator account.'
    exit 1
}
