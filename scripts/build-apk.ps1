$ErrorActionPreference = 'Stop'

$env:JAVA_HOME = 'C:\Users\Devod\.jdks\jdk21.0.13_1'
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:Path"

Write-Host "1. Building production web bundle..."
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "2. Syncing Capacitor Android..."
npx cap sync android
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "3. Building Android Debug APK with Gradle..."
Push-Location android
try {
  .\gradlew.bat assembleDebug
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  Pop-Location
}

New-Item -ItemType Directory -Force -Path "dist-apk" | Out-Null
Remove-Item -Force -ErrorAction SilentlyContinue "dist-apk\Routely-*.apk"
$pkgVersion = (Get-Content "package.json" -Raw | ConvertFrom-Json).version
$apkSource = "android\app\build\outputs\apk\debug\app-debug.apk"
$apkDest = "dist-apk\Routely-v$pkgVersion.apk"
Copy-Item -Force $apkSource $apkDest

$sizeMb = [math]::Round((Get-Item $apkDest).Length / 1MB, 2)
Write-Host "SUCCESS: $apkDest ($sizeMb MB)"

