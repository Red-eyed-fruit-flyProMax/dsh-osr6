# 一键解压安装（Windows）
#
# 用法：右键此文件 → 使用 PowerShell 运行
#   或：powershell -ExecutionPolicy Bypass -File install.ps1
#
# 作用：把当前目录复制到 %LOCALAPPDATA%\DSH-plugins\dsh-osr6ai2
#       然后打印需要交给 DSH 的安装命令。

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$name = 'dsh-osr6ai2'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $env:LOCALAPPDATA ("DSH-plugins\" + $name)

Write-Host ""
Write-Host "  dsh-osr6ai2 安装助手" -ForegroundColor Cyan
Write-Host "  ------------------------------"

# 校验文件
$need = @('package.json', 'index.js', 'client.js', 'helper.ps1', 'cordis.patch.yml')
$missing = $need | Where-Object { -not (Test-Path (Join-Path $here $_)) }
if ($missing) {
    Write-Host ("  缺少文件: " + ($missing -join ', ')) -ForegroundColor Red
    exit 1
}

# 复制
if (Test-Path $dest) {
    Write-Host ("  目标已存在，覆盖更新: " + $dest) -ForegroundColor Yellow
}
New-Item -ItemType Directory -Path $dest -Force | Out-Null
Copy-Item (Join-Path $here '*') $dest -Recurse -Force

Write-Host ("  已复制到: " + $dest) -ForegroundColor Green
Write-Host ""
Write-Host "  下一步，在 DSH 里让 AI 执行：" -ForegroundColor Cyan
Write-Host ""
Write-Host ("    install_bundle  target = link:" + ($dest -replace '\\', '/')) -ForegroundColor White
Write-Host ""
Write-Host "  装完让 AI 用 list_plugins 确认下面这条是 active：" -ForegroundColor Cyan
Write-Host "    include:osr6ai2  (dsh-osr6ai2)" -ForegroundColor White
Write-Host ""
Write-Host "  注意：同一个 COM 口同时只能被一个程序占用。" -ForegroundColor DarkYellow
Write-Host ""
