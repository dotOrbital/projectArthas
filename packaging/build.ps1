# Builds dist\projectArthas-setup-<version>.exe: builds frontend\dist, PyInstaller bundles app + wow-dungeon-grader, Inno Setup wraps it.
# Needs Python (or uv), Node 22+ (npm), and Inno Setup 6 (winget install JRSoftware.InnoSetup). Run from anywhere.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

$version = (Select-String -Path pyproject.toml -Pattern '^version = "(.+)"').Matches[0].Groups[1].Value

# 1. Build offline React + Tailwind + bundled .woff2 frontend
Write-Host "Building frontend bundle..."
if (-not (Test-Path "frontend\node_modules")) {
    npm --prefix frontend ci
    if ($LASTEXITCODE) { throw "npm ci failed" }
}
npm --prefix frontend run build
if ($LASTEXITCODE) { throw "frontend build failed" }

# 2. Private venv so the build never touches the system Python's packages
$venv = Join-Path $PSScriptRoot ".venv"
$hasUv = [bool](Get-Command uv -ErrorAction SilentlyContinue)
if (-not (Test-Path "$venv\Scripts\python.exe")) {
    if ($hasUv) {
        uv venv --python 3.13 $venv
        if ($LASTEXITCODE) { throw "uv venv failed" }
    } else {
        $sysPy = @(
            "$env:LOCALAPPDATA\Python\bin\python.exe",
            (Get-Command python -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
        ) | Where-Object { $_ -and (Test-Path $_) -and ($_ -notlike "*\WindowsApps\*") } | Select-Object -First 1
        if (-not $sysPy) { $sysPy = "python" }
        & $sysPy -m venv $venv
        if ($LASTEXITCODE) { throw "python -m venv failed" }
    }
}
$deps = @("PyQt6>=6.6", "pywebview>=5.3", "pystray>=0.19", "Pillow>=10.0", "pyinstaller")
if ($hasUv) {
    uv pip install --python "$venv\Scripts\python.exe" --quiet $deps
} else {
    & "$venv\Scripts\python.exe" -m pip install --quiet --upgrade $deps
}
if ($LASTEXITCODE) { throw "dependency install failed" }

# 3. PyInstaller bundle (collecting pythonnet / clr_loader / webview DLLs + frontend\dist + wow-dungeon-grader)
& "$venv\Scripts\pyinstaller.exe" --noconfirm --clean --windowed --name projectArthas `
    --collect-all webview --collect-all pythonnet --collect-all clr_loader `
    --add-data "..\frontend\dist;dips_score\web_dist" `
    --add-data "..\packages\wow-dungeon-grader;packages\wow-dungeon-grader" `
    --add-data "..\src\dips_score\ui\fonts;dips_score\ui\fonts" `
    --add-data "..\pyproject.toml;." `
    --add-data "..\src\dips_score\ui\icon.ico;dips_score\ui" --icon "$root\src\dips_score\ui\icon.ico" `
    --paths src --distpath build\pyinstaller --workpath build\pyinstaller-work --specpath build `
    projectArthas.pyw
if ($LASTEXITCODE) { throw "PyInstaller failed" }

# 4. Frozen smoke-check before wrapping installer
& "$root\build\pyinstaller\projectArthas\projectArthas.exe" --self-test
if ($LASTEXITCODE) { throw "Frozen --self-test failed" }

$iscc = @("$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe", "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw "Inno Setup 6 not found: winget install JRSoftware.InnoSetup" }
& $iscc /Q "/DAppVersion=$version" packaging\projectArthas.iss
if ($LASTEXITCODE) { throw "Inno Setup failed" }
Write-Host "Built dist\projectArthas-setup-$version.exe"
