param([string]$Port = 'COM4')

# OSR6 serial relay: owns the COM port and forwards stdin lines to it.
# ASCII only: Windows PowerShell reads .ps1 as ANSI without a BOM.
$ErrorActionPreference = 'Stop'

try {
    $sp = New-Object System.IO.Ports.SerialPort $Port, 115200, 'None', 8, 'One'
    $sp.DtrEnable = $false
    $sp.RtsEnable = $false
    $sp.Open()
} catch {
    [Console]::Out.WriteLine('ERR ' + $_.Exception.Message)
    [Console]::Out.Flush()
    exit 1
}

[Console]::Out.WriteLine('READY ' + $Port)
[Console]::Out.Flush()

try {
    while ($true) {
        $line = [Console]::In.ReadLine()
        if ($null -eq $line) { break }
        $t = $line.Trim()
        if ($t -eq '') { continue }
        if ($t -eq '__CLOSE__') { break }
        try {
            $sp.WriteLine($t)
        } catch {
            [Console]::Out.WriteLine('ERR ' + $_.Exception.Message)
            [Console]::Out.Flush()
        }
    }
} finally {
    try { $sp.Close() } catch { }
    try { $sp.Dispose() } catch { }
}
