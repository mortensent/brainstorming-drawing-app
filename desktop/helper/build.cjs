// Builds LinkboardBluetooth.exe with the C# compiler that comes with Windows. Elsewhere there is nothing to build.
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
if (process.platform !== 'win32') { console.log('The Bluetooth helper is only built on Windows'); process.exit(0); }
const csc = path.join(process.env.windir, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'), out = path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });
execFileSync(csc, ['/nologo', '/optimize+', '/warnaserror+', '/platform:x64', '/target:exe', '/out:' + path.join(out, 'LinkboardBluetooth.exe'), path.join(__dirname, 'Bluetooth.cs')], { stdio: 'inherit' });
