# SkipEra

Chrome Manifest V3 extension that automates Coursera module completion, rebuilt on [Framework5](https://github.com/NativeCompute/Framework5).

## Features

- **Course Runner (`Control`)**: Start/stop auto-completion on `*://*.coursera.org/*`, live connection detection, one-click script reconnect (no page reload needed), and real-time session counts (`Videos`, `Marked`, `Next`).
- **Session Log (`Activity`)**: Chronological log of skipped videos, completed items, page advances, and runner state changes with empty state and clear button.
- **Preferences (`Settings`)**: Toggle video skipping, reading completion, and auto-advance; tune settle and next-item delays with Framework5 sliders; live accent switching (`orange`, `lime`, `blue`, `pink`, `yellow`); navbar unsaved-changes guard (`Discard` / `Save`).
- **Self-contained Framework5 UI**: Dark-mode-first concentric widgets, carved icon pills, glass bottom navbar, subtle halftone backdrop, and self-hosted fonts/icons under `vendor/framework5/` (zero external network calls).

## Install (Unpacked)

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this repository folder.
4. Open a Coursera course lesson and click the **SkipEra** icon.

## Structure

- `manifest.json` — MV3 manifest (`activeTab`, `scripting`, `storage`)
- `content.js` — Coursera automation script with session telemetry and runtime messaging
- `popup.html`, `popup.css`, `popup.js` — Framework5-based popup interface
- `icons/` — Extension icons (`16`, `48`, `128`)
- `vendor/framework5/` — Vendored Framework5 CSS, JS, fonts, and licenses
