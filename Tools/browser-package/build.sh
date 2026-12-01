#!/usr/bin/env bash
set -euo pipefail

tag=${1:-}
if [[ ! "$tag" =~ ^v?[0-9][A-Za-z0-9._+-]*$ ]]; then
    echo "Usage: bash Tools/browser-package/build.sh <release-tag> (for example v26.12.02.1)" >&2
    exit 2
fi

package_tools=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo_root=$(cd -- "$package_tools/../.." && pwd)
assets="$repo_root/TripousJS.Assets"
output="$assets/obj/browser-package"
archive="TripousJS-${tag#v}.zip"

dotnet msbuild "$assets/TripousJS.Assets.csproj" -target:BuildJavaScriptBundles -property:Configuration=Release

mkdir -p "$output"
staging=$(mktemp -d "$output/.staging.XXXXXX")
trap 'rm -rf -- "$staging"' EXIT
mkdir -p "$staging/content/tripous"
for directory in js css fonts images; do
    cp -R "$assets/wwwroot/$directory" "$staging/content/tripous/"
done
cp "$repo_root/LICENSE" "$package_tools/index.html" "$staging/content/"

(
    cd -- "$staging/content"
    zip -qr "../$archive" index.html LICENSE tripous
)
mv -f -- "$staging/$archive" "$output/$archive"
printf 'Browser package: %s\n' "$output/$archive"
