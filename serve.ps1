# serve.ps1
# Static HTTP server for GIFcanvas on Windows 11. No Python/Node needed.
# Usage:
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8080

param(
    [int]$Port = 8000
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $PSScriptRoot).Path

function Get-MimeType {
    param([string]$Path)
    switch ([System.IO.Path]::GetExtension($Path).ToLowerInvariant()) {
        '.html' { 'text/html; charset=utf-8'; break }
        '.htm'  { 'text/html; charset=utf-8'; break }
        '.js'   { 'text/javascript; charset=utf-8'; break }
        '.mjs'  { 'text/javascript; charset=utf-8'; break }
        '.css'  { 'text/css; charset=utf-8'; break }
        '.json' { 'application/json; charset=utf-8'; break }
        '.gif'  { 'image/gif'; break }
        '.png'  { 'image/png'; break }
        '.jpg'  { 'image/jpeg'; break }
        '.jpeg' { 'image/jpeg'; break }
        '.webp' { 'image/webp'; break }
        '.svg'  { 'image/svg+xml; charset=utf-8'; break }
        '.mp4'  { 'video/mp4'; break }
        '.wasm' { 'application/wasm'; break }
        '.ico'  { 'image/x-icon'; break }
        default { 'application/octet-stream'; break }
    }
}

$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Start()

Write-Host "GIFcanvas servido en http://localhost:$Port"
Write-Host "Carpeta: $root"
Write-Host "Pulsa Ctrl+C para parar."

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $response = $context.Response

        try {
            $requestPath = [System.Uri]::UnescapeDataString($context.Request.Url.LocalPath)

            if ($requestPath -eq '/' -or $requestPath.EndsWith('/')) {
                $requestPath = $requestPath.TrimEnd('/') + '/index.html'
            }

            # Convert URL slashes to Windows backslashes; strip leading slash.
            $relative = ($requestPath -replace '/', '\').TrimStart('\')
            $fullPath = [System.IO.Path]::GetFullPath((Join-Path -Path $root -ChildPath $relative))

            # Prevent directory traversal outside the app root.
            if (-not $fullPath.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) {
                $response.StatusCode = 403
                $bytes = [System.Text.Encoding]::UTF8.GetBytes('403 Forbidden')
                $response.ContentType = 'text/plain; charset=utf-8'
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
                continue
            }

            if ([System.IO.File]::Exists($fullPath)) {
                $bytes = [System.IO.File]::ReadAllBytes($fullPath)
                $response.StatusCode = 200
                $response.ContentType = Get-MimeType -Path $fullPath
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            }
            else {
                $response.StatusCode = 404
                $bytes = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
                $response.ContentType = 'text/plain; charset=utf-8'
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            }
        }
        catch {
            $response.StatusCode = 500
            $bytes = [System.Text.Encoding]::UTF8.GetBytes("500 Internal Server Error: $($_.Exception.Message)")
            $response.ContentType = 'text/plain; charset=utf-8'
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
        }
        finally {
            $response.Close()
        }
    }
}
finally {
    if ($listener.IsListening) { $listener.Stop() }
    $listener.Close()
}
