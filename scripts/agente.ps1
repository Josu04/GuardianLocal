# Emits one JSON line every 5 s with console session and processes. Runs as SYSTEM.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -Namespace Gl -Name Wts -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint WTSGetActiveConsoleSessionId();'

while ($true) {
    $all = Get-Process -IncludeUserName
    $data = @{
        consola    = [int][Gl.Wts]::WTSGetActiveConsoleSessionId()
        bloqueadas = @($all | Where-Object ProcessName -eq 'LogonUI' | ForEach-Object { $_.SessionId })
        procesos   = @($all | Where-Object { $_.SessionId -gt 0 -and $_.UserName } |
            ForEach-Object { @{ n = $_.ProcessName; p = $_.Id; s = $_.SessionId; u = $_.UserName } })
    }
    # If the server is gone the pipe is closed: exit instead of staying orphaned.
    try {
        [Console]::Out.WriteLine((ConvertTo-Json $data -Depth 4 -Compress))
        [Console]::Out.Flush()
    } catch { exit }
    Start-Sleep -Seconds 5
}
