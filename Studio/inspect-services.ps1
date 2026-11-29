$ErrorActionPreference = 'Stop'
$rows = foreach ($name in 'game','proxy','client','console') {
    $status = 'stopped'
    try {
        $file = Join-Path $PSScriptRoot "state/$name.pid.json"
        if (Test-Path -LiteralPath $file) {
            $saved = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
            $worker = Get-Process -Id $saved.Child -ErrorAction SilentlyContinue
            if ($worker -and $saved.ChildStartTicks -and $worker.StartTime.ToUniversalTime().Ticks -eq [long]$saved.ChildStartTicks) { $status='running' }
        }
    } catch { $status='unknown' }
    @{id=$name;status=$status}
}
$databaseStatus='stopped'
try {
    $file=Join-Path $PSScriptRoot 'state/pgdata/postmaster.pid'
    if(Test-Path -LiteralPath $file){
        $lines=Get-Content -LiteralPath $file
        $databaseProcess=Get-Process -Id ([int]$lines[0]) -ErrorAction SilentlyContinue
        if($databaseProcess -and $databaseProcess.ProcessName -eq 'postgres'){
            $started=[DateTimeOffset]::new($databaseProcess.StartTime.ToUniversalTime()).ToUnixTimeSeconds()
            if([Math]::Abs($started-[long]$lines[2]) -le 5){$databaseStatus='running'}
        }
    }
}catch{$databaseStatus='unknown'}
$rows+=@{id='database';status=$databaseStatus}
ConvertTo-Json -InputObject @($rows) -Compress
