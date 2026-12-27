#Requires -Version 7.0
# 摸鱼搭子 · Windows 注册 / 卸载。实际运行文件始终在此脚本所在目录。
param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath($PSScriptRoot)
$base = Join-Path $env:USERPROFILE '.gemini\config'
$entry = [IO.Path]::GetFullPath((Join-Path $base 'plugins\moyupals'))
$cfg = Join-Path $base 'config.json'
$local = Join-Path $root 'data'
$records = Join-Path $local 'shortcuts.json'
$main = Join-Path $root 'sidecars\daemon\main.mjs'
$marker = Join-Path $entry '.moyupals-install'
$flag = '--remote-debugging-port=0'
if (Test-Path -LiteralPath $entry) {
    if ((Get-Item -LiteralPath $entry).LinkType -or !(Test-Path -LiteralPath $marker) -or [IO.File]::ReadAllText($marker) -ne $root) {
        throw "目标目录已有其他文件，请核实 $entry"
    }
}
New-Item -Path $local -ItemType Directory -Force | Out-Null
function Write-StarText([string]$File,[string]$Text) {
    $tmp = "$File.$([guid]::NewGuid().ToString('N')).tmp"
    try {
        [IO.File]::WriteAllText($tmp,$Text,[Text.UTF8Encoding]::new($false))
        [IO.File]::Move($tmp,$File,$true)
    } finally {
        if (Test-Path -LiteralPath $tmp) {Remove-Item -LiteralPath $tmp}
    }
}
function Set-StarRegistration([bool]$Enable) {
    if (!(Test-Path -LiteralPath $cfg)) {
        if (!$Enable) {return}
        Write-StarText $cfg '{"plugins":{}}'
    }
    $text = [IO.File]::ReadAllText($cfg)
    $values = $text | ConvertFrom-Json -AsHashtable
    if ($null -eq $values.plugins) { $values.plugins = [ordered]@{} }
    if ($Enable -and $values.plugins['moyupals'].enabled -eq $true) {return}
    $hasDaemon = $values.sidecars -and $values.sidecars.Contains('moyupals/daemon')
    if (!$Enable -and !$values.plugins.Contains('moyupals') -and !$hasDaemon) {return}
    if ($Enable -and !$values.plugins.Contains('moyupals') -and $values.plugins.Count -gt 0 -and [regex]::Matches($text,'"plugins"\s*:\s*\{').Count -eq 1) {
        $new = [regex]::Replace($text,'("plugins"\s*:\s*\{)', '$1' + [Environment]::NewLine + '    "moyupals": { "enabled": true },')
    } else {
        if ($Enable) { $values.plugins['moyupals'] = @{enabled=$true} }
        else {
            $values.plugins.Remove('moyupals')
            if ($values.sidecars) { $values.sidecars.Remove('moyupals/daemon') }
        }
        $new = $values | ConvertTo-Json -Depth 100 -EscapeHandling Default
    }
    $checked = $new | ConvertFrom-Json -AsHashtable
    if ($checked.plugins.Contains('moyupals') -ne $Enable) {throw '插件配置校验失败'}
    if ([IO.File]::ReadAllText($cfg) -cne $text) {throw '配置已被其他进程更新，请重新运行'}
    Write-StarText $cfg $new
}

$shell = New-Object -ComObject WScript.Shell
$launchers = @(
    (Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Antigravity Proxy.lnk'),
    (Join-Path ([Environment]::GetFolderPath('Programs')) 'Antigravity.lnk'),
    (Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Antigravity.lnk')
)
$changed = @()
if (Test-Path -LiteralPath $records) {
    $changed = @(Get-Content -Raw -LiteralPath $records | ConvertFrom-Json -AsHashtable)
}
function Restore-StarShortcuts {
    foreach ($item in $changed) {
        if ($item.path -notin $launchers -or !(Test-Path -LiteralPath $item.path)) {continue}
        $link = $shell.CreateShortcut($item.path)
        if ($link.Arguments -ceq $item.after -and $link.TargetPath -eq $item.target) {
            $link.Arguments = $item.before
            $link.Save()
        }
    }
}

if ($Uninstall) {
    Set-StarRegistration $false
    Restore-StarShortcuts
    if ((Test-Path -LiteralPath $marker) -and $entry -eq (Join-Path $env:USERPROFILE '.gemini\config\plugins\moyupals')) {
        foreach ($file in 'plugin.json','assets\logo.svg','sidecars\daemon\sidecar.json','.moyupals-install') {
            $path = Join-Path $entry $file
            if (Test-Path -LiteralPath $path) {Remove-Item -LiteralPath $path}
        }
        foreach ($folder in 'sidecars\daemon','sidecars','assets','.') {
            $path = [IO.Path]::GetFullPath((Join-Path $entry $folder))
            if ((Test-Path -LiteralPath $path) -and !(Get-ChildItem -LiteralPath $path -Force)) {
                [IO.Directory]::Delete($path,$false)
            }
        }
    }
    Write-Host '已注销摸鱼搭子。下次启动 Antigravity 生效。'
    return
}

$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
& $node $main --check
if ($LASTEXITCODE) {throw '前端检查失败'}
$native = Join-Path (Split-Path -Parent $root) 'desktop\native'
$signal = Join-Path $native 'MoyuPalsSignal.exe'
if (!(Test-Path -LiteralPath $signal)) {
    & $node (Join-Path $native 'build.cjs') MoyuPalsSignal
    if ($LASTEXITCODE) {throw '无法编译插件状态助手'}
}
$tokenFile = Join-Path $local 'adapter-id'
$token = if (Test-Path -LiteralPath $tokenFile) {[IO.File]::ReadAllText($tokenFile)} else {''}
if ($token -cnotmatch '^[a-f0-9]{32}$') {
    $token=[guid]::NewGuid().ToString('N')
    Write-StarText $tokenFile $token
}
$sidecar = [ordered]@{
    command = $signal
    args = @($token)
    restart_policy = 'always'
    display_name = '摸鱼搭子 · MoyuPals'
    description = '三宠互动和当前会话上下文占用'
    has_web_ui = $false
}
New-Item -ItemType Directory -Force -Path $entry | Out-Null
Write-StarText $marker $root
foreach ($folder in 'sidecars\daemon','assets') {
    New-Item -ItemType Directory -Force -Path (Join-Path $entry $folder) | Out-Null
}
Copy-Item -LiteralPath (Join-Path $root 'assets\logo.svg') -Destination (Join-Path $entry 'assets\logo.svg') -Force
Write-StarText (Join-Path $entry 'sidecars\daemon\sidecar.json') ($sidecar | ConvertTo-Json)
Write-StarText (Join-Path $entry 'plugin.json') ([IO.File]::ReadAllText((Join-Path $root 'plugin.json')))

foreach ($file in $launchers) {
    if (!(Test-Path -LiteralPath $file)) {continue}
    $link = $shell.CreateShortcut($file)
    $before = $link.Arguments
    if ($before -match '--remote-debugging-port') {continue}
    $exe = Join-Path $env:LOCALAPPDATA 'Programs\antigravity\Antigravity.exe'
    $isProxy = $link.TargetPath -eq (Join-Path $env:WINDIR 'System32\cmd.exe') -and $before.EndsWith('"' + $exe + '"',[StringComparison]::OrdinalIgnoreCase)
    if (!$isProxy -and $link.TargetPath -ne $exe) {continue}
    $after = ($before + ' ' + $flag).TrimStart()
    $changed = @($changed | Where-Object { $_.path -ne $file })
    $changed += [ordered]@{path=$file; target=$link.TargetPath; before=$before; after=$after}
    Write-StarText $records (ConvertTo-Json -InputObject $changed -Depth 5)
    $link.Arguments = $after
    $link.Save()
    if ($shell.CreateShortcut($file).Arguments -cne $after) {throw '快捷方式参数校验失败'}
}
Set-StarRegistration $true
Write-Host "已登记摸鱼搭子。启动入口 $($changed.Count) 个。运行目录 $root"
