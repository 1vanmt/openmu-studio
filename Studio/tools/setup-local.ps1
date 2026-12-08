# Creates Studio's state/local.json on a new PC. It never overwrites an existing file and
# never prints the password or the key. Works on Windows PowerShell 5.1 and PowerShell 7.
param(
    [string]$AdminUser,
    [string]$ServerName = 'OpenMU',
    [int]$OpenMuPort = 8090
)
$ErrorActionPreference = 'Stop'
$studio = Split-Path -Parent $PSScriptRoot
$state = Join-Path $studio 'state'
$target = Join-Path $state 'local.json'
if (Test-Path -LiteralPath $target) { throw "state/local.json ya existe. No se cambia nada." }
if ($OpenMuPort -lt 1 -or $OpenMuPort -gt 65535) { throw 'El puerto de OpenMU no es valido.' }

function Read-Secret([string]$Prompt) {
    $secure = Read-Host -AsSecureString $Prompt
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}

if (-not $AdminUser) { $AdminUser = Read-Host 'Usuario Administrator de OpenMU (tambien entra a Studio)' }
$password = Read-Secret 'Contrasena de ese usuario'
$key = Read-Secret 'Clave API Operator de OpenMU (MCP)'
if (-not $AdminUser -or -not $password -or -not $key) { throw 'Faltan datos. No se cambia nada.' }

$shell = (Get-Command pwsh -ErrorAction SilentlyContinue).Source
if (-not $shell) { $shell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe' }

New-Item -ItemType Directory -Force -Path $state, (Join-Path $studio 'logs') | Out-Null
$json = [ordered]@{
    ServerName = $ServerName
    AdminUser = $AdminUser
    AdminPassword = $password
    ConsoleApiKey = $key
    PowerShell = $shell.Replace('\', '/')
    ServicePorts = [ordered]@{ game = $OpenMuPort }
} | ConvertTo-Json -Depth 3
# UTF-8 without BOM: Bun cannot read the file with one.
[IO.File]::WriteAllText($target, $json, (New-Object Text.UTF8Encoding($false)))
Write-Output "Listo: state/local.json creado. OpenMU en 127.0.0.1:$OpenMuPort. Inicia Studio con: bun run console/server.ts"
