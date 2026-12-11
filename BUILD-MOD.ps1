param(
  [string]$JavaHome = $env:JAVA_HOME,
  [string]$ForgeJar = "$env:APPDATA\.minecraft\libraries\net\minecraftforge\forge\1.8.9-11.15.1.2318-1.8.9\forge-1.8.9-11.15.1.2318-1.8.9.jar",
  [string]$GsonJar = "$env:APPDATA\.minecraft\libraries\com\google\code\gson\gson\2.2.4\gson-2.2.4.jar"
)
$ErrorActionPreference = 'Stop'
$declJavac = if ($JavaHome) { Join-Path $JavaHome 'bin\javac.exe' } else { (Get-Command javac.exe).Source }
foreach ($declDependency in @($ForgeJar, $GsonJar)) { if (!(Test-Path -LiteralPath $declDependency)) { throw "Missing dependency: $declDependency" } }
$declBuild = Join-Path ([IO.Path]::GetTempPath()) ('decl-build-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $declBuild | Out-Null
$declClasspath = "$PSScriptRoot\mod-lib\legacy-results.jar;$ForgeJar;$GsonJar"
$declSources = Get-ChildItem -LiteralPath "$PSScriptRoot\mod-src" -Recurse -Filter '*.java' | Select-Object -ExpandProperty FullName
& $declJavac --release 8 -encoding UTF-8 -Xlint:-options -classpath $declClasspath -d $declBuild $declSources
if ($LASTEXITCODE -ne 0) { throw 'Java compilation failed.' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$declOutput = Join-Path $PSScriptRoot 'escape-score-forge-1.8.9-0.3.0-stream.jar'
$declTemporaryJar = Join-Path $declBuild 'stream.jar'
$declArchive = [IO.Compression.ZipFile]::Open($declTemporaryJar, [IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($declClass in Get-ChildItem -LiteralPath $declBuild -Recurse -Filter '*.class') {
    $declEntryName = $declClass.FullName.Substring($declBuild.Length + 1).Replace('\','/')
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($declArchive, $declClass.FullName, $declEntryName) | Out-Null
  }
  $declLegacy = [IO.Compression.ZipFile]::OpenRead("$PSScriptRoot\mod-lib\legacy-results.jar")
  try { foreach ($declEntry in $declLegacy.Entries) { if ($declEntry.FullName.EndsWith('.class')) { $declSource = $declEntry.Open(); $declTarget = $declArchive.CreateEntry($declEntry.FullName).Open(); try { $declSource.CopyTo($declTarget) } finally { $declSource.Dispose(); $declTarget.Dispose() } } } } finally { $declLegacy.Dispose() }
  foreach ($declResource in @('mcmod.info','META-INF/MANIFEST.MF')) {
    $declSource = [IO.File]::OpenRead((Join-Path "$PSScriptRoot\mod-resources" $declResource))
    $declTarget = $declArchive.CreateEntry($declResource).Open()
    try { $declSource.CopyTo($declTarget) } finally { $declSource.Dispose(); $declTarget.Dispose() }
  }
} finally { $declArchive.Dispose() }
Move-Item -LiteralPath $declTemporaryJar -Destination $declOutput -Force
Write-Output "Built $declOutput (Java 8 bytecode)."
