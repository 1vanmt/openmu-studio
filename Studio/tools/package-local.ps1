# Requires PowerShell 7 and Git. This script packages only committed source.
[CmdletBinding(DefaultParameterSetName = 'Build')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Build')][string]$OpenMuRepository,
    [Parameter(Mandatory, ParameterSetName = 'Build')][string]$OpenMuRevision,
    [Parameter(ParameterSetName = 'Build')][string]$OpenMuBase = '83a0d956f19e1d87a384312e5bf92279c0daada1',
    [Parameter(ParameterSetName = 'Build')][string]$StudioRevision = 'HEAD',
    [Parameter(Mandatory, ParameterSetName = 'Verify')][switch]$Verify,
    [Parameter(Mandatory)][string]$Archive
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$portableTests = @('contemporary', 'game-data', 'item-icons', 'recipe-attempt-planner',
    'recipe-settings', 'studio-community', 'world-events', 'world-spawn-terrain',
    'studio-recipes-by-item', 'ancient-set-overview', 'guild-leadership', 'studio-item-diagnostic', 'openmu-endpoint', 'session-store', 'ban-reasons', 'stats-reset', 'logs', 'logs-ops', 'services', 'openmu-launcher', 'openmu-launcher-view', 'studio-backup-export', 'admins', 'studio-navigation', 'plugins', 'post-json', 'studio-session-check', 'operation-journal', 'operation-manual', 'studio-pending-audit', 'history-recovery', 'cash-shop-coins', 'studio-accounts-read', 'system-activity', 'world-bridge', 'world-management', 'shop-management', 'shop-review', 'world-model', 'definitions-model', 'plugin-writes', 'compensation-ledger', 'economy-bundles', 'castle-siege-model', 'account-actions', 'character-management', 'management-model', 'item-creation', 'equipment-harmony', 'equipment-sockets', 'kundun-batch', 'request-policy', 'account-admin', 'guild-membership', 'cash-shop-product') |
    ForEach-Object { "console/$_.test.ts" }
$testFixtures = @('console/shop-test-fixtures.ts', 'console/item-fixtures.ts')
$releaseEntries = @('Studio/docs/resources.md', 'Studio/docs/privacy.md', 'Studio/licenses/OpenMU-MIT.txt') +
    @(($portableTests + $testFixtures) | ForEach-Object { "Studio/$_" })

function Invoke-Git([string]$Repository, [string[]]$Arguments) {
    & git -C $Repository @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Git failed while running $($Arguments[0])." }
}

function Get-ContentHash([IO.Compression.ZipArchiveEntry]$Entry) {
    $stream = $Entry.Open()
    $sha = [Security.Cryptography.SHA256]::Create()
    try { -join ($sha.ComputeHash($stream) | ForEach-Object { $_.ToString('x2') }) }
    finally { $sha.Dispose(); $stream.Dispose() }
}

function Get-RelativePath([string]$Root, [string]$Path) {
    $prefix = [IO.Path]::GetFullPath($Root).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
    $full = [IO.Path]::GetFullPath($Path)
    if (-not $full.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) { throw 'A packaged file is outside the bundle folder.' }
    return $full.Substring($prefix.Length)
}

function Test-Bundle([string]$ZipPath) {
    $zip = [IO.Compression.ZipFile]::OpenRead($ZipPath)
    try {
        $entries = [Collections.Generic.Dictionary[string, IO.Compression.ZipArchiveEntry]]::new(
            [StringComparer]::OrdinalIgnoreCase)
        foreach ($entry in $zip.Entries) {
            $name = $entry.FullName
            if ($name -notmatch '^(manifest\.json|Studio/[a-zA-Z0-9_. /-]+|OpenMU/(LICENSE|studio-openmu\.patch))$' -or
                $name -match '(^|/)(\.|\.\.)(/|$)|[ .](/|$)|//|(^|/)(\.git|state|runtime|logs|node_modules)(/|$)' -or
                $name -match '\.(private\.|env$)|\.(exe|dll|bmd|att|dump|log)$' -or
                $entries.ContainsKey($name)) {
                throw "Unexpected archive path: $name"
            }
            $entries.Add($name, $entry)
        }
        foreach ($required in 'manifest.json', 'Studio/console/server.ts', 'Studio/console/public/studio/index.html',
            'Studio/docs/local-setup.md', 'Studio/examples/local.example.json', 'OpenMU/LICENSE', 'OpenMU/studio-openmu.patch') {
            if (!$entries.ContainsKey($required)) { throw "Missing archive entry: $required" }
        }
        $manifestStream = [IO.StreamReader]::new($entries['manifest.json'].Open())
        try { $manifest = $manifestStream.ReadToEnd() | ConvertFrom-Json }
        finally { $manifestStream.Dispose() }
        if ($manifest.format -notin 1, 2 -or @($manifest.files).Count -ne $zip.Entries.Count - 1 -or
            $manifest.studioCommit -cnotmatch '^[a-f0-9]{40}$' -or
            $manifest.openMuCommit -cnotmatch '^[a-f0-9]{40}$' -or
            $manifest.openMuBase -cnotmatch '^[a-f0-9]{40}$' -or
            $manifest.openMuTree -cnotmatch '^[a-f0-9]{40}$') {
            throw 'The manifest has an invalid format.'
        }
        if ($manifest.format -eq 2) {
            foreach ($required in $releaseEntries) {
                if (!$entries.ContainsKey($required) -or $entries[$required].FullName -cne $required) {
                    throw "Missing archive entry: $required"
                }
            }
        }
        [void]$entries.Remove('manifest.json')
        foreach ($file in $manifest.files) {
            $name = [string]$file.path
            if (!$entries.ContainsKey($name) -or $entries[$name].FullName -cne $name -or
                ($file.bytes -ne $entries[$name].Length) -or ($file.sha256 -cne (Get-ContentHash $entries[$name]))) {
                throw "The archive does not match its manifest: $name"
            }
            [void]$entries.Remove($name)
        }
        return $manifest
    }
    finally { $zip.Dispose() }
}

$destination = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Archive)
if ($Verify) {
    $verified = Test-Bundle $destination
    Write-Output "Verified $(@($verified.files).Count) files. Studio $($verified.studioCommit), OpenMU $($verified.openMuCommit)."
    return
}

if (Test-Path -LiteralPath $destination) { throw 'Choose a new archive filename.' }
$studio = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$openmu = (Resolve-Path -LiteralPath $OpenMuRepository).Path
$studioCommit = Invoke-Git $studio @('rev-parse', '--verify', "$StudioRevision^{commit}")
$nativeCommit = Invoke-Git $openmu @('rev-parse', '--verify', "$OpenMuRevision^{commit}")
$baseCommit = Invoke-Git $openmu @('rev-parse', '--verify', "$OpenMuBase^{commit}")
$nativeTree = Invoke-Git $openmu @('rev-parse', '--verify', "$nativeCommit^{tree}")
Invoke-Git $openmu @('merge-base', '--is-ancestor', $baseCommit, $nativeCommit)
$nativePaths = Invoke-Git $openmu @('diff', '--name-only', '--no-renames', $baseCommit, $nativeCommit, '--')
foreach ($path in $nativePaths) {
    if ($path -notmatch '^(src/|tests/|docs-website/docs/)[a-zA-Z0-9_./-]+\.(cs|csproj|css|js|json|md|razor|resx|ts)$' -or
        $path -match '(^|/)(appsettings|ConnectionSettings)[^/]*$') {
        throw "Review the OpenMU path before packaging: $path"
    }
}

$excludedScripts = @('acquisition-http-check', 'atlas-live-check', 'check', 'clean-game-accounts',
    'fenrir-check', 'inspect', 'live-check', 'prepare-maps', 'setup', 'test-fixture', 'validate', 'validation-sources')
$consoleFiles = Invoke-Git $studio @('ls-tree', '-r', '--name-only', $studioCommit, '--', 'console/') |
    Where-Object {
        $_ -match '^console/[^/]+\.(ts|ps1)$' -and $_ -notmatch '(\.test|-test-fixtures)\.ts$' -and
        [IO.Path]::GetFileNameWithoutExtension($_) -notin $excludedScripts
    }
$studioFiles = @('README.md', 'docs/local-setup.md', 'docs/local-setup.en.md', 'docs/resources.md', 'docs/privacy.md', 'examples/local.example.json',
    'licenses/OpenMU-MIT.txt', 'licenses/Cinzel-OFL.txt', 'inspect-services.ps1', 'tools/package-local.ps1', 'tools/setup-local.ps1', 'console/public') +
    @($consoleFiles) + @($portableTests) + $testFixtures
foreach ($row in (Invoke-Git $studio (@('ls-tree', '-r', $studioCommit, '--') + $studioFiles))) {
    if (!$row.StartsWith('100644 blob ') -or
        ($row -match '\tconsole/public/' -and $row -notmatch '\.(css|html|js)$' -and $row -notmatch '\tconsole/public/studio/fonts/[a-z0-9-]+\.ttf$')) {
        throw "Review the Studio archive entry: $row"
    }
}

$scratch = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ("studio-bundle-" + [Guid]::NewGuid()))
try {
    $contents = (New-Item -ItemType Directory -Path (Join-Path $scratch.FullName 'contents')).FullName
    $nativeFolder = (New-Item -ItemType Directory -Path (Join-Path $contents 'OpenMU')).FullName
    $studioZip = Join-Path $scratch.FullName 'studio.zip'
    $licenseZip = Join-Path $scratch.FullName 'license.zip'
    $patch = Join-Path $nativeFolder 'studio-openmu.patch'
    Invoke-Git $studio (@('archive', '--format=zip', '--prefix=Studio/', "--output=$studioZip", $studioCommit, '--') + $studioFiles)
    Invoke-Git $openmu @('archive', '--format=zip', "--output=$licenseZip", $nativeCommit, '--', 'LICENSE')
    [IO.Compression.ZipFile]::ExtractToDirectory($studioZip, $contents)
    [IO.Compression.ZipFile]::ExtractToDirectory($licenseZip, $nativeFolder)
    Invoke-Git $openmu @('diff', '--binary', '--full-index', '--no-ext-diff', '--no-textconv', '--no-color',
        "--output=$patch", $baseCommit, $nativeCommit, '--')

    $previousIndex = $env:GIT_INDEX_FILE
    try {
        $env:GIT_INDEX_FILE = Join-Path $scratch.FullName 'openmu.index'
        Invoke-Git $openmu @('read-tree', $baseCommit)
        Invoke-Git $openmu @('apply', '--cached', '--whitespace=nowarn', '--', $patch)
        if ((Invoke-Git $openmu @('write-tree')) -cne $nativeTree) {
            throw 'The OpenMU patch did not reconstruct the pinned source tree.'
        }
    }
    finally { $env:GIT_INDEX_FILE = $previousIndex }

    $files = Get-ChildItem -LiteralPath $contents -File -Recurse | Sort-Object FullName | ForEach-Object {
        [ordered]@{
            path = (Get-RelativePath $contents $_.FullName).Replace('\', '/')
            bytes = $_.Length
            sha256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        }
    }
    $manifestJson = [ordered]@{
        format = 2
        studioCommit = $studioCommit
        openMuBase = $baseCommit
        openMuCommit = $nativeCommit
        openMuTree = $nativeTree
        files = @($files)
    } | ConvertTo-Json -Depth 4
    [IO.File]::WriteAllText((Join-Path $contents 'manifest.json'), $manifestJson, [Text.UTF8Encoding]::new($false))

    $candidate = Join-Path $scratch.FullName 'candidate.zip'
    # Entry names always use '/', which Windows PowerShell 5.1 does not do on its own.
    $zip = [IO.Compression.ZipFile]::Open($candidate, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($file in Get-ChildItem -LiteralPath $contents -File -Recurse | Sort-Object FullName) {
            $entryName = (Get-RelativePath $contents $file.FullName).Replace('\', '/')
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $entryName)
        }
    }
    finally { $zip.Dispose() }
    [void](Test-Bundle $candidate)
    [IO.File]::Copy($candidate, $destination)
    Get-FileHash -LiteralPath $destination -Algorithm SHA256
}
finally {
    $temporaryPath = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\', '/')
    if ($scratch.Parent.FullName -eq $temporaryPath -and $scratch.Name -match '^studio-bundle-[a-f0-9-]{36}$') {
        Remove-Item -LiteralPath $scratch.FullName -Recurse -Force
    }
}
