param([switch]$Activar, [switch]$Restaurar, [Parameter(Mandatory)][string]$Estado)
$ErrorActionPreference = 'Stop'
# Cloudflare for Families: blocks malware and adult content.
$familia = '1.1.1.3', '1.0.0.3', '2606:4700:4700::1113', '2606:4700:4700::1003'

if ($Activar) {
    $adapters = Get-NetAdapter -Physical | Where-Object Status -eq 'Up'
    if (-not (Test-Path $Estado)) {
        $previous = @(foreach ($a in $adapters) {
            $static = @()
            foreach ($stack in 'Tcpip', 'Tcpip6') {
                $key = "HKLM:\SYSTEM\CurrentControlSet\Services\$stack\Parameters\Interfaces\$($a.InterfaceGuid)"
                $value = (Get-ItemProperty $key -ErrorAction SilentlyContinue).NameServer
                if ($value) { $static += $value -split '[ ,]+' }
            }
            @{ index = $a.ifIndex; servers = @($static) }
        })
        ConvertTo-Json -InputObject $previous -Depth 3 | Set-Content $Estado -Encoding utf8
    }
    foreach ($a in $adapters) { Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses $familia }
}

if ($Restaurar -and (Test-Path $Estado)) {
    foreach ($a in @(Get-Content $Estado -Raw | ConvertFrom-Json)) {
        Set-DnsClientServerAddress -InterfaceIndex $a.index -ResetServerAddresses
        if (@($a.servers).Count) { Set-DnsClientServerAddress -InterfaceIndex $a.index -ServerAddresses $a.servers }
    }
    Remove-Item $Estado
}
Clear-DnsClientCache
