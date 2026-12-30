#!/usr/bin/env bash
set -euo pipefail

if (( $# > 1 )); then
    echo "Usage: bash Tools/browser-package/build.sh [vMAJOR.MINOR.PATCH]" >&2
    exit 2
fi

package_tools=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo_root=$(cd -- "$package_tools/../.." && pwd)
assets="$repo_root/TripousJS.Assets"
output="$assets/obj/browser-package"
check=(python3 "$repo_root/Tools/version.py" check)
if (( $# == 1 )); then
    check+=("--tag=$1")
fi
"${check[@]}"
version=$(cat "$repo_root/VERSION")
archive="TripousJS-$version.zip"

dotnet msbuild "$assets/TripousJS.Assets.csproj" -target:BuildJavaScriptBundles -property:Configuration=Release

mkdir -p "$output"
staging=$(mktemp -d "$output/.staging.XXXXXX")
trap 'rm -rf -- "$staging"' EXIT
mkdir -p "$staging/content/tripous"
for directory in js css images; do
    cp -R "$assets/wwwroot/$directory" "$staging/content/tripous/"
done
cp "$repo_root/LICENSE" "$package_tools/index.html" "$staging/content/"

(
    cd -- "$staging/content"
    zip -qr "../$archive" index.html LICENSE tripous
)
mv -f -- "$staging/$archive" "$output/$archive"
printf 'Browser package: %s\n' "$output/$archive"
