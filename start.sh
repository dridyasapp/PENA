#!/bin/sh
# Jalankan aplikasi di komputer sendiri: http://localhost:8000
cd "$(dirname "$0")"
echo "Buka http://localhost:8000 di browser. Tekan Ctrl+C untuk berhenti."
python3 -m http.server 8000 || python -m http.server 8000
