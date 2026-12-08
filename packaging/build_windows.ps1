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
from pathlib import Path
from PIL import Image, ImageDraw
import struct

# Always use the actual Piano Score Studio artwork. Previous builds silently
# generated a plain PSS color block if the source icon failed to load.
source = Path('packaging/assets/logo_transparent.png')
if not source.is_file():
    raise SystemExit(f'Official logo is missing: {source}')
with Image.open(source) as original:
    original.load()
    if original.width < 512 or original.height < 512:
        raise SystemExit(f'Logo resolution is too low: {original.size}')
    logo = original.convert('RGBA')

bbox = logo.getchannel('A').getbbox()
if bbox is None:
    raise SystemExit('Official logo is completely transparent')
logo = logo.crop(bbox)
# The opaque navy background makes the original transparent brand artwork
# readable at Windows Explorer's 16x16 and 32x32 icon sizes.
canvas = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
d = ImageDraw.Draw(canvas)
d.rounded_rectangle((34, 34, 990, 990), radius=180, fill='#14283c')
logo.thumbnail((830, 830), Image.Resampling.LANCZOS)
canvas.alpha_composite(logo, ((1024-logo.width)//2, (1024-logo.height)//2))
dest = Path('build/PianoScoreStudio.ico')
canvas.save(dest, format='ICO', sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
with dest.open('rb') as fd:
    header = fd.read(6)
reserved, icon_type, count = struct.unpack('<HHH', header)
if (reserved, icon_type) != (0, 1) or count < 7:
    raise SystemExit(f'Invalid or incomplete Windows ICO: {header!r}')
print(f'Generated official Piano Score Studio Windows icon: {dest} ({count} sizes)')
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
