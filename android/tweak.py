#!/usr/bin/env python3
"""Adjust the generated Capacitor Android project for AstroCompass.
Usage: tweak.py ANDROID_DIR VERSION_CODE VERSION_NAME ICON_PNG"""
import glob, os, re, shutil, struct, sys, zlib

root, vcode, vname, icon = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
main = os.path.join(root, 'app', 'src', 'main')
LT = chr(60)  # written this way so the file has no raw XML tags

def edit(path, fn):
    with open(path, encoding='utf-8') as f: s = f.read()
    t = fn(s)
    assert t != s, 'no change made to ' + path
    with open(path, 'w', encoding='utf-8') as f: f.write(t)

# 1. Permissions (location for GPS, vibrate for the "aligned" buzz) and portrait-only activity.
perms = ''.join(f'    {LT}uses-permission android:name="android.permission.{p}" />\n'
                for p in ('ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'VIBRATE'))
def manifest(s):
    s = s.replace(LT + '/manifest>', perms + LT + '/manifest>', 1)
    return s.replace(LT + 'activity\n', LT + 'activity\n            android:screenOrientation="portrait"\n', 1)
edit(os.path.join(main, 'AndroidManifest.xml'), manifest)

# 2. Keep the screen on while the app is open.
act = glob.glob(os.path.join(main, 'java', '**', 'MainActivity.java'), recursive=True)[0]
pkg = re.search(r'package ([\w.]+);', open(act).read()).group(1)
with open(act, 'w') as f:
    f.write(f'''package {pkg};

import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    @Override
    public void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }}
}}
''')

# 3. Black splash screen (protects night vision), black launch background.
def png(w, h, rgb):
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
black = png(16, 16, (0, 0, 0))
for p in glob.glob(os.path.join(main, 'res', 'drawable*', 'splash.png')):
    open(p, 'wb').write(black)
def styles(s):
    bars = ''.join('\n        ' + LT + f'item name="{k}">@android:color/black' + LT + '/item>'
                   for k in ('android:statusBarColor', 'android:navigationBarColor', 'android:windowBackground'))
    s = s.replace('@null' + LT + '/item>', '@null' + LT + '/item>' + bars, 1)
    return s.replace('@drawable/splash' + LT + '/item>',
                     '@drawable/splash' + LT + '/item>\n        ' + LT + 'item name="windowSplashScreenBackground">@android:color/black'
                     + LT + '/item>\n        ' + LT + 'item name="android:statusBarColor">@android:color/black' + LT + '/item>'
                     + '\n        ' + LT + 'item name="android:navigationBarColor">@android:color/black' + LT + '/item>', 1)
edit(os.path.join(main, 'res', 'values', 'styles.xml'), styles)

# 4. App icon: use the AstroCompass icon everywhere (drop the adaptive-icon XML that points at Capacitor's logo).
shutil.rmtree(os.path.join(main, 'res', 'mipmap-anydpi-v26'), ignore_errors=True)
for d in glob.glob(os.path.join(main, 'res', 'mipmap-*dpi')):
    for name in ('ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png'):
        shutil.copyfile(icon, os.path.join(d, name))

# 5. Version.
edit(os.path.join(root, 'app', 'build.gradle'),
     lambda s: re.sub(r'versionName "[^"]*"', f'versionName "{vname}"',
                      re.sub(r'versionCode \d+', f'versionCode {vcode}', s)))
print('tweaked', root, 'version', vcode, vname)
