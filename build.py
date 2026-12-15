from pathlib import Path
import base64

root = Path(__file__).resolve().parent
frame = (root / 'frame.html').read_text()
for token, path in {
    'DISPLAY': 'fonts/barlow-condensed-bold.woff', 'BODY': 'fonts/dm-sans.woff',
    'ENGINE': 'engine.js', 'SCENE': 'scene.js', 'BOARD': 'board.js', 'CLIENT': 'client.js',
}.items():
    source = root / path
    value = base64.b64encode(source.read_bytes()).decode() if source.suffix == '.woff' else source.read_text()
    frame = frame.replace('@@' + token + '@@', value)
licenses = [root / 'fonts' / name for name in ('Barlow-Condensed-OFL.txt', 'DM-Sans-OFL.txt')]
frame = frame.replace('@@FONT_LICENSES@@', '\n\n'.join(path.read_text() for path in licenses))
(root / 'index.html').write_text(frame)
