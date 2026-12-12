$port = 8080
$listener = $null
$lastError = ""

while ($port -le 8090) {
    $tryListener = New-Object System.Net.HttpListener
    try {
        $tryListener.Prefixes.Add("http://localhost:$port/")
        $tryListener.Start()
        $listener = $tryListener
        break
    } catch {
        $lastError = $_.Exception.Message
        $tryListener.Close()
        $port++
    }
}

if (-not $listener) {
    Write-Host "Nao foi possivel iniciar o servidor nas portas 8080-8090." -ForegroundColor Red
    Write-Host "Erro: $lastError" -ForegroundColor Yellow
    Read-Host "Pressione Enter para sair"
    exit 1
}

$scriptDir = $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($scriptDir)) {
    $scriptDir = (Get-Location).Path
}
$root = [System.IO.Path]::GetFullPath($scriptDir)
$rootPrefix = $root.TrimEnd('\') + '\'
$mediaDir = Join-Path $root "media"
if (-not (Test-Path $mediaDir)) { New-Item -ItemType Directory -Path $mediaDir | Out-Null }

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".mjs"  = "application/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".jpeg" = "image/jpeg"
    ".webp" = "image/webp"
    ".svg"  = "image/svg+xml"
    ".ico"  = "image/x-icon"
    ".mp4"  = "video/mp4"
    ".m4v"  = "video/mp4"
    ".webm" = "video/webm"
    ".ogv"  = "video/ogg"
    ".ogg"  = "video/ogg"
    ".mov"  = "video/quicktime"
}

function Send-TextResponse {
    param(
        [System.Net.HttpListenerResponse]$Response,
        [int]$StatusCode,
        [string]$Text,
        [string]$ContentType = "text/plain; charset=utf-8"
    )
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($Text)
    $Response.StatusCode = $StatusCode
    $Response.ContentType = $ContentType
    $Response.ContentLength64 = $bytes.Length
    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
}

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host " CultoBuilder rodando em: http://localhost:$port/" -ForegroundColor Green
Write-Host " Videos locais serao guardados na pasta: media" -ForegroundColor Green
Write-Host " NAO FECHE esta janela enquanto usar o sistema." -ForegroundColor Yellow
Write-Host "====================================================" -ForegroundColor Cyan
Start-Process "http://localhost:$port/"

try {
    while ($listener.IsListening) {
        $context = $null
        try {
            $context = $listener.GetContext()
        } catch {
            if (-not $listener.IsListening) { break }
            continue
        }

        $request = $context.Request
        $response = $context.Response
        $aborted = $false

        try {
            $response.Headers.Set("Cache-Control", "no-store")

            # Upload de vídeo: o navegador envia o arquivo em corpo binário bruto.
            if ($request.HttpMethod -eq "POST" -and $request.Url.AbsolutePath -eq "/api/upload") {
                try {
                    $rawName = $request.QueryString["name"]
                    if ([string]::IsNullOrWhiteSpace($rawName)) { $rawName = "video.mp4" }
                    $safeName = [System.IO.Path]::GetFileName($rawName)
                    if ([string]::IsNullOrWhiteSpace($safeName)) { $safeName = "video.mp4" }

                    $extension = [System.IO.Path]::GetExtension($safeName).ToLowerInvariant()
                    $allowed = @(".mp4", ".m4v", ".webm", ".ogv", ".ogg", ".mov")
                    if ($extension -notin $allowed) {
                        Send-TextResponse -Response $response -StatusCode 415 -Text "Formato nao permitido. Use MP4, WebM, OGV ou MOV."
                    } else {
                        $storedName = ([guid]::NewGuid().ToString("N")) + $extension
                        $destination = Join-Path $mediaDir $storedName
                        $fileStream = [System.IO.File]::Create($destination)
                        try {
                            $request.InputStream.CopyTo($fileStream)
                        } catch {
                            $fileStream.Dispose()
                            if (Test-Path $destination) { Remove-Item $destination -Force -ErrorAction SilentlyContinue }
                            throw
                        }
                        $fileStream.Dispose()

                        $json = @{ name = $safeName; url = "/media/$storedName" } | ConvertTo-Json -Compress
                        Send-TextResponse -Response $response -StatusCode 201 -Text $json -ContentType "application/json; charset=utf-8"
                        Write-Host "Video recebido: $safeName" -ForegroundColor Green
                    }
                } catch [System.Net.HttpListenerException] {
                    throw
                } catch [System.IO.IOException] {
                    throw
                } catch {
                    Send-TextResponse -Response $response -StatusCode 500 -Text "Falha ao salvar o video: $($_.Exception.Message)"
                }
                continue
            }

            $relPath = $request.Url.LocalPath.TrimStart('/')
            if ([string]::IsNullOrWhiteSpace($relPath)) { $relPath = "index.html" }
            $relPath = $relPath -replace '/', '\'
            $fullPath = [System.IO.Path]::GetFullPath((Join-Path $root $relPath))

            if (-not $fullPath.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
                Send-TextResponse -Response $response -StatusCode 403 -Text "403 - Acesso negado"
                continue
            }

            if (Test-Path $fullPath -PathType Leaf) {
                $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
                $contentType = $mimeTypes[$ext]
                if (-not $contentType) { $contentType = "application/octet-stream" }
                $response.ContentType = $contentType

                # Suporte a HTTP Range: essencial para seek e reprodução estável de vídeos.
                if ($relPath.StartsWith("media\", [System.StringComparison]::OrdinalIgnoreCase)) {
                    $response.Headers.Set("Cache-Control", "private, max-age=3600")
                    $stream = [System.IO.File]::Open($fullPath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read)
                    try {
                        $length = $stream.Length
                        $response.Headers.Add("Accept-Ranges", "bytes")

                        if ($length -eq 0) {
                            if ($request.Headers["Range"]) {
                                $response.StatusCode = 416
                                $response.Headers.Add("Content-Range", "bytes */0")
                                $response.ContentLength64 = 0
                            } else {
                                $response.StatusCode = 200
                                $response.ContentLength64 = 0
                            }
                        } else {
                            $start = [int64]0
                            $end = $length - 1
                            $range = $request.Headers["Range"]
                            $rangeMatch = [regex]::Match([string]$range, '^bytes=(\d*)-(\d*)$')

                            if ($rangeMatch.Success) {
                                $rangeStartText = $rangeMatch.Groups[1].Value
                                $rangeEndText = $rangeMatch.Groups[2].Value

                                if (-not $rangeStartText -and -not $rangeEndText) {
                                    $response.StatusCode = 416
                                    $response.ContentLength64 = 0
                                    $response.Headers.Add("Content-Range", "bytes */$length")
                                } else {
                                    if ($rangeStartText) { $start = [int64]$rangeStartText }
                                    if ($rangeEndText) { $end = [int64]$rangeEndText }
                                    if (-not $rangeStartText -and $rangeEndText) {
                                        $suffix = [int64]$rangeEndText
                                        if ($suffix -le 0) {
                                            $start = $length
                                        } else {
                                            $start = [Math]::Max(0, $length - $suffix)
                                            $end = $length - 1
                                        }
                                    }
                                    if ($start -ge $length -or $start -gt $end) {
                                        $response.StatusCode = 416
                                        $response.ContentLength64 = 0
                                        $response.Headers.Add("Content-Range", "bytes */$length")
                                    } else {
                                        $end = [Math]::Min($end, $length - 1)
                                        $response.StatusCode = 206
                                        $response.Headers.Add("Content-Range", "bytes $start-$end/$length")
                                    }
                                }
                            } else {
                                $response.StatusCode = 200
                            }

                            if ($response.StatusCode -ne 416) {
                                $count = $end - $start + 1
                                $response.ContentLength64 = $count
                                if ($request.HttpMethod -ne "HEAD") {
                                    $stream.Position = $start
                                    $buffer = New-Object byte[] 65536
                                    $remaining = $count
                                    while ($remaining -gt 0) {
                                        $readSize = [int][Math]::Min($buffer.Length, $remaining)
                                        $read = $stream.Read($buffer, 0, $readSize)
                                        if ($read -le 0) { break }
                                        $response.OutputStream.Write($buffer, 0, $read)
                                        $remaining -= $read
                                    }
                                }
                            }
                        }
                    } finally {
                        $stream.Dispose()
                    }
                } else {
                    $bytes = [System.IO.File]::ReadAllBytes($fullPath)
                    $response.ContentLength64 = $bytes.Length
                    $response.StatusCode = 200
                    if ($request.HttpMethod -ne "HEAD") {
                        $response.OutputStream.Write($bytes, 0, $bytes.Length)
                    }
                }
            } else {
                Send-TextResponse -Response $response -StatusCode 404 -Text "404 - Arquivo nao encontrado"
            }
        } catch [System.Net.HttpListenerException] {
            # Cliente abortou a conexão (ex.: seek rápido ou fechamento da aba).
            $aborted = $true
            try { $response.Abort() } catch {}
        } catch [System.IO.IOException] {
            $aborted = $true
            try { $response.Abort() } catch {}
        } catch {
            Write-Host "Erro na requisicao ($($request.Url.LocalPath)): $($_.Exception.Message)" -ForegroundColor Yellow
            try {
                Send-TextResponse -Response $response -StatusCode 500 -Text "500 - Erro interno no servidor"
            } catch {
                $aborted = $true
                try { $response.Abort() } catch {}
            }
        } finally {
            if (-not $aborted) {
                try { $response.Close() } catch {}
            }
        }
    }
} finally {
    $listener.Stop()
    $listener.Close()
}