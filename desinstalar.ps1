# Removes GuardianLocal and undoes every system change.
# Self-contained: it works even if the program folder or its data were deleted.
#   powershell -ExecutionPolicy Bypass -File .\desinstalar.ps1
#Requires -RunAsAdministrator
param([switch]$ConservarDatos)
$ErrorActionPreference = 'Continue'
$destino = Join-Path $env:ProgramFiles 'GuardianLocal'
$datos = Join-Path $destino 'data'
$family = '1.1.1.3', '1.0.0.3', '2606:4700:4700::1113', '2606:4700:4700::1003'

Write-Host 'Stopping the service...'
Stop-ScheduledTask -TaskName GuardianLocal -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName GuardianLocal -Confirm:$false -ErrorAction SilentlyContinue
# Only processes started from the install folder.
Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='powershell.exe'" |
    Where-Object { $_.ProcessId -ne $PID -and ($_.CommandLine -like "*$destino\server.js*" -or $_.CommandLine -like "*$destino\scripts\agente.ps1*") } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

Write-Host 'Restoring the hosts file...'
$hosts = Join-Path $env:SystemRoot 'System32\drivers\etc\hosts'
# Latin-1 keeps every byte of the original file untouched.
$latin1 = [Text.Encoding]::GetEncoding(28591)
try {
    $text = [IO.File]::ReadAllText($hosts, $latin1)
    $clean = [regex]::Replace($text, '(\r?\n)?# >>> GuardianLocal[\s\S]*?# <<< GuardianLocal(\r?\n)?', "`r`n")
    if ($clean -ne $text) { [IO.File]::WriteAllText($hosts, $clean.TrimEnd("`r", "`n") + "`r`n", $latin1) }
} catch { Write-Warning "Could not clean hosts: $_" }

Write-Host 'Restoring DNS...'
$state = Join-Path $datos 'dns-previo.json'
if (Test-Path $state) {
    foreach ($a in @(Get-Content $state -Raw | ConvertFrom-Json)) {
        Set-DnsClientServerAddress -InterfaceIndex $a.index -ResetServerAddresses -ErrorAction SilentlyContinue
        if (@($a.servers).Count) { Set-DnsClientServerAddress -InterfaceIndex $a.index -ServerAddresses $a.servers -ErrorAction SilentlyContinue }
    }
} elseif (-not (Test-Path (Join-Path $datos 'config.json'))) {
    # No saved state at all: give back automatic DNS to adapters still using the family filter.
    Get-NetAdapter -Physical | ForEach-Object {
        $current = (Get-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ErrorAction SilentlyContinue).ServerAddresses
        if ($current | Where-Object { $family -contains $_ }) {
            Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses
            Write-Host "  DNS of '$($_.Name)' set back to automatic."
        }
    }
}

Write-Host 'Restoring browser policies...'
$saved = @{}
$policyFile = Join-Path $datos 'politicas-previas.json'
if (Test-Path $policyFile) {
    foreach ($p in @(Get-Content $policyFile -Raw | ConvertFrom-Json)) { $saved["$($p.Path)|$($p.Name)"] = $p.Previous }
}
$policies = @(
    @{ Path = 'HKLM:\SOFTWARE\Policies\Google\Chrome'; Name = 'DnsOverHttpsMode'; Ours = 'off' }
    @{ Path = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'; Name = 'DnsOverHttpsMode'; Ours = 'off' }
    @{ Path = 'HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS'; Name = 'Enabled'; Ours = 0 }
)
foreach ($p in $policies) {
    $now = (Get-ItemProperty $p.Path -ErrorAction SilentlyContinue).($p.Name)
    # Leave it alone if someone changed it after we installed.
    if ($null -eq $now -or "$now" -ne "$($p.Ours)") { continue }
    $previous = $saved["$($p.Path)|$($p.Name)"]
    if ($null -ne $previous) { Set-ItemProperty $p.Path $p.Name $previous }
    else { Remove-ItemProperty $p.Path $p.Name -ErrorAction SilentlyContinue }
}

Write-Host 'Removing firewall rule, shortcut and files...'
Remove-NetFirewallRule -DisplayName GuardianLocal -ErrorAction SilentlyContinue
Remove-Item (Join-Path $env:PUBLIC 'Desktop\Mi tiempo.url') -ErrorAction SilentlyContinue
if (Test-Path $destino) {
    if ($ConservarDatos) {
        Get-ChildItem $destino -Exclude data | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    } else {
        Remove-Item $destino -Recurse -Force -ErrorAction SilentlyContinue
    }
}
ipconfig /flushdns | Out-Null
Write-Host 'GuardianLocal removed.'
