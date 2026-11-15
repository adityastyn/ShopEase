# Creates the GitHub repo (if needed) and pushes ShopEase. Optionally adds the Jenkins webhook.
# Usage:  powershell -ExecutionPolicy Bypass -File push-to-github.ps1 [-WebhookIp <ec2-public-ip>]
param([string]$WebhookIp = "", [string]$Message = "Update ShopEase")
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
$log = Join-Path $PSScriptRoot 'push-log.txt'
function Log($m) { Write-Host $m; Add-Content -Path $log -Value $m }
Set-Content -Path $log -Value "=== $(Get-Date) ==="
try {
  $token = (Get-Content "$HOME\Desktop\GH Token.txt" -Raw).Trim()
  $h = @{ Authorization = "token $token"; Accept = 'application/vnd.github+json'; 'User-Agent' = 'ShopEase' }
  $user = (Invoke-RestMethod https://api.github.com/user -Headers $h -ErrorAction Stop).login
  Log "GITHUB_USER=$user"
  try { Invoke-RestMethod "https://api.github.com/repos/$user/ShopEase" -Headers $h -ErrorAction Stop | Out-Null; Log "Repo exists" }
  catch {
    $body = @{ name = 'ShopEase'; private = $false; description = 'Cloud-based e-commerce app with automated CI/CD using AWS, Git, Jenkins and Docker (Nginx blue-green)' } | ConvertTo-Json
    Invoke-RestMethod https://api.github.com/user/repos -Method Post -Headers $h -Body $body | Out-Null
    Log "Repo created"
  }
  if (-not (Test-Path .git)) { git init -b main | Out-Null }
  git config user.name "Aditya Satyanarayanan"
  git config user.email "$user@users.noreply.github.com"
  git config core.autocrlf false
  git add -A
  git diff --cached --quiet
  if ($LASTEXITCODE -ne 0) {
    git commit -q -m $Message -m "Team: Aditya Satyanarayanan (RA2311003011659), Chirag Khodiyar (RA2311003011664)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`nClaude-Session: https://claude.ai/code/session_01No8f2SpUi4KpHqt1EpLz2E"
  }
  $b = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${user}:$token"))
  git -c http.extraHeader="Authorization: Basic $b" push -q -u "https://github.com/$user/ShopEase.git" main 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "git push failed" }
  if (-not (git remote)) { git remote add origin "https://github.com/$user/ShopEase.git" }
  Log "PUSHED https://github.com/$user/ShopEase  commit $(git rev-parse --short HEAD)"
  if ($WebhookIp) {
    $hooks = Invoke-RestMethod "https://api.github.com/repos/$user/ShopEase/hooks" -Headers $h
    foreach ($hk in $hooks) { Invoke-RestMethod "https://api.github.com/repos/$user/ShopEase/hooks/$($hk.id)" -Method Delete -Headers $h | Out-Null }
    $hb = @{ name = 'web'; active = $true; events = @('push'); config = @{ url = "http://${WebhookIp}:8080/github-webhook/"; content_type = 'json'; insecure_ssl = '0' } } | ConvertTo-Json -Depth 4
    Invoke-RestMethod "https://api.github.com/repos/$user/ShopEase/hooks" -Method Post -Headers $h -Body $hb | Out-Null
    Log "WEBHOOK http://${WebhookIp}:8080/github-webhook/"
  }
  Log "DONE"
} catch { Log "ERROR: $_" }
