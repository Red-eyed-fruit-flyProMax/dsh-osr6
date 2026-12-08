# dsh-osr6ai2 一键安装（Windows / PowerShell）
#
# 远程安装（一条命令）：
#   irm https://raw.githubusercontent.com/Red-eyed-fruit-flyProMax/dsh-osr6/main/install.ps1 | iex
#
# 本地安装（已下载过仓库）：
#   powershell -ExecutionPolicy Bypass -File install.ps1
#
# 可选参数：
#   -Profile <配置目录>   手动指定 DSH 配置目录（自动找不到时用）
#   -Dest <目录>          指定插件落地目录
#   -NoPnpm               不跑 pnpm，直接建目录链接
#
# 做四件事：下载 → 解压到本地 → 写进 DSH 配置 → 建依赖链接。

# 注意：不能用 param() 块 —— 通过 `irm ... | iex` 管道执行时 param 会被判为语法错误。
# 这里手动解析参数，两种调用方式都支持：
#   powershell -File install.ps1 -Profile X -Dest Y -NoPnpm
#   irm ... | iex          （此时没有参数，全部用默认值）
$ProfileDir = ''
$DestDir = ''
$NoPnpmFlag = $false
for ($i = 0; $i -lt $args.Count; $i++) {
    $a = [string]$args[$i]
    if ($a -eq '-Profile' -and $i + 1 -lt $args.Count) { $ProfileDir = [string]$args[$i + 1]; $i++ }
    elseif ($a -eq '-Dest' -and $i + 1 -lt $args.Count) { $DestDir = [string]$args[$i + 1]; $i++ }
    elseif ($a -eq '-NoPnpm') { $NoPnpmFlag = $true }
    elseif ($a -like '-Profile=*') { $ProfileDir = $a.Substring(9) }
    elseif ($a -like '-Dest=*') { $DestDir = $a.Substring(6) }
}

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

$repoUser = 'Red-eyed-fruit-flyProMax'
$repoName = 'dsh-osr6'
$pkgName = 'dsh-osr6ai2'

function Say($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color }
function Ok($text) { Say ("  [OK] " + $text) 'Green' }
function Warn($text) { Say ("  [!!] " + $text) 'Yellow' }
function Fail($text) { Say ("  [xx] " + $text) 'Red' }

Say ""
Say "  dsh-osr6ai2 一键安装" 'Cyan'
Say "  ------------------------------------"

# ---------------- 1. 拿到插件文件 ----------------
$here = ''
if ($MyInvocation.MyCommand.Path) { $here = Split-Path -Parent $MyInvocation.MyCommand.Path }
$localMode = $false
if ($here -and (Test-Path (Join-Path $here 'package.json')) -and (Test-Path (Join-Path $here 'index.js'))) {
    $localMode = $true
}

if (-not $DestDir) {
    $DestDir = Join-Path $env:LOCALAPPDATA ('DSH-plugins\' + $pkgName)
}

if ($localMode) {
    Say ("  源: 本地目录 " + $here) 'DarkGray'
    if (-not (Test-Path $DestDir)) { New-Item -ItemType Directory -Path $DestDir -Force | Out-Null }
    if ((Resolve-Path $here).Path -ne (Resolve-Path $DestDir).Path) {
        Copy-Item (Join-Path $here '*') $DestDir -Recurse -Force
        Ok ("复制到 " + $DestDir)
    } else {
        Ok "已就位（源和目标是同一个目录）"
    }
} else {
    Say "  源: GitHub（自动挑选可用线路）" 'DarkGray'
    $zip = Join-Path $env:TEMP ('osr6ai2-' + [guid]::NewGuid().ToString('N') + '.zip')
    $templates = @(
        "https://codeload.github.com/{0}/{1}/zip/refs/heads/{2}",
        "https://ghproxy.net/https://github.com/{0}/{1}/archive/refs/heads/{2}.zip",
        "https://ghfast.top/https://github.com/{0}/{1}/archive/refs/heads/{2}.zip",
        "https://gh-proxy.com/https://github.com/{0}/{1}/archive/refs/heads/{2}.zip"
    )
    $urls = @()
    foreach ($branch in @('main', 'master')) {
        foreach ($t in $templates) { $urls += ($t -f $repoUser, $repoName, $branch) }
    }
    $got = $false
    foreach ($u in $urls) {
        try {
            Say ("  尝试 " + $u) 'DarkGray'
            Invoke-WebRequest -Uri $u -OutFile $zip -UseBasicParsing -TimeoutSec 45 -ErrorAction Stop
            $bytes = [System.IO.File]::ReadAllBytes($zip)
            if ($bytes.Length -gt 500 -and $bytes[0] -eq 0x50 -and $bytes[1] -eq 0x4B) { $got = $true; break }
            Say "    不是有效的 zip，跳过" 'DarkGray'
        } catch {
            Say ("    失败: " + $_.Exception.Message.Split("`n")[0]) 'DarkGray'
        }
    }
    if (-not $got) {
        Fail "所有线路都下载失败。"
        Say ""
        Say "  可以手动下载后用本地模式安装：" 'Cyan'
        Say ("    https://github.com/{0}/{1}/archive/refs/heads/main.zip" -f $repoUser, $repoName) 'White'
        Say ("    powershell -ExecutionPolicy Bypass -File install.ps1") 'White'
        Say ""
        exit 1
    }

    $tmp = Join-Path $env:TEMP ('osr6ai2-' + [guid]::NewGuid().ToString('N'))
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    $inner = Get-ChildItem $tmp -Directory | Select-Object -First 1
    if (-not $inner) { Fail "压缩包结构异常"; exit 1 }

    if (-not (Test-Path $DestDir)) { New-Item -ItemType Directory -Path $DestDir -Force | Out-Null }
    Copy-Item (Join-Path $inner.FullName '*') $DestDir -Recurse -Force
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item $zip -Force -ErrorAction SilentlyContinue
    Ok ("解压到 " + $DestDir)
}

foreach ($f in @('package.json', 'index.js', 'client.js', 'helper.ps1', 'cordis.patch.yml')) {
    if (-not (Test-Path (Join-Path $DestDir $f))) { Fail ("缺少 " + $f); exit 1 }
}

# ---------------- 2. 找 DSH 配置目录 ----------------
function Test-ProfileDir($path) {
    if (-not $path) { return $false }
    $pkg = Join-Path $path 'package.json'
    if (-not (Test-Path $pkg)) { return $false }
    try {
        $text = Get-Content $pkg -Raw -Encoding UTF8
        return ($text -match '"bundles"')
    } catch { return $false }
}

if (-not $ProfileDir) {
    $candidates = @()
    if ($env:DSH_PROFILE_DIR) { $candidates += $env:DSH_PROFILE_DIR }
    foreach ($root in @($env:USERPROFILE, $env:APPDATA, $env:LOCALAPPDATA)) {
        if ($root -and (Test-Path $root)) {
            $candidates += (Join-Path $root '.dsh\profiles\desktop')
            $candidates += (Join-Path $root 'DSH\profiles\desktop')
        }
    }
    # 常见自定义位置：<盘>:\<任意目录>\profiles\<配置名>
    foreach ($drive in (Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Name -match '^[C-Z]$' })) {
        $bases = Get-ChildItem $drive.Root -Directory -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -notin @('Windows', 'Program Files', 'Program Files (x86)', 'ProgramData', '$Recycle.Bin') }
        foreach ($b in $bases) {
            $profilesDir = Join-Path $b.FullName 'profiles'
            if (Test-Path $profilesDir) {
                Get-ChildItem $profilesDir -Directory -ErrorAction SilentlyContinue | ForEach-Object { $candidates += $_.FullName }
            }
        }
    }
    foreach ($c in ($candidates | Select-Object -Unique)) {
        if (Test-ProfileDir $c) { $ProfileDir = $c; break }
    }
}

if (-not $ProfileDir -or -not (Test-ProfileDir $ProfileDir)) {
    Warn "没自动找到 DSH 配置目录。"
    Say ""
    Say "  手动指定后重跑（把路径换成你的配置目录）：" 'Cyan'
    Say ("    powershell -ExecutionPolicy Bypass -File install.ps1 -Profile `"D:\你的\profiles\desktop`"") 'White'
    Say ""
    Say "  插件文件已经放好，也可以让 DSH 里的 AI 执行：" 'Cyan'
    Say ("    install_bundle  target = link:" + ($DestDir -replace '\\', '/')) 'White'
    Say ""
    exit 2
}
Ok ("配置目录 " + $ProfileDir)

# ---------------- 3. 写进 profile 的 package.json ----------------
$profilePkgPath = Join-Path $ProfileDir 'package.json'
$backup = $profilePkgPath + '.bak-osr6-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
Copy-Item $profilePkgPath $backup -Force
Say ("  已备份 " + (Split-Path $backup -Leaf)) 'DarkGray'

$linkPath = $DestDir -replace '\\', '/'
$json = Get-Content $profilePkgPath -Raw -Encoding UTF8 | ConvertFrom-Json

if (-not $json.dependencies) {
    $json | Add-Member -NotePropertyName dependencies -NotePropertyValue ([pscustomobject]@{}) -Force
}
$depValue = 'link:' + $linkPath
$changed = $false
if ($json.dependencies.PSObject.Properties.Name -contains $pkgName) {
    if ($json.dependencies.$pkgName -ne $depValue) {
        $json.dependencies.$pkgName = $depValue
        $changed = $true
    }
} else {
    $json.dependencies | Add-Member -NotePropertyName $pkgName -NotePropertyValue $depValue -Force
    $changed = $true
}

if (-not $json.dsh) { $json | Add-Member -NotePropertyName dsh -NotePropertyValue ([pscustomobject]@{}) -Force }
if (-not $json.dsh.profile) { $json.dsh | Add-Member -NotePropertyName profile -NotePropertyValue ([pscustomobject]@{}) -Force }
$bundles = @($json.dsh.profile.bundles)
if ($bundles -notcontains $pkgName) {
    $json.dsh.profile.bundles = @($bundles + $pkgName)
    $changed = $true
}

function Format-Json($value, [int]$level = 0) {
    $pad = '  ' * $level
    $pad2 = '  ' * ($level + 1)
    if ($null -eq $value) { return 'null' }
    if ($value -is [string]) { return (ConvertTo-Json $value -Compress) }
    if ($value -is [bool]) { return ($(if ($value) { 'true' } else { 'false' })) }
    if ($value -is [int] -or $value -is [long] -or $value -is [double] -or $value -is [decimal]) {
        return ([string]$value)
    }
    if ($value -is [System.Collections.IEnumerable] -and -not ($value -is [string])) {
        $items = @($value)
        if ($items.Count -eq 0) { return '[]' }
        $lines = foreach ($item in $items) { $pad2 + (Format-Json $item ($level + 1)) }
        return "[`n" + ($lines -join ",`n") + "`n" + $pad + ']'
    }
    if ($value -is [psobject]) {
        $props = $value.PSObject.Properties | Where-Object { $_.MemberType -in @('NoteProperty', 'Property') }
        if (-not $props) { return '{}' }
        $lines = foreach ($prop in $props) {
            $pad2 + (ConvertTo-Json $prop.Name -Compress) + ': ' + (Format-Json $prop.Value ($level + 1))
        }
        return "{`n" + ($lines -join ",`n") + "`n" + $pad + '}'
    }
    return (ConvertTo-Json $value -Compress)
}

if ($changed) {
    $text = Format-Json $json 0
    [System.IO.File]::WriteAllText($profilePkgPath, $text + "`r`n", (New-Object System.Text.UTF8Encoding($false)))
    Ok "已写入 package.json（依赖 + bundles）"
} else {
    Ok "package.json 里已存在，跳过"
}

# ---------------- 4. 建依赖链接 ----------------
$nodeModules = Join-Path $ProfileDir 'node_modules'
$targetLink = Join-Path $nodeModules $pkgName
$usePnpm = (-not $NoPnpmFlag) -and (Get-Command pnpm -ErrorAction SilentlyContinue)

if ($usePnpm) {
    Say "  跑 pnpm install ..." 'DarkGray'
    Push-Location $ProfileDir
    try {
        & pnpm install --silent 2>&1 | Out-Null
        Ok "pnpm install 完成"
    } catch {
        Warn ("pnpm 失败，改用目录链接: " + $_.Exception.Message.Split("`n")[0])
        $usePnpm = $false
    } finally {
        Pop-Location
    }
}

if (-not $usePnpm) {
    if (-not (Test-Path $nodeModules)) { New-Item -ItemType Directory -Path $nodeModules -Force | Out-Null }
    if (Test-Path $targetLink) {
        $item = Get-Item $targetLink -Force
        if ($item.LinkType) { Remove-Item $targetLink -Force }
        else { Remove-Item $targetLink -Recurse -Force }
    }
    cmd /c mklink /J "$targetLink" "$DestDir" | Out-Null
    if (Test-Path $targetLink) { Ok ("已建立目录链接 " + $targetLink) }
    else { Warn "建立链接失败，请让 DSH 里的 AI 执行 install_bundle" }
}

# ---------------- 5. 收尾 ----------------
Say ""
Say "  装好了。" 'Green'
Say "  下一步：重启 DSH（完全退出再打开），侧边栏会出现「外接躯体」面板。" 'Cyan'
Say ""
Say "  检查清单：" 'Cyan'
Say ("    插件目录   " + $DestDir) 'White'
Say ("    配置目录   " + $ProfileDir) 'White'
Say ("    配置备份   " + (Split-Path $backup -Leaf)) 'DarkGray'
Say ""
Say "  注意：一个 COM 口同时只能被一个程序占用。" 'DarkYellow'
Say "  卸载：从 package.json 删掉依赖和 bundles 里的 dsh-osr6ai2，再删插件目录。" 'DarkGray'
Say ""
