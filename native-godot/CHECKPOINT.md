# Ta-Koro native experiment

Branch `experiment/godot-vertical-slice` from `207a42d`. The current Claude source controls geometry and gameplay. Compare images to 0.30.0 at `2541464`, retaining the overhauled village.

## M1 — native export

Linux x86_64, official Godot 4.7.2 (ed1daf0bf) on PATH, OpenJDK 21, curl, unzip, Python 3. Use a private, absolute ANDROID_HOME, accept applicable SDK terms and run `tools/sdk.sh`. The platform-tools latest URL is mutable, so keep the verified archive or review its checksum on changes. Existing SDK users can instead supply `GODOT_ANDROID_TEMPLATE` and Build Tools 36.1.0. Run `tools/export.sh mobile` and `tools/export.sh compat` here. Each creates its own staged project and package under build/apk. Local test signing key stays under ignored build/. Keep the same key for upgrades. Never distribute it. Different package IDs preserve the original app and saves.

Minimal ARM64 release exported, APK v2/v3 signature and 16 KiB zipalign checked. AAPT2 reads min SDK 24, target 36 and launcher alias. The stock template may warn about a missing optional themed icon. This is static validation only. No Android device is attached.
