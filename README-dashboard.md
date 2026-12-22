# WebRTC Signal Desk

A standalone local dashboard inspired by the RTCStats dump importer. It accepts the extensionless Chrome files `webrtc_internals_dump`, `rtcstats_dump`, and their gzip versions. It adds diagnosis-oriented summaries on top of the imported reports.

## Run

Open `index.html` directly, or run `python3 -m http.server 8080` in this folder and visit `http://localhost:8080/`.

## Views

- Overview with packet loss, RTT, bitrate, health, and latest stats
- Inbound and outbound RTP tables
- Candidate and transport route details
- Timeline visualization when the dump contains series data
- Local copyable diagnosis

All parsing happens in the browser. No dump is uploaded.
