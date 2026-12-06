#!/bin/bash
# Builds the Windows app (x64 and ARM64) into ../dist/. Needs the .NET 10 SDK; runs on macOS, Linux or Windows (Git Bash).
# On Windows you can also just run: dotnet publish -c Release -r win-x64
set -euo pipefail
cd "$(dirname "$0")"

OUT="../dist"
mkdir -p "$OUT"
for RID in win-x64 win-arm64; do
  dotnet publish -c Release -r "$RID" -o "$OUT/$RID" -p:EnableWindowsTargeting=true --nologo
  rm -f "$OUT/CohhVOD-Windows-${RID#win-}.zip"
  (cd "$OUT/$RID" && zip -q "../CohhVOD-Windows-${RID#win-}.zip" CohhVOD.exe)
done
ls -lh "$OUT"/CohhVOD-Windows-*.zip
