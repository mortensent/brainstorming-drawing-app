#!/usr/bin/env bash
# Publish the signed release to the existing private Tailscale download services.
set -euo pipefail
cd "$(dirname "$0")/.."
tools="${ANDROID_HOME:?Set ANDROID_HOME}/build-tools/35.0.0"
apk=android/app/build/outputs/apk/release/Linkboard.apk
feed="$HOME/mockups/linkboard-updates"
downloads="$HOME/.local/share/linkboard-download"
mkdir -p "$feed" dist
test -d "$downloads"
cert() {
  "$tools/apksigner" verify --print-certs "$1" | grep 'certificate SHA-256 digest'
}
signer=$(cert "$apk")
test "$signer" = "$(cert "$downloads/Linkboard-1.14.apk")" || { echo 'Unexpected release signer' >&2; exit 1; }
"$tools/aapt" dump badging "$apk" | sed -n '1p' > dist/package.txt
python3 - "$apk" "$downloads" "$feed" <<'PY'
import base64, hashlib, json, os, re, shutil, sys, zipfile
from pathlib import Path
apk, downloads, feed = map(Path, sys.argv[1:])
match = re.match(r"package: name='app\.linkboard\.editor' versionCode='(\d+)' versionName='(\d+\.\d+(?:\.\d+)?)'", Path('dist/package.txt').read_text())
if not match:
    sys.exit('Unexpected package or version')
code, version = match.groups()
with zipfile.ZipFile(apk) as z:
    for asset in ('index.html','sidequest/index.html','floorplan/index.html','plotline/index.html','partlist/index.html','guidebook/index.html','link/index.html','apps.json'):
        if z.read('assets/public/'+asset) != (Path('app')/asset).read_bytes():
            sys.exit('Stale asset: '+asset)
manifest = feed/'latest.json'
release = dict(version=version, code=int(code), bytes=apk.stat().st_size,
               sha256=base64.b64encode(hashlib.sha256(apk.read_bytes()).digest()).decode())
if manifest.exists():
    old=json.loads(manifest.read_text())
    if release != old and release['code'] <= old['code']:
        sys.exit('Increment the version before publishing')
name = 'Linkboard-'+version+'.apk'
for directory in (Path('dist'), downloads, feed):
    target=directory/name
    if target.exists() and target.read_bytes()!=apk.read_bytes():
        sys.exit('Release already exists: '+str(target))
    temp=directory/(name+'.part')
    shutil.copyfile(apk,temp)
    os.replace(temp,target)
temp=feed/'latest.tmp'
temp.write_text(json.dumps(release)+'\n')
os.replace(temp,manifest)
print('https://programming.tail26ef5.ts.net:5100/linkboard-updates/'+name)
PY
