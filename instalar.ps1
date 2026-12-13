# Run in PowerShell as administrator:  .\instalar.ps1 -Usuario <child-windows-user>
#Requires -RunAsAdministrator
param([Parameter(Mandatory)][string]$Usuario, [int]$Puerto = 8420)
$ErrorActionPreference = 'Stop'

$destino = Join-Path $env:ProgramFiles 'GuardianLocal'
$datos = Join-Path $destino 'data'

$user = Get-LocalUser -Name $Usuario
$admins = Get-LocalGroupMember -SID 'S-1-5-32-544' | ForEach-Object { $_.SID.Value }
if ($admins -contains $user.SID.Value) { throw "'$Usuario' is an administrator. The child account must be a standard user." }

# The service runs as SYSTEM, so node.exe must not be writable by the child.
$node = (Get-Command node).Source
if (-not $node.StartsWith($env:ProgramFiles, 'OrdinalIgnoreCase')) { throw "Install Node.js for all users (found: $node)" }

Stop-ScheduledTask -TaskName GuardianLocal -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $destino, $datos | Out-Null
foreach ($item in 'server.js', 'lib', 'public', 'scripts', 'desinstalar.ps1') {
    Copy-Item (Join-Path $PSScriptRoot $item) $destino -Recurse -Force
}
# Only SYSTEM and Administrators can read the data folder.
icacls $datos /inheritance:r /grant '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null

$env:GL_DATA = $datos
& $node "$destino\server.js" --usuario $Usuario --solo-configurar

# Secure DNS in browsers would bypass the hosts file.
$policies = @(
    @{ Path = 'HKLM:\SOFTWARE\Policies\Google\Chrome'; Name = 'DnsOverHttpsMode'; Value = 'off'; Type = 'String' }
    @{ Path = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'; Name = 'DnsOverHttpsMode'; Value = 'off'; Type = 'String' }
    @{ Path = 'HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS'; Name = 'Enabled'; Value = 0; Type = 'DWord' }
)
# Remember what was there before, only the first time.
$policyFile = Join-Path $datos 'politicas-previas.json'
if (-not (Test-Path $policyFile)) {
    $before = @($policies | ForEach-Object { @{ Path = $_.Path; Name = $_.Name; Previous = (Get-ItemProperty $_.Path -ErrorAction SilentlyContinue).($_.Name) } })
    ConvertTo-Json -InputObject $before | Set-Content $policyFile -Encoding utf8
}
foreach ($p in $policies) {
    New-Item -Path $p.Path -Force -ErrorAction SilentlyContinue | Out-Null
    New-ItemProperty -Path $p.Path -Name $p.Name -Value $p.Value -PropertyType $p.Type -Force | Out-Null
}

Remove-NetFirewallRule -DisplayName GuardianLocal -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName GuardianLocal -Direction Inbound -Protocol TCP -LocalPort $Puerto `
    -RemoteAddress LocalSubnet -Profile Private -Action Allow | Out-Null

$command = "set `"GL_DATA=$datos`"&& set `"PORT=$Puerto`"&& `"$node`" `"$destino\server.js`" --real >> `"$datos\servicio.log`" 2>&1"
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\cmd.exe" -Argument "/d /s /c `"$command`""
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 `
    -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName GuardianLocal -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName GuardianLocal
Start-Sleep -Seconds 3

# Shortcut to the child screen for every account.
Set-Content -Path (Join-Path $env:PUBLIC 'Desktop\Mi tiempo.url') -Encoding ascii -Value '[InternetShortcut]', "URL=http://localhost:$Puerto/"

Write-Host "`nInstalled. Parent panel:  http://<IP-of-this-PC>:$Puerto/interfazpadre"
Get-NetIPAddress -AddressFamily IPv4 | Where-Object PrefixOrigin -in 'Dhcp', 'Manual' |
    ForEach-Object { Write-Host "  http://$($_.IPAddress):$Puerto/interfazpadre" }
$code = Join-Path $datos 'codigo-inicial.txt'
if (Test-Path $code) { Write-Host "Setup code: $(Get-Content $code)" }
Write-Host "Your network must be set to 'Private' for the phone to connect."
