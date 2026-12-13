# Local Russian dictation lab

This optional development-only service uses Vosk Small Russian 0.22 (Apache 2.0) from [the official models page](https://alphacephei.com/vosk/models.html). No app credentials are needed. Setup downloads Vosk and a roughly 45 MB model; microphone clips are short, are processed in memory on the same laptop, are not logged or saved, and are not sent to any external service. No deployment configuration changes are required or intended.

On Windows, run from the project root (PowerShell):

```powershell
$voice = "$HOME\Desktop\igrolet-voice-venv"
if (!(Test-Path "$voice\Scripts\python.exe")) { py -3.13 -m venv $voice }
& "$voice\Scripts\python.exe" -m pip install vosk==0.3.45
$env:IGROLET_VOICE_CACHE = "$env:PUBLIC\Documents\IgrolotVoice"
& "$voice\Scripts\python.exe" .\tools\local-dictation\server.py
```

The cache path avoids a Windows Vosk issue with Cyrillic profile paths. Only the public Russian model is stored there.

Keep it open after `VOICE READY`. In the Vite window only, stop Vite and start it again from this checkout:

```powershell
$env:VITE_LOCAL_DICTATION = 'true'
$env:VITE_USE_PROXY = 'true'
npm.cmd --prefix web run dev -- --host 127.0.0.1 --port 5176 --strictPort
```

Reload the same tab at `http://127.0.0.1:5176/`. Click «Надиктовать», allow the microphone, speak, then click «Остановить». At most 12 seconds are captured. A transcript appears in the current field without submitting it. Keep the game server and model moderator running separately. This fallback does not run from a public site, direct phone or LAN address.
