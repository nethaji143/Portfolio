# Run on an x64 Windows machine with Flutter and Visual Studio C++ tools.
[CmdletBinding(DefaultParameterSetName = 'Direct')]
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^https://[^\s]+$')]
    [string]$PortfolioUrl,

    [Parameter(Mandatory, ParameterSetName = 'Store')]
    [ValidatePattern('^[A-Za-z0-9.-]{3,50}$')]
    [string]$StoreIdentityName,

    [Parameter(Mandatory, ParameterSetName = 'Store')]
    [ValidateNotNullOrEmpty()]
    [string]$StorePublisher,

    [Parameter(Mandatory, ParameterSetName = 'Store')]
    [ValidateNotNullOrEmpty()]
    [string]$StorePublisherDisplayName,

    [Parameter(Mandatory, ParameterSetName = 'Store')]
    [ValidatePattern('^\d+\.\d+\.\d+\.0$')]
    [string]$StoreVersion
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($env:OS -ne 'Windows_NT' -or
    [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
    throw 'Use an x64 Windows PC, VM, or runner for this release script.'
}

function Invoke-Checked {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Command exited with code $LASTEXITCODE."
    }
}

$project = Split-Path -Parent $PSScriptRoot
$flutterProject = Join-Path $project 'flutter'
$packageForStore = $PSCmdlet.ParameterSetName -eq 'Store'

Push-Location $flutterProject
try {
    if (-not (Test-Path 'windows/CMakeLists.txt')) {
        Invoke-Checked flutter @('create', '--platforms=windows', '.')
    }
    if ($packageForStore) {
        Invoke-Checked flutter @('pub', 'add', 'dev:msix:3.18.0')
    }
    Invoke-Checked flutter @('pub', 'get')
    Invoke-Checked flutter @('build', 'windows', '--release', "--dart-define=PORTFOLIO_URL=$PortfolioUrl")

    $release = Join-Path $flutterProject 'build/windows/x64/runner/Release'
    $app = Join-Path $release 'family_portfolio.exe'
    if (-not (Test-Path $app -PathType Leaf) -or
        -not (Test-Path (Join-Path $release 'flutter_windows.dll') -PathType Leaf) -or
        -not (Test-Path (Join-Path $release 'data/flutter_assets') -PathType Container)) {
        throw "Expected Flutter EXE, DLL and app assets in $release."
    }

    $buildId = [guid]::NewGuid().ToString('N').Substring(0, 8)
    $output = Join-Path $project ("dist/windows-x64-{0}-{1}" -f (Get-Date -Format 'yyyyMMdd-HHmmss'), $buildId)
    New-Item -Path $output -ItemType Directory | Out-Null
    $direct = Join-Path $output 'Portfolio-Windows-x64.zip'
    Compress-Archive -Path (Join-Path $release '*') -DestinationPath $direct
    Write-Host "Direct distribution ZIP: $direct"

    if ($packageForStore) {
        Invoke-Checked dart @(
            'run', 'msix:create',
            '--build-windows', 'false',
            '--store',
            '--sign-msix', 'false',
            '--identity-name', $StoreIdentityName,
            '--publisher', $StorePublisher,
            '--publisher-display-name', $StorePublisherDisplayName,
            '--display-name', 'Portfolio',
            '--version', $StoreVersion,
            '--architecture', 'x64',
            '--logo-path', (Join-Path $project 'backend/src/main/resources/static/icons/portfolio-512.png'),
            '--output-path', $output,
            '--output-name', 'Portfolio-Store-x64'
        )
        $msix = Join-Path $output 'Portfolio-Store-x64.msix'
        if (-not (Test-Path $msix -PathType Leaf)) {
            throw "Expected Store MSIX at $msix."
        }
        Write-Host "Unsigned MSIX for Store submission: $msix"
    }

    Get-ChildItem -LiteralPath $output -File | Get-FileHash -Algorithm SHA256
}
finally {
    Pop-Location
}
