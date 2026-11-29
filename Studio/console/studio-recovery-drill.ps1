param([Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{48}$')][string]$RunId)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$state = Join-Path $root 'state'
$records = Join-Path $state 'recovery-drills'
$leasePath = Join-Path $records 'current.json'
$receiptPath = Join-Path $records "$RunId.json"
$runLockPath = Join-Path $records "$RunId.lock"
$clusterPath = Join-Path $records 'scratch'
$dataPath = Join-Path $clusterPath 'pgdata'
$binPath = Join-Path $root 'runtime/postgresql/pgsql/bin'
$port = 55682
$database = 'mu_restore_drill'
$dbUser = 'studio_recovery'
$address = '127.0.0.1'
$connection = @('-h',$address,'-p',"$port",'-U',$dbUser,'-w')

function Read-OrdinaryJson([string]$Path) {
    $file = Get-Item -LiteralPath $Path
    if ($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'The recovery record is not an ordinary file.'
    }
    Get-Content -LiteralPath $Path -Raw | ConvertFrom-Json -DateKind String
}
function Assert-OrdinaryDirectory([string]$Path) {
    $directory = Get-Item -LiteralPath $Path
    if (!$directory.PSIsContainer -or ($directory.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'The recovery folder is not an ordinary directory.'
    }
}
function Listeners {
    @(Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue | Where-Object { $_.RemotePort -eq 0 -and $_.RemoteAddress -in @('0.0.0.0','::') })
}
function Start-PostgresProcess([string]$Executable, [string[]]$Arguments, [string]$Credential = '') {
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = Join-Path $binPath $Executable
    $info.WorkingDirectory = $clusterPath
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    foreach ($variable in @($info.Environment.Keys | Where-Object { $_ -match '^PG' })) {
        [void]$info.Environment.Remove($variable)
    }
    if ($Credential) { $info.Environment['PGPASSWORD'] = $Credential }
    foreach ($argument in $Arguments) { $info.ArgumentList.Add($argument) }
    $process = [Diagnostics.Process]::Start($info)
    @{ process = $process; output = $process.StandardOutput.ReadToEndAsync(); errors = $process.StandardError.ReadToEndAsync() }
}
function Invoke-Postgres([string]$Executable, [string[]]$Arguments, [string]$Credential = '', [int]$Timeout = 45000) {
    $child = Start-PostgresProcess $Executable $Arguments $Credential
    try {
        if (!$child.process.WaitForExit($Timeout)) {
            $child.process.Kill()
            [void]$child.process.WaitForExit(5000)
            throw 'A recovery command timed out.'
        }
        if ($child.process.ExitCode -ne 0) { throw 'A recovery command failed.' }
        $child.output.GetAwaiter().GetResult().Trim()
    } finally { $child.process.Dispose() }
}
function Query([string]$DatabaseName, [string]$Sql) {
    Invoke-Postgres 'psql.exe' ($connection + @('-d',$DatabaseName,'-X','-At','-v','ON_ERROR_STOP=1','-c',$Sql)) $password
}
function Get-OwnedPostmaster {
    $pidFile = Join-Path $dataPath 'postmaster.pid'
    $postmasterId = [int](Get-Content -LiteralPath $pidFile -TotalCount 1)
    if ($postmasterId -eq $server.process.Id) { return $postmasterId }
    # Windows PostgreSQL can re-execute the postmaster with a restricted access token.
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$postmasterId"
    if ($process.ParentProcessId -ne $server.process.Id -or $process.Name -ne 'postgres.exe') {
        throw 'The isolated PostgreSQL child could not be verified.'
    }
    return $postmasterId
}
function Assert-Target([string]$DatabaseName) {
    $socket = @(Listeners)
    if ($server.process.HasExited -or $socket.Count -ne 1 -or $socket[0].LocalAddress -ne $address -or $socket[0].OwningProcess -ne (Get-OwnedPostmaster)) {
        throw 'The isolated PostgreSQL socket could not be verified.'
    }
    $identity = (Query $DatabaseName "SELECT current_database(), current_setting('data_directory'), host(inet_server_addr()), inet_server_port();").Split('|')
    if ($identity.Count -ne 4 -or $identity[0] -cne $DatabaseName -or ([IO.Path]::GetFullPath($identity[1]) -ne $dataPath) -or $identity[2] -cne $address -or $identity[3] -ne "$port") {
        throw 'The PostgreSQL session is outside the isolated recovery target.'
    }
}

Assert-OrdinaryDirectory $state
Assert-OrdinaryDirectory $records
$claim = Read-OrdinaryJson $leasePath
if ($claim.schemaVersion -ne 1 -or $claim.id -cne $RunId -or $claim.ownerId -cnotmatch '^[0-9a-f]{64}$' -or
    $claim.principalId -notmatch '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' -or
    $claim.configurationId -notmatch '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' -or
    $claim.startedAt -isnot [string] -or $claim.backup.name -cnotmatch '^openmu-[0-9]{8}-[0-9]{6}\.dump$' -or
    $claim.backup.sha256 -cnotmatch '^[0-9a-f]{64}$' -or $claim.backup.tableCount -isnot [long] -or $claim.backup.tableCount -lt 1 -or
    $claim.backup.sizeBytes -isnot [long] -or $claim.backup.sizeBytes -lt 1) { throw 'Invalid recovery lease.' }
[void][DateTimeOffset]::Parse($claim.startedAt)
$runLock = [IO.File]::Open($runLockPath, 'CreateNew', 'Write', 'None')
$backupLock = $null
$clusterOwned = $false
$server = $null
$verified = $false
$cleaned = $true
$restoredTables = $null
$phase = 'preflight'
try {
    if (Test-Path -LiteralPath $receiptPath) { throw 'A receipt for this run already exists.' }
    $local = Read-OrdinaryJson (Join-Path $state 'local.json')
    if ($local.DatabasePort -isnot [long] -or $local.DatabasePort -lt 1 -or $local.DatabasePort -gt 65535 -or $local.DatabasePort -eq $port) {
        throw 'The isolated port must be distinct from the game database port.'
    }
    if (@(Listeners).Count -ne 0 -or (Test-Path -LiteralPath $clusterPath)) { throw 'The recovery target is not empty.' }
    $verification = Read-OrdinaryJson (Join-Path $state 'restore-verification.json')
    if ($verification.status -cne 'verified' -or $verification.comparison -cne 'all_saved_rows' -or $verification.cleanupComplete -ne $true -or
        $verification.backupName -cne $claim.backup.name -or $verification.tableCount -ne $claim.backup.tableCount -or
        $verification.backupSha256 -ne $claim.backup.sha256) { throw 'The approved backup changed.' }
    $backups = Join-Path $state 'backups'
    Assert-OrdinaryDirectory $backups
    $backup = Get-Item -LiteralPath (Join-Path $backups $claim.backup.name)
    if ($backup.PSIsContainer -or ($backup.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'The backup is not an ordinary file.' }
    $backupLock = [IO.File]::Open($backup.FullName, 'Open', 'Read', 'Read')
    $verifiedHash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($backupLock))
    if ($backupLock.Length -ne $claim.backup.sizeBytes -or $verifiedHash -ne $claim.backup.sha256) { throw 'The backup does not match its approved SHA-256.' }

    $phase = 'isolated_setup'
    [void](New-Item -ItemType Directory -Path $clusterPath)
    $clusterOwned = $true
    $cleaned = $false
    $password = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $passwordPath = Join-Path $clusterPath 'postgres-initial-password.txt'
    try {
        [IO.File]::WriteAllText($passwordPath,$password)
        $null = Invoke-Postgres 'initdb.exe' @('-D',$dataPath,'-U',$dbUser,'--auth=scram-sha-256',"--pwfile=$passwordPath",'-E','UTF8','--no-locale')
    } finally { if (Test-Path -LiteralPath $passwordPath) { Remove-Item -LiteralPath $passwordPath -Force } }

    $server = Start-PostgresProcess 'postgres.exe' @('-D',$dataPath,'-h',$address,'-p',"$port")
    $readyBy = [Diagnostics.Stopwatch]::StartNew()
    do {
        if ($server.process.HasExited) { throw 'The isolated PostgreSQL failed to start.' }
        $socket = @(Listeners)
        if ($socket.Count -gt 0) { break }
        Start-Sleep -Milliseconds 200
    } while ($readyBy.Elapsed.TotalSeconds -lt 15)
    Assert-Target 'postgres'
    $null = Invoke-Postgres 'createdb.exe' ($connection + @('-T','template0',$database)) $password
    Assert-Target $database
    if ((Query $database "SELECT count(*) FROM pg_tables WHERE schemaname <> 'information_schema' AND schemaname NOT LIKE 'pg_%';") -ne '0') {
        throw 'The scratch database was not empty.'
    }
    $phase = 'restore'
    $null = Invoke-Postgres 'pg_restore.exe' ($connection + @('--single-transaction','--exit-on-error','--no-owner','--no-privileges','--no-tablespaces','-d',$database,$backup.FullName)) $password 70000
    Assert-Target $database
    $restoredTables = [int](Query $database "SELECT count(*) FROM pg_tables WHERE schemaname <> 'information_schema' AND schemaname NOT LIKE 'pg_%';")
    $openMuTables = Query $database 'SELECT to_regclass(''data."Account"'') IS NOT NULL AND to_regclass(''data."Character"'') IS NOT NULL AND to_regclass(''config."GameConfiguration"'') IS NOT NULL;'
    if ($restoredTables -ne $claim.backup.tableCount -or $openMuTables -ne 't') {
        throw 'The restored OpenMU table inventory does not match verification.'
    }
    $verified = $true
} catch {
    Write-Output "Recovery drill failed during $phase."
} finally {
    if ($backupLock) { $backupLock.Dispose() }
    try {
        if ($server -and !$server.process.HasExited) {
            $null = Get-OwnedPostmaster
            $null = Invoke-Postgres 'pg_ctl.exe' @('-D',$dataPath,'-m','fast','-w','-t','12','stop') '' 17000
            if (!$server.process.WaitForExit(4000)) { throw 'PostgreSQL shutdown could not be confirmed.' }
        }
        if ($clusterOwned) {
            # Keep the scratch content and lease for inspection if shutdown or socket ownership is ambiguous.
            if ((Test-Path -LiteralPath (Join-Path $dataPath 'postmaster.pid')) -or @(Listeners).Count -ne 0) {
                throw 'PostgreSQL is still present on the isolated target.'
            }
            Assert-OrdinaryDirectory $clusterPath
            $resolvedCluster = (Resolve-Path -LiteralPath $clusterPath).Path
            if ($resolvedCluster -ne $clusterPath -or $resolvedCluster -ne (Join-Path (Resolve-Path -LiteralPath $records).Path 'scratch')) {
                throw 'The isolated cluster path could not be verified for cleanup.'
            }
            Remove-Item -LiteralPath $resolvedCluster -Force -Recurse
            $cleaned = !(Test-Path -LiteralPath $clusterPath)
        }
    } catch { $cleaned = $false }
    finally { if ($server) { $server.process.Dispose() } }
    try {
        $outcome = if (!$cleaned) { 'cleanup_required' } elseif ($verified) { 'verified' } else { 'failed' }
        $receipt = [ordered]@{
            schemaVersion = 1; id = $claim.id; ownerId = $claim.ownerId; principalId = $claim.principalId
            configurationId = $claim.configurationId; startedAt = $claim.startedAt; backup = $claim.backup
            finishedAt = [DateTimeOffset]::UtcNow.ToString('o'); outcome = $outcome
            restoredTables = $(if ($outcome -eq 'verified') { $restoredTables } else { $null }); cleanupComplete = $cleaned
        }
        $temporaryReceipt = "$receiptPath.tmp"
        [IO.File]::WriteAllText($temporaryReceipt, ($receipt | ConvertTo-Json -Depth 5))
        [IO.File]::Move($temporaryReceipt,$receiptPath)
        if ($cleaned -and (Read-OrdinaryJson $leasePath).id -ceq $RunId) { Remove-Item -LiteralPath $leasePath }
        Write-Output "Recovery drill result: $outcome"
    } finally {
        $runLock.Dispose()
        Remove-Item -LiteralPath $runLockPath -Force
    }
}
if (!$verified -or !$cleaned) { exit 1 }
