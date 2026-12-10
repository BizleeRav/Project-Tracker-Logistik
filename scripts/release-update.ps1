param(
  [Parameter(Mandatory = $true)]
  [string]$Version,
  [string]$Notes = "Pembaruan Routely v$Version",
  [switch]$BumpNative
)

$ErrorActionPreference = 'Stop'
$cleanVersion = $Version.TrimStart('v')

Write-Host "Updating version to v$cleanVersion (BumpNative=$BumpNative)..."

# 1. Update package.json
$pkgPath = "package.json"
$pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
$pkg.version = $cleanVersion
$pkg | ConvertTo-Json -Depth 10 | Set-Content $pkgPath -Encoding UTF8

# 2. Update src/version.ts
$verPath = "src/version.ts"
$verContent = Get-Content $verPath -Raw
$verContent = $verContent -replace "export const APP_VERSION = '[^']+';", "export const APP_VERSION = '$cleanVersion';"
if ($BumpNative) {
  $verContent = $verContent -replace "export const NATIVE_APP_VERSION = '[^']+';", "export const NATIVE_APP_VERSION = '$cleanVersion';"
}
Set-Content $verPath $verContent -Encoding UTF8

# 3. Update android/app/build.gradle versionCode & versionName
$gradlePath = "android/app/build.gradle"
$gradle = Get-Content $gradlePath -Raw
if ($gradle -match 'versionCode\s+(\d+)') {
  $nextCode = ([int]$Matches[1]) + 1
  $gradle = $gradle -replace 'versionCode\s+\d+', "versionCode $nextCode"
}
$gradle = $gradle -replace 'versionName\s+"[^"]+"', "versionName `"$cleanVersion`""
Set-Content $gradlePath $gradle -Encoding UTF8

# 4. Run unit tests & build check before pushing
npx vitest run
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 5. Commit, tag, and push to GitHub (triggers GitHub Actions OTA + APK release)
git add -A
git commit -m "release: v$cleanVersion - $Notes"
git tag "v$cleanVersion"
git push origin main
git push origin "v$cleanVersion"

Write-Host "Released v$cleanVersion! GitHub Actions will publish OTA + APK shortly."

