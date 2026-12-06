# Shares this project's docs folder READ-ONLY, so the helper on another PC can read the manuals
# (MANUAL_ASSISTANT_PLAN.md section 18; HELPER_SETUP.txt part A). Run it once, on the PC that has the
# manuals, in PowerShell opened as Administrator:
#
#     powershell -ExecutionPolicy Bypass -File tools\helper\share_manuals.ps1
#
# It makes ONE change: a share named asv-docs (or -Name), with read access only. It does not change the
# network profile or the firewall; it says whether they are ready, and what to do if not.
# To stop sharing:  Remove-SmbShare -Name asv-docs

param([string]$Name = "asv-docs")
$ErrorActionPreference = "Stop"

$docs = (Resolve-Path (Join-Path $PSScriptRoot "..\..\docs")).Path
$me = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "Run this in PowerShell opened as Administrator (right-click PowerShell > Run as administrator)."
    exit 1
}

$have = Get-SmbShare -Name $Name -ErrorAction SilentlyContinue
if ($have) {
    if ($have.Path -ne $docs) {
        Write-Host "A share named $Name already exists, for $($have.Path). Run this again with -Name <another name>."
        exit 1
    }
    Write-Host "Already shared: \\$env:COMPUTERNAME\$Name is $docs"
} else {
    New-SmbShare -Name $Name -Path $docs -ReadAccess "Everyone" -Description "ASV manuals, read-only, for the helper" | Out-Null
    Write-Host "Shared, read-only: \\$env:COMPUTERNAME\$Name is $docs"
}
$access = Get-SmbShareAccess -Name $Name | Where-Object { $_.AccessRight -ne "Read" -and $_.AccessControlType -eq "Allow" }
if ($access) { Write-Host "NOTE: the share also allows more than reading, to: $($access.AccountName -join ', ')" }

# Ready? Reported only - these are changed in Windows' own settings (HELPER_SETUP.txt part A, steps 1-2).
$profiles = Get-NetConnectionProfile | Where-Object { $_.IPv4Connectivity -ne "Disconnected" }
foreach ($p in $profiles) {
    if ($p.NetworkCategory -eq "Public") {
        Write-Host "NOT READY: the network '$($p.Name)' is Public. Make it Private: Settings > Network & internet > $($p.InterfaceAlias) > Network profile type."
    } else {
        Write-Host "ok: the network '$($p.Name)' is $($p.NetworkCategory)."
    }
}
# "@FirewallAPI.dll,-28502" is the File and Printer Sharing group, whatever language Windows is in.
$smb = Get-NetFirewallRule -Group "@FirewallAPI.dll,-28502" -ErrorAction SilentlyContinue |
    Where-Object { $_.Enabled -eq "True" -and $_.Direction -eq "Inbound" -and ($_.Profile.ToString() -match "Private|Any") }
if ($smb) {
    Write-Host "ok: file and printer sharing is allowed through the firewall on private networks."
} else {
    Write-Host "NOT READY: file and printer sharing is off for private networks. Control Panel > Network and Sharing Center > Change advanced sharing settings > Private networks > File and printer sharing: On."
}
