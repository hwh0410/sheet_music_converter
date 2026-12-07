$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $Root
if ($env:OS -ne 'Windows_NT') { throw 'Build requires Windows' }
if (-not (Get-Command uv -ErrorAction SilentlyContinue)) { throw 'Install uv first' }
uv venv --python 3.12 .venv-packaging
if ($LASTEXITCODE -ne 0) { throw 'Failed to create venv' }
$Python = Join-Path $Root '.venv-packaging\Scripts\python.exe'
uv pip install --python $Python -r requirements-desktop.txt 'pyinstaller>=6.0,<7'
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
$Icon = Join-Path $Root 'build\PianoScoreStudio.ico'
New-Item -ItemType Directory -Force -Path (Split-Path $Icon) | Out-Null
& $Python -c "from PIL import Image; im=Image.open('packaging/assets/icon_dock.png').convert('RGBA'); im.save(r'$Icon', sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])"
if ($LASTEXITCODE -ne 0) { throw 'Icon conversion failed' }
$Args = @(
    '-m', 'PyInstaller', '--noconfirm', '--clean', '--windowed', '--onedir',
    '--name', 'Piano Score Studio', '--icon', $Icon,
    '--add-data', 'templates;templates', '--add-data', 'static;static',
    '--add-data', 'packaging/assets/logo_transparent.png;assets',
    '--collect-all', 'webview', '--hidden-import', 'editor_plugin',
    '--hidden-import', 'midi_first', '--hidden-import', 'midi_first_export',
    '--hidden-import', 'midi_first_commit', 'desktop_windows.py'
)
& $Python @Args
if ($LASTEXITCODE -ne 0) { throw 'PyInstaller build failed' }
$Exe = Join-Path $Root 'dist\Piano Score Studio\Piano Score Studio.exe'
if (-not (Test-Path $Exe)) { throw 'EXE missing' }
Write-Host "Windows app: $Exe"
