#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

output=${1:-"$PWD/dist"}
version=$(awk -F '"' '/^version = / {print $2; exit}' Cargo.toml)
export MACOSX_DEPLOYMENT_TARGET=11.0
build=$(mktemp)
trap 'rm -f "$build"' EXIT
package=$(cargo pkgid --locked --package awcc)
cargo build --locked --release --message-format=json-render-diagnostics > "$build"
while IFS= read -r message; do
    case "$message" in
        *"\"package_id\":\"$package\""*)
            case "$message" in
                *'"reason":"build-script-executed"'*)
                    ui=$(printf '%s\n' "$message" | plutil -extract out_dir raw -o - -)/ui
                    ;;
                *'"reason":"compiler-artifact"'*'"name":"awcc"'*)
                    binary=$(printf '%s\n' "$message" | plutil -extract executable raw -o - -)
                    ;;
            esac
            ;;
    esac
done < "$build"
arch=$(lipo -archs "$binary")
name="Alienware Command Center"
app="$output/$name.app"
archive="$output/AWCC-$version-$arch.zip"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
install -m 755 "$binary" "$app/Contents/MacOS/AWCC"
install -m 644 ../LICENSE macos/assets/inter-OFL.txt macos/ASSETS.md macos/AWCC.icns "$app/Contents/Resources/"
ditto "$ui" "$app/Contents/Resources/ui"

cat > "$app/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
    <key>CFBundleDevelopmentRegion</key><string>en</string>
    <key>CFBundleLocalizations</key><array><string>en</string><string>zh-Hans</string></array>
    <key>CFBundleDisplayName</key><string>$name</string>
    <key>CFBundleExecutable</key><string>AWCC</string>
    <key>CFBundleIdentifier</key><string>local.aw610m.controlcenter</string>
    <key>CFBundleName</key><string>$name</string>
    <key>CFBundleIconFile</key><string>AWCC</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleShortVersionString</key><string>$version</string>
    <key>CFBundleVersion</key><string>$version</string>
    <key>NSHumanReadableCopyright</key><string>© 2026 白云</string>
    <key>LSUIElement</key><true/>
    <key>LSMinimumSystemVersion</key><string>$MACOSX_DEPLOYMENT_TARGET</string>
    <key>NSHighResolutionCapable</key><true/>
    <key>LSApplicationCategoryType</key><string>public.app-category.utilities</string>
</dict></plist>
EOF
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent --norsrc --noextattr "$app" "$archive"
printf '%s\n' "$app" "$archive"
