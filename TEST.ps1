param(
  [string]$JavaHome = $env:JAVA_HOME,
  [string]$GsonJar = "$env:APPDATA\.minecraft\libraries\com\google\code\gson\gson\2.2.4\gson-2.2.4.jar",
  [string]$Java = 'java'
)
$ErrorActionPreference = 'Stop'
$compiler = if ($JavaHome) { Join-Path $JavaHome 'bin\javac.exe' } else { (Get-Command javac.exe).Source }
$build = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ('decl-tests-' + [guid]::NewGuid()))
$oldClasspath = $env:DECL_TEST_CLASSPATH
$oldJava = $env:DECL_JAVA
Push-Location $PSScriptRoot
try {
  $env:DECL_TEST_CLASSPATH = "$build;$PSScriptRoot\escape-score-forge-1.8.9-0.4.0-stream.jar;$GsonJar"
  $env:DECL_JAVA = $Java
  & $compiler --release 8 -proc:none -encoding UTF-8 -Xlint:-options -cp $env:DECL_TEST_CLASSPATH -d $build tests/MapAndResultsTest.java tests/BridgeSmokeTest.java
  if ($LASTEXITCODE) { throw 'Test compilation failed' }
  & $Java -cp $env:DECL_TEST_CLASSPATH dev.decl.stream.MapAndResultsTest
  if ($LASTEXITCODE) { throw 'Map and result tests failed' }
  foreach ($test in Get-ChildItem tests -Filter '*.test.cjs') {
    node $test.FullName
    if ($LASTEXITCODE) { throw "Failed $test" }
  }
} finally {
  Pop-Location
  $env:DECL_JAVA = $oldJava
  $env:DECL_TEST_CLASSPATH = $oldClasspath
}
