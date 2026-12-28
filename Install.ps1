#Requires -Version 7.0
[CmdletBinding()]
param(
    [ValidateSet('OpenAI','Claude','Antigravity')]
    [string[]]$Client = @('OpenAI','Claude','Antigravity'),
    [switch]$Uninstall,
    [switch]$PrepareOnly,
    [string]$TranslationPackage,
    [string]$PriorClaudePlugin
)
$ErrorActionPreference = 'Stop'
if ($PrepareOnly -and $Uninstall) {throw '请选择准备文件或卸载其中一项'}
if ($PSVersionTable.PSVersion -ge [version]'7.5') { $PSDefaultParameterValues['ConvertFrom-Json:DateKind']='String' }
$root = [IO.Path]::GetFullPath($PSScriptRoot)
$desktop = Join-Path $root 'desktop'
$shared = Join-Path $root 'shared'
$local = Join-Path $root '.local'
$watcher = Join-Path $desktop 'native\MoyuPalsWatcher.exe'
$legacyWatcher = Join-Path $desktop 'native\FollowCodex.exe'
$electron = Join-Path $desktop 'node_modules\electron\dist\electron.exe'
$shell = New-Object -ComObject WScript.Shell
$startup = [Environment]::GetFolderPath('Startup')
New-Item -ItemType Directory -Force -Path $local | Out-Null

function Write-MoyuJson([string]$Path, $Object) {
    $tmp = "$Path.$([guid]::NewGuid().ToString('N')).tmp"
    try {
        $raw = ConvertTo-Json -InputObject $Object -Depth 100
        [IO.File]::WriteAllText($tmp,$raw,[Text.UTF8Encoding]::new($false))
        [IO.File]::Move($tmp,$Path,$true)
    } finally {
        if (Test-Path -LiteralPath $tmp) {Remove-Item -LiteralPath $tmp}
    }
}

function Set-MoyuBridge([bool]$Enabled) {
    $path = Join-Path $env:USERPROFILE '.claude\settings.json'
    $dir = Join-Path $root 'claude\mod'
    $state = Join-Path $local 'bridge.json'
    if (!(Test-Path -LiteralPath $path)) {
        if (!$Enabled) {return}
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $path) | Out-Null
        Write-MoyuJson $path @{}
    }
    $original = [IO.File]::ReadAllText($path)
    $config = ConvertFrom-Json -InputObject $original -AsHashtable
    if (!$config.env) { $config.env = [ordered]@{} }
    $key = 'CLAUDE_CODE_PLUGIN_DIRS'
    $current = [string]$config.env[$key]
    if ($Enabled) {
        if ($current -eq $dir) {return}
        if ($current -and $PriorClaudePlugin -ne $current) {
            Write-Warning '已保留其他 Claude 插件路径。桌宠可以运行，Claude Code 用量回报未启用。'
            return
        }
        Write-MoyuJson $state @{previous=$current}
        $next = $dir
    } else {
        if ($current -ne $dir -or !(Test-Path -LiteralPath $state)) {return}
        $next = (Get-Content -Raw -LiteralPath $state | ConvertFrom-Json).previous
    }
    if ($current -and $next) {
        $rawPath = ConvertTo-Json -InputObject $current -Compress
        if ([regex]::Matches($original,[regex]::Escape($rawPath)).Count -ne 1) {throw '无法唯一定位插件目录'}
        $updated = $original.Replace($rawPath,(ConvertTo-Json -InputObject $next -Compress))
    } else {
        if ($next) { $config.env[$key]=$next } else { $config.env.Remove($key) }
        $updated = $config | ConvertTo-Json -Depth 100
    }
    if ([string]($updated|ConvertFrom-Json -AsHashtable).env[$key] -ne [string]$next) {throw 'Claude 插件配置检查失败'}
    if ([IO.File]::ReadAllText($path) -cne $original) {throw 'Claude 设置发生变化，请重试'}
    $temp = "$path.$([guid]::NewGuid().ToString('N')).tmp"
    [IO.File]::WriteAllText($temp,$updated,[Text.UTF8Encoding]::new($false))
    [IO.File]::Move($temp,$path,$true)
}

$shortcut = Join-Path $startup 'MoyuPals.lnk'
$names = @('OpenAI','Claude','Antigravity')
$previous = @()
$legacyLinks = @()
if (!$PrepareOnly) {
    if (Test-Path -LiteralPath $shortcut) {
        $entry = $shell.CreateShortcut($shortcut)
        if ($entry.TargetPath -ne $watcher) {throw "启动项已被占用 $shortcut"}
        foreach ($name in $names) {
            if (($entry.Arguments -split '\s+') -contains "--$name") {$previous += $name}
        }
    }
    foreach ($name in 'OpenAI','Claude') {
        $path = Join-Path $startup "MoyuPals $name.lnk"
        if (!(Test-Path -LiteralPath $path)) {continue}
        $entry = $shell.CreateShortcut($path)
        $suffix = if ($name -eq 'Claude') {'--claude'} else {''}
        if ($entry.TargetPath -eq $legacyWatcher -and $entry.Arguments -eq $suffix) {
            $legacyLinks += $path
            $previous += $name
        }
    }
    $marker = Join-Path $env:USERPROFILE '.gemini\config\plugins\moyupals\.moyupals-install'
    if ((Test-Path -LiteralPath $marker) -and [IO.File]::ReadAllText($marker) -eq (Join-Path $root 'antigravity')) {
        $previous += 'Antigravity'
    }
}
$enabled = @($names | Where-Object {
    if ($Client -contains $_) {!$Uninstall} else {$previous -contains $_}
})

function Stop-MoyuLauncher {
    $running = Get-CimInstance Win32_Process -Filter "Name='MoyuPalsWatcher.exe' OR Name='FollowCodex.exe' OR Name='electron.exe'"
    foreach ($job in $running) {
        if ($job.ExecutablePath -in @($watcher,$legacyWatcher)) {
            Stop-Process -Id $job.ProcessId -ErrorAction SilentlyContinue
        }
    }
    foreach ($job in $running) {
        if ($job.ExecutablePath -ne $electron -or $job.CommandLine -notmatch ' --managed\b' -or
            $job.CommandLine -match ' --type=' -or !$job.CommandLine.Contains('"' + $desktop + '"')) {continue}
        # Version 1.1 used separate profiles, so only the shared instance handles --stop.
        if ($job.CommandLine -match ' --(?:openai|antigravity|claude)\b' -and $job.CommandLine -notmatch ' --host-window') {
            Start-Process -FilePath $electron -ArgumentList ('"' + $desktop + '" --stop') -WindowStyle Hidden -Wait
            Wait-Process -Id $job.ProcessId -Timeout 3 -ErrorAction SilentlyContinue
        }
        $alive = Get-CimInstance Win32_Process -Filter "ProcessId=$($job.ProcessId)"
        if ($alive -and $alive.ExecutablePath -eq $electron -and $alive.CommandLine -ceq $job.CommandLine) {
            Stop-Process -Id $job.ProcessId -ErrorAction SilentlyContinue
        }
    }
}

function Set-MoyuLauncher {
    $manual = Join-Path $root '启动摸鱼搭子.lnk'
    $owned = !(Test-Path -LiteralPath $manual) -or $shell.CreateShortcut($manual).TargetPath -eq $watcher
    if ($enabled.Count) {
        $flags = ($enabled | ForEach-Object { '--' + $_.ToLowerInvariant() }) -join ' '
        $link = $shell.CreateShortcut($shortcut)
        $link.TargetPath = $watcher
        $link.WorkingDirectory = $desktop
        $link.Arguments = $flags
        $link.Description = '摸鱼搭子 · 三宠结伴'
        $link.Save()
        if ($shell.CreateShortcut($shortcut).Arguments -ne $flags) {throw '启动项检查失败'}
        if ($owned) {
            $launch = $shell.CreateShortcut($manual)
            $launch.TargetPath = $watcher
            $launch.WorkingDirectory = $desktop
            $launch.Arguments = $flags
            $launch.Description = '重新启动摸鱼搭子，跟随已启用的客户端'
            $launch.Save()
        } else {
            Write-Warning '已保留同名快捷方式。可通过 Windows 启动文件夹中的 MoyuPals 重新打开。'
        }
        Start-Process -FilePath $watcher -ArgumentList $flags -WorkingDirectory $desktop -WindowStyle Hidden
    } else {
        if (Test-Path -LiteralPath $shortcut) {Remove-Item -LiteralPath $shortcut}
        if ($owned -and (Test-Path -LiteralPath $manual)) {Remove-Item -LiteralPath $manual}
    }
    foreach ($path in $legacyLinks) {
        if ($shell.CreateShortcut($path).TargetPath -eq $legacyWatcher) {Remove-Item -LiteralPath $path}
    }
}

if (!$Uninstall -or $enabled.Count) {
    $node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    if ([version]((& $node --version).TrimStart('v')) -lt [version]'22.12.0') {throw '需要 Node.js 22.12 或更新版本'}
    if (!$Uninstall -and ($Client -contains 'OpenAI' -or $Client -contains 'Claude')) {
        $python = (Get-Command python.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
        $modelArgs = @()
        if ($TranslationPackage) { $modelArgs += (Resolve-Path -LiteralPath $TranslationPackage).ProviderPath }
        & $python -I -B -X utf8 (Join-Path $shared 'prepare.py') @modelArgs
        if ($LASTEXITCODE) {throw '本机翻译组件未就绪'}
        $sample = '"Checking the source code."' | & $python -I -B -X utf8 (Join-Path $shared 'worker.py')
        if ($LASTEXITCODE -or ($sample | ConvertFrom-Json).translation -notmatch '[\u4e00-\u9fff]') {throw '本机翻译自检失败'}
        Write-MoyuJson (Join-Path $shared 'runtime.json') @{python=$python}
    }
    if (!$PrepareOnly) {Stop-MoyuLauncher}
    Push-Location -LiteralPath $desktop
    try {
        $ver = (Get-Content package.json -Raw | ConvertFrom-Json).dependencies
        $ready = (Test-Path -LiteralPath $electron) -and (Test-Path -LiteralPath 'node_modules/koffi/package.json') -and
            ((Get-Content 'node_modules/electron/dist/version' -Raw).Trim() -eq $ver.electron) -and
            ((Get-Content 'node_modules/koffi/package.json' -Raw | ConvertFrom-Json).version -eq $ver.koffi)
        if (!$ready) {
            & npm.cmd ci --ignore-scripts --no-audit --no-fund
            if ($LASTEXITCODE) {throw '无法安装桌面依赖'}
            $fileName = "electron-v$($ver.electron)-win32-x64.zip"
            $checksums = Get-Content -LiteralPath 'node_modules/electron/checksums.json' -Raw | ConvertFrom-Json -AsHashtable
            $cached = Get-ChildItem -LiteralPath (Join-Path $env:LOCALAPPDATA 'electron\Cache') -File -Recurse -Filter $fileName -ErrorAction SilentlyContinue |
                Where-Object { (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash -eq $checksums[$fileName] } | Select-Object -First 1
            if ($cached) {
                $pkg = Join-Path $desktop 'node_modules\electron'
                [IO.Compression.ZipFile]::ExtractToDirectory($cached.FullName, (Join-Path $pkg 'dist'))
                [IO.File]::WriteAllText((Join-Path $pkg 'path.txt'), 'electron.exe')
            } else {
                & $node node_modules/electron/install.js
                if ($LASTEXITCODE) {throw '无法安装 Electron'}
            }
            if (!(Test-Path -LiteralPath $electron)) {throw '未找到 Electron 运行程序'}
        }
        & $node native/build.cjs
        if ($LASTEXITCODE) {throw '无法编译窗口助手'}
    } finally {Pop-Location}
} else {Stop-MoyuLauncher}
if ($PrepareOnly) {
    if ($Client -contains 'Antigravity') {
        & $node (Join-Path $root 'antigravity\sidecars\daemon\main.mjs') --check
        if ($LASTEXITCODE) { throw '反重力插件自检失败' }
    }
    Write-Host '构建和检查通过，运行文件已就绪。'
    return
}
if ($Client -contains 'Antigravity') { & (Join-Path $root 'antigravity\install.ps1') -Uninstall:$Uninstall }
if ($Client -contains 'Claude') {Set-MoyuBridge (!$Uninstall)}
Set-MoyuLauncher
if ($enabled.Count) {Write-Host "摸鱼搭子已启用 $($enabled -join ' / ')。共用一个启动项。"}
else {Write-Host '已注销全部客户端。'}
