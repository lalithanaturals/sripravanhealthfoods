#!/bin/sh
# Copies the app into the website folder: ./build.sh SOURCE TARGET
set -e
v=$(sed -n "s/.*VERSION='\([0-9.]*\)'.*/\1/p" "$1/app.js" | head -1)
sed "s#<script src=\"app.js\"></script>#<script type=\"module\" src=\"web.js?v=$v\"></script>#" "$1/index.html" > "$2/index.html"
cp "$1/app.js" "$2/app.js"; printf '{"latest":"%s"}\n' "$v" > "$2/version.json"; echo "built $v"
