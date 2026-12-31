#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
javac -d "$dir" android-alo/app/src/main/java/app/alo/nativeapp/NativeProtocol.java android-alo/tests/NativeProtocolTest.java
java -cp "$dir" NativeProtocolTest
