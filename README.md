# WebRTC Signal Desk

A local web dashboard for turning Chrome WebRTC dumps into troubleshooting signals. It is inspired by the RTCStats dump importer and accepts the same extensionless files Chrome downloads.

## Start

Open `index.html` directly, or run:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080/`.

Drop in any of these files:

- `webrtc_internals_dump`
- `webrtc_internals_dump.gz`
- `rtcstats_dump`
- `rtcstats_dump.gz`

## What it adds

The dashboard summarizes packet loss, RTT, inbound and outbound bitrate, frame drops, RTP media reports, candidate route details, and available timelines. It also produces short troubleshooting observations and a copyable diagnosis.

All parsing happens locally in the browser. Nothing is uploaded.
