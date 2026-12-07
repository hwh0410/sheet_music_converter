$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $Root
if ($env:OS -ne 'Windows_NT') { throw 'Build requires Windows' }
if (-not (Get-Command uv -ErrorAction SilentlyContinue)) { throw 'Install uv first' }
uv venv --python 3.12 .venv-packaging
if ($LASTEXITCODE -ne 0) { throw 'Failed to create venv' }
$Python = Join-Path $Root '.venv-packaging\Scripts\python.exe'
uv pip install --python $Python -r requirements-desktop.txt 'pyinstaller>=6.0,<7' 'uv>=0.9,<1'
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
$Icon = Join-Path $Root 'build\PianoScoreStudio.ico'
New-Item -ItemType Directory -Force -Path (Split-Path $Icon) | Out-Null
$iconCode = @'
from PIL import Image, ImageDraw
try:
    with Image.open('packaging/assets/icon_dock.png') as src:
        src.load()
        im = src.convert('RGBA')
except (OSError, ValueError):
    # Damaged original asset should not block the Windows build.
    im = Image.new('RGBA', (512, 512), '#14283c')
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((65,65,447,447), radius=64, fill='#2f91c0')
    d.text((160,225), 'PSS', fill='white')
im.save('build/PianoScoreStudio.ico', sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
'@
& $Python -c $iconCode
if ($LASTEXITCODE -ne 0) { throw 'Icon conversion failed' }
# uv's Windows package supplies standalone uvx.exe. Embed it so end users
# don't need to install uv/Python separately. HOMR downloads its own model
# and inference environment on the first recognition attempt.
$BundledUvx = Join-Path $Root '.venv-packaging\Scripts\uvx.exe'
$BundledUv = Join-Path $Root '.venv-packaging\Scripts\uv.exe'
if (-not (Test-Path $BundledUvx)) { throw 'Missing bundled uvx.exe' }
if (-not (Test-Path $BundledUv)) { throw 'Missing bundled uv.exe (required by uvx.exe)' }
$Args = @(
    '-m', 'PyInstaller', '--noconfirm', '--clean', '--windowed', '--onefile',
    '--name', 'Piano Score Studio', '--icon', $Icon,
    '--add-data', 'templates;templates', '--add-data', 'static;static',
    '--add-data', 'packaging/assets/logo_transparent.png;assets',
    '--add-binary', "$BundledUvx;.", '--add-binary', "$BundledUv;.",
    '--collect-all', 'webview', '--hidden-import', 'tkinter', '--hidden-import', 'editor_plugin',
    '--hidden-import', 'midi_first', '--hidden-import', 'midi_first_export',
    '--hidden-import', 'midi_first_commit', 'desktop_windows.py'
)
& $Python @Args
if ($LASTEXITCODE -ne 0) { throw 'PyInstaller build failed' }
$Exe = Join-Path $Root 'dist\Piano Score Studio.exe'
if (-not (Test-Path $Exe)) { throw 'EXE missing' }
Write-Host "Windows app: $Exe"
