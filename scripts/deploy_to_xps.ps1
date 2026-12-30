param(
    [string]$HostIp = "192.168.1.190",
    [string]$User = "mrdvck"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$Target = "$User@$HostIp"
$RemoteDir = "/home/$User/bc_research_intel"

Write-Host "Checking SSH connectivity to $Target..."
ssh -o ConnectTimeout=6 -o BatchMode=yes $Target "echo XPS_OK"
if ($LASTEXITCODE -ne 0) {
    throw "Cannot reach $Target over SSH. Wake the XPS server or pass -HostIp <current-ip>."
}

Write-Host "Creating remote directory layout at $RemoteDir..."
ssh $Target "mkdir -p $RemoteDir/pipeline $RemoteDir/scripts $RemoteDir/logs"
if ($LASTEXITCODE -ne 0) { throw "Failed to create remote directories." }

Write-Host "Copying pipeline/, scripts/xps_run_daily.sh, and .env.local..."
scp -r (Join-Path $RepoRoot "pipeline\*") "${Target}:${RemoteDir}/pipeline/"
if ($LASTEXITCODE -ne 0) { throw "Failed to copy pipeline/." }

scp (Join-Path $RepoRoot "scripts\xps_run_daily.sh") "${Target}:${RemoteDir}/scripts/xps_run_daily.sh"
if ($LASTEXITCODE -ne 0) { throw "Failed to copy xps_run_daily.sh." }

$EnvLocal = Join-Path $RepoRoot ".env.local"
if (-not (Test-Path $EnvLocal)) {
    throw "Missing local .env.local at $EnvLocal"
}
scp $EnvLocal "${Target}:${RemoteDir}/.env.local"
if ($LASTEXITCODE -ne 0) { throw "Failed to copy .env.local." }

Write-Host "Setting permissions, creating Python venv, installing requirements, and registering 06:00 cron..."
$RemoteSetup = @"
set -euo pipefail
chmod 600 '$RemoteDir/.env.local'
sed -i 's/\r$//' '$RemoteDir/scripts/xps_run_daily.sh'
chmod +x '$RemoteDir/scripts/xps_run_daily.sh'
rm -rf '$RemoteDir/pipeline/__pycache__'
if [ ! -d '$RemoteDir/.venv' ]; then
  python3 -m venv '$RemoteDir/.venv'
fi
source '$RemoteDir/.venv/bin/activate'
pip install --upgrade pip
pip install -r '$RemoteDir/pipeline/requirements.txt'
CRON_LINE='0 6 * * * $RemoteDir/scripts/xps_run_daily.sh # bc-research-daily'
EXISTING_CRON=`$(crontab -l 2>/dev/null || true)
FILTERED_CRON=`$(printf '%s\n' "`$EXISTING_CRON" | grep -v '# bc-research-daily' || true)
{
  if [ -n "`$FILTERED_CRON" ]; then
    printf '%s\n' "`$FILTERED_CRON"
  fi
  printf '%s\n' "`$CRON_LINE"
} | crontab -
echo "=== Installed crontab ==="
crontab -l | grep 'bc-research-daily'
"@

ssh $Target $RemoteSetup
if ($LASTEXITCODE -ne 0) { throw "Remote XPS setup failed." }

Write-Host "XPS deployment complete! Run a smoke test with:"
Write-Host "  ssh $Target '$RemoteDir/scripts/xps_run_daily.sh --limit 3'"
