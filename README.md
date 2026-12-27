# A Dark Web
Needs Node 20+, and [mkcert](https://github.com/FiloSottile/mkcert) for trusted local certificates.

## Run on localhost
    npm install
    mkcert -install && mkdir -p certs
    mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 127.0.0.1
    export NEXT_TELEMETRY_DISABLED=1
    export ADW_TOKEN=$(openssl rand -hex 32); echo $ADW_TOKEN
    npm run dev          # open https://localhost:3000 and paste the token

Production: `npm run build && npm start`. On Windows, use WSL.

## Run on your LAN (example host 192.168.1.5)
    mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 192.168.1.5
    HOST=0.0.0.0 ALLOWED_ORIGINS=https://localhost:3000,https://192.168.1.5:3000 npm start

Install the mkcert root CA (`mkcert -CAROOT`, `rootCA.pem` only, never `rootCA-key.pem`) on other devices.
Firewall the port to your LAN and never port-forward it.

## Structure
    server.ts            HTTPS + WebSocket server, device probes
    devices.json         your devices (edit hosts and ports)
    types/system.ts      message, device and intent types
    lib/                 crypto.ts, intents.ts
    hooks/               useEncryptedSocket.ts, useVoiceCommand.ts
    store/useStore.ts    Zustand state
    components/          Terminal.tsx, VoiceVisualizer.tsx, security/SecurityGate.tsx
    workers/             streamWorker.ts (socket and encryption)
    app/                 layout, page, styles

## Limits
- **Netlify** hosts only the dashboard page. It does not run `server.ts`, so pairing, devices and live logs work only when you run the server yourself.
- **Lock** only blocks the node inside this console. Real remote lock/disconnect needs an agent on each device.
- **CPU/RAM** are real for the host running the server ("workstation"); others show n/a without an agent.
- **Ping** is a TCP connection check to the listed port, not ICMP.
- **Voice** runs only with on-device recognition (recent Chrome, may need the English language pack). Otherwise type commands.
- **Fonts** are downloaded from Google at build time, then served locally.
- The app encryption relies on TLS for delivering the page itself. Anyone with the token has full access.

## Lock screen
Before starting: `export ADW_PASSWORD='at least 12 characters'` and optionally `export ADW_PHRASE='your spoken passphrase'`.
- Server-checked: pairing token, password (scrypt, 5 tries then 60s block) and passphrase.
- Face scan runs in the browser only, needs the experimental `FaceDetector` API, and is skipped without it. It is not identity verification and can be bypassed.
- The passphrase is matched as text. It is not speaker recognition.
- No fingerprint authentication.

## Load testing
Unlock, then press **Run load test** (50,000 events). In DevTools Performance, check for long tasks over 50ms while scrolling and filtering.
The stream keeps the newest 5,000 events and renders only visible rows. Export covers those 5,000. No performance figures have been measured.
For many devices, limit concurrent probes and virtualize the device list first; neither is done yet.
