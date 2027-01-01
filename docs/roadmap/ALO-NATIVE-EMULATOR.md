# Alo Native — isolated x86_64 visual review APK

This is a proposed separate emulator build, not a Play Store release. The normal ARM64 APK/AAB workflow, production-shaped package ID `app.lovable.nosypushup`, application namespace, signing setup, and tracked `app.json` are unchanged.

## Why an independent build

Pixel_6a Android 37.1 is an x86_64 AVD. The existing Expo plugin adds the ARM64-only Gradle ABI filter; passing an x86_64 Gradle flag alone does not remove that filter. The isolated emulator target supplies its own ABI filter and changes only the generated applicationId to `app.lovable.nosypushup.emulator`. Kotlin modules stay in the original namespace. Its build-only label, version name (for example `1.0.15-emulator.123`), version code and APK artifact are separate from ARM64.

The `Alo Expo Emulator` workflow runs on Native package PRs, or explicitly via workflow dispatch on the chosen current source ref. It does not run on ordinary Web-only PRs or automatically duplicate a merge build. In a disposable checkout it tests shared/native modules, builds one x86_64 APK, verifies the APK's actual applicationId, version, included native ABI, packaged JavaScript, native modules, permissions and launcher, and uploads a checksum and source-commit metadata. No AAB, installation, production publish, new credential or paid infrastructure is part of this target. The test signing certificate is not a production certificate and update continuity is not promised.

## No real accounts or external services

The emulator overlay is only written inside an explicitly selected emulator CI job. The tracked production entrypoint and Supabase client remain unchanged. The generated APK has no Internet permission, no browser/URI deep-link intent filters, no real Google/password enrollment, no production Supabase client, no Mira provider and no real health/camera/microphone/notification permission. All server-style writes and authentication methods of the local synthetic fixture are refused. The APK verifier examines the actual merged manifest and JavaScript bundle, not just configuration.

The test menu opens the real native `Welcome` screen (only visual login) or the real native `Shell` with a deterministic synthetic account, local training/health values and two test chat messages. The fixture is explicitly marked offline, and the marker can be hidden for screenshots. No actual user session, account history, live external links, payment, AI generation, or database access is tested or implied. Local UI state belongs only to the separate emulator installation.

## Actual device comparison checklist — pending

1. Confirm the already-authorized **isolated** AVD is online (`adb devices -l` shows `device`, not `offline`) and choose its exact emulator serial. Check `adb -s SERIAL shell getprop ro.product.cpu.abi` = `x86_64`. Never use an ambiguous device target or install on a real phone. Do not repair/reset/wipe an offline AVD without permission.
2. Use the exact green GitHub emulator APK and verify its `build-info.json` source SHA, applicationId and SHA-256. A successful ARM64 build is not an x86_64 install. Do not install/replace the production package. If a previous isolated test install has a different test certificate, report the conflict; do not silently uninstall or clear its data.
3. On the isolated AVD check actual size/density, font scaling, system insets and keyboard, for example 1080 × 2400 at density 420 corresponds to about 411 logical dp wide before content insets. Capture the native Welcome, Mira, Apps/Dock, Nexus and selected training/health views in light/dark. Use the same synthetic screen state, locale, font scale, logical viewport and visible areas in the Web reference.
4. Save actual screenshots separately; compare measured layout and visible interaction outcomes (login visual only, local navigation, keyboard, scrolling, motion, contrast and accessibility). Include a screenshot proving the package is the offline fixture before hiding the test marker for comparison. No claim of 1:1 design, actual installation, performance, signing continuity or feature parity until concrete device checks pass. Leave the existing physical device and production data untouched.

Evidence before Android build: pure profile/overlay tests, synthetic query/write refusals, and APK-parser tests. A real compiled x86_64 package and screenshot evidence still require this proposed workflow and the authorized online emulator.
