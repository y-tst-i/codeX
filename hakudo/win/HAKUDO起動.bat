@echo off
chcp 65001 >nul
title HAKUDO
set "HK=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:HK,[Text.Encoding]::UTF8); Invoke-Expression ($t.Substring($t.LastIndexOf('#PS#')+4))"
if errorlevel 1 pause
exit /b
#PS#
# HAKUDO をこのパソコンの中だけで開く。自分のパソコン（localhost）からしか見えない
$ErrorActionPreference = 'Stop'
$file = Join-Path ([IO.Path]::GetDirectoryName($env:HK)) 'HAKUDO.html'
$port = if ($env:HAKUDO_PORT) { $env:HAKUDO_PORT } else { 5210 }
$url = "http://localhost:$port/"
if (-not [IO.File]::Exists($file)) { Write-Host 'HAKUDO.html が見つかりません。このファイルと同じ場所に置いてください。'; exit 1 }
$server = New-Object System.Net.HttpListener
$server.Prefixes.Add($url)
# もう動いている時は、画面だけ開く
try { $server.Start() } catch { Start-Process $url; exit 0 }
Write-Host ''
Write-Host "  HAKUDO を開いています： $url"
Write-Host '  使っている間は、この窓を閉じないでください。終わる時は、この窓を閉じます。'
Write-Host '  声の吹き込みは、AivisSpeech も開いておくと使えます。'
if (-not $env:HAKUDO_QUIET) { Start-Process $url }
while ($server.IsListening) {
  $c = $server.GetContext()
  try {
    if ($c.Request.Url.AbsolutePath -eq '/') {
      $b = [IO.File]::ReadAllBytes($file)
      $c.Response.ContentType = 'text/html; charset=utf-8'
      $c.Response.Headers.Add('Cache-Control', 'no-cache')
      $c.Response.ContentLength64 = $b.Length
      if ($c.Request.HttpMethod -ne 'HEAD') { $c.Response.OutputStream.Write($b, 0, $b.Length) }
    } else { $c.Response.StatusCode = 404 }
  } catch { } finally { try { $c.Response.Close() } catch { } }
}
