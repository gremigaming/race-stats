# GreMi Gang classification capture (started by RaceUploader.ps1 in every race).
#
# Starts the moment GreMi crosses the finish line (the live standings tower then
# shows the whole grid while the others finish), or when the final
# classification comes in if he didn't finish. Every few seconds it takes a
# screenshot of every monitor, reads it with Windows' own OCR (no install
# needed) and keeps the frames that look like the standings tower (gaps, DNFs)
# or the classification screen (lap times). Each frame is stored with the
# game's live lap data of that moment (position + gap of every car), so a row is
# tied to a car index even if places change later; the final classification
# packet is added when it arrives (up to 60 s of classification frames after
# it). All of it is encrypted with the public key below into one .gmcls file
# next to the telemetry; the uploader sends it to the "telemetry" release.
# scripts/telemetry/classification_ocr.py (site build) decrypts it and names
# the cars with hidden names.
#
# Screenshots stay on this PC (the best one is kept in -KeepDir for checking).
#
# Where the pictures come from (2026-11-13): OBS first. Through OBS's own
# WebSocket server (OBS 28+, Tools > WebSocket Server Settings) it adds a
# temporary Window Capture of the F1 window ("GreMi standings reader",
# off-canvas in the live scene: invisible on stream, no audio) and takes its
# picture, so it doesn't matter what is on GreMi's monitors or which OBS scene
# is live: tabbed out, another app on top or another scene all still give the
# game's picture. The source is deleted again at the end. Port and password
# come from OBS's own settings on this PC, or -ObsPassword (RaceUploader.ps1
# asks once and keeps it). No OBS, or the game minimised (black picture):
# screenshots of every monitor, as before.
#
# Check OBS on its own: -TestObs (saves obs-test.png in -KeepDir).
#
# Test without the game: -ImagePath screen.png (and -Results/-FinishLap) reads that picture.
# Needs Windows PowerShell 5.1 (Windows' OCR is not reachable from PowerShell 7).

param(
    [string]$OutFile = "",
    [object]$Recorder = $null,                            # GmTelemetryRecorder (same process)
    [string]$Results = "",                                # base64 final classification packet
    [string]$Participants = "",                           # base64 participants packet
    [string]$FinishLap = "",                              # base64 lap data packet when GreMi finished
    [double]$FinishTime = 0,                              # session time (s) when GreMi finished
    [string]$Recording = "",
    [string]$KeepDir = "",
    [string]$ImagePath = "",
    [string]$PublicKeyXml = "",
    [int]$Seconds = 900,
    [int]$Every = 3,
    [int]$WantScreens = 4,
    [string]$ObsHost = "127.0.0.1",
    [int]$ObsPort = 0,                                    # 0 = OBS's own setting, else 4455
    [string]$ObsPassword = "",                            # "" = OBS's own setting on this PC
    [string]$ObsSource = "",                              # "" = the Game Capture source
    [string]$GameProcess = '^F1_?\d\d',                  # process name pattern of the game window
    [switch]$NoObs,
    [switch]$TestObs,
    # After the race (see "after the race" below): off | watch (pictures only, no keys) | on
    [string]$PostRace = "off",
    [int]$PostSeconds = 480,                              # look for the results page this long
    [string]$ReplaysDir = "",                             # "" = Documents\My Games\F1 25\replays
    [string]$ScrollKey = "down",                          # key that scrolls the results table
    [string]$PostImage = "",                              # test: which after-race screen is this picture?
    [string]$PostDryRun = ""                              # test: the whole after-race part on the pictures in this folder (in name order, one per key), no game, no keys
)

$ErrorActionPreference = "Stop"

# Site build's key (CLASSIFICATION_KEY secret holds the private half). Public: safe to share.
$DefaultKey = "<RSAKeyValue><Modulus>/Pjr1cZaslv+EuUveygfDluabBW1XrFtdqcbEqWeglw1cnv2stPajKcy2PKuy1fW86K3fKiWe45bXC7zliEyE7/unFUS5yBKRjdhUoICjFOXPAPLnCti1KYlNMj4+SEuMwazBb8skzlZN1pFYIQaJal+W/3EBe4vUgmHtBRdu75iCkfuY2Q1Lwm99m9f2DNmy63B6BRmw+sdeZTmFdbb2mHLEA63qbLkuM8hYsmaIQGbZTEGRqnwMXDQAvkUgtnLFDxa3n1Qy+m1Fpkpaf1lcdspiKMsFCGV4a1+F3Yd0QPOJcOVrTCxi3UjyMkNVdwXCaEx8SEEKWIhKIbk5Fbt17n1iXiqW7B4s/6JLg3hA38HCkniUKRv9ckoSOGU9KzTiVPW2+2SFRu0hnIxOMPRyQwaR3NnaVtLEE+6vRRmltK4NzV2E96re/PLtL78nVK8qBKHCom6VanBa12ZQM10Ce6U6AvJhqou9acSSmZHGFAjEUsOhL4jlyXt4Nm9bz3v</Modulus><Exponent>AQAB</Exponent></RSAKeyValue>"
if (-not $PublicKeyXml) { $PublicKeyXml = $DefaultKey }

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Runtime.WindowsRuntime
if (-not ("GmDpi" -as [type])) {
    Add-Type @"
using System.Runtime.InteropServices;
public static class GmDpi { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); }
"@
}
[void][GmDpi]::SetProcessDPIAware()  # real pixels, not Windows' scaled ones

# ------------------------------------------------------------------ OBS

$script:Obs = $null          # open WebSocket to OBS
$script:ObsSrc = $null       # name of the game source
$script:ObsAdded = @()       # off-canvas scene items this capture added: @{scene; id}
$script:ObsCreated = $false   # the "GreMi standings reader" window capture exists
$script:ObsNote = ""         # last OBS result, for the summary line
$script:ObsNext = 0

function Obs-Config {
    $p = Join-Path $env:APPDATA "obs-studio\plugin_config\obs-websocket\config.json"
    if (Test-Path $p) { try { return (Get-Content $p -Raw | ConvertFrom-Json) } catch { } }
    return $null
}

function Obs-Send($obj) {
    $bytes = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Depth 8 -Compress))
    [void]$script:Obs.SendAsync([ArraySegment[byte]]::new($bytes), [Net.WebSockets.WebSocketMessageType]::Text, $true,
        [Threading.CancellationToken]::None).GetAwaiter().GetResult()
}

function Obs-Receive([int]$timeoutMs = 15000) {
    $buf = New-Object byte[] 262144
    $all = New-Object IO.MemoryStream
    $cts = New-Object Threading.CancellationTokenSource $timeoutMs
    try {
        do {
            $r = $script:Obs.ReceiveAsync([ArraySegment[byte]]::new($buf), $cts.Token).GetAwaiter().GetResult()
            if ($r.MessageType -eq [Net.WebSockets.WebSocketMessageType]::Close) {
                $code = if ($null -ne $script:Obs.CloseStatus) { [int]$script:Obs.CloseStatus } else { 0 }
                if ($code -eq 4009) { throw "OBS WebSocket password is wrong" }
                throw "OBS closed the connection ($code $($script:Obs.CloseStatusDescription))"
            }
            $all.Write($buf, 0, $r.Count)
        } while (-not $r.EndOfMessage)
    } finally { $cts.Dispose() }
    return [Text.Encoding]::UTF8.GetString($all.ToArray())
}

# One request; a screenshot's picture is cut out of the text before ConvertFrom-Json
# (Windows PowerShell's JSON reader stops at 2 MB) and returned as .image (base64).
function Obs-Call($type, $data = @{}) {
    $id = "gm" + (++$script:ObsNext)
    Obs-Send @{ op = 6; d = @{ requestType = $type; requestId = $id; requestData = $data } }
    while ($true) {
        $txt = Obs-Receive
        $img = $null
        $m = [regex]::Match($txt, '"imageData"\s*:\s*"data:image/[a-z]+;base64,([^"]*)"')
        if ($m.Success) {
            $img = $m.Groups[1].Value
            $txt = $txt.Remove($m.Index, $m.Length).Insert($m.Index, '"imageData":""')
        }
        $msg = $txt | ConvertFrom-Json
        if ($msg.op -ne 7 -or $msg.d.requestId -ne $id) { continue }
        if (-not $msg.d.requestStatus.result) {
            throw ("OBS {0} failed: {1} {2}" -f $type, $msg.d.requestStatus.code, $msg.d.requestStatus.comment)
        }
        $out = $msg.d.responseData
        if (-not $out) { $out = New-Object PSObject }
        if ($img) { $out | Add-Member -NotePropertyName image -NotePropertyValue $img -Force }
        return $out
    }
}

function Obs-Connect {
    $cfg = Obs-Config
    $port = if ($ObsPort) { $ObsPort } elseif ($cfg -and $cfg.server_port) { [int]$cfg.server_port } else { 4455 }
    $pw = if ($ObsPassword) { $ObsPassword } elseif ($cfg) { [string]$cfg.server_password } else { "" }
    $ws = New-Object Net.WebSockets.ClientWebSocket
    $ws.Options.AddSubProtocol("obswebsocket.json")
    $cts = New-Object Threading.CancellationTokenSource 3000
    try {
        [void]$ws.ConnectAsync([Uri]("ws://{0}:{1}" -f $ObsHost, $port), $cts.Token).GetAwaiter().GetResult()
    } catch {
        $ws.Dispose()
        throw "OBS isn't running, or its WebSocket server is off (OBS: Tools > WebSocket Server Settings > Enable)"
    } finally { $cts.Dispose() }
    $script:Obs = $ws
    $hello = (Obs-Receive 5000) | ConvertFrom-Json
    $ident = @{ rpcVersion = 1; eventSubscriptions = 0 }
    if ($hello.d.authentication) {
        if (-not $pw) { throw "OBS asks for its WebSocket password" }
        $sha = [Security.Cryptography.SHA256]::Create()
        $secret = [Convert]::ToBase64String($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($pw + $hello.d.authentication.salt)))
        $ident.authentication = [Convert]::ToBase64String($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($secret + $hello.d.authentication.challenge)))
    }
    Obs-Send @{ op = 1; d = $ident }
    $ok = (Obs-Receive 5000) | ConvertFrom-Json
    if ($ok.op -ne 2) { throw "OBS didn't accept the connection" }
}

function Obs-Disconnect {
    if ($script:Obs) { try { $script:Obs.Dispose() } catch { } }
    $script:Obs = $null
}

# The F1 game's window as OBS writes it in a Window Capture: "title:class:exe" (":" as "#3A")
if (-not ("GmWin" -as [type])) {
    Add-Type @"
using System; using System.Text; using System.Runtime.InteropServices;
public static class GmWin { [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n); }
"@
}
function F1-Window {
    $p = Get-Process -ErrorAction SilentlyContinue |
        Where-Object { $_.ProcessName -match $GameProcess -and $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
    if (-not $p) { return $null }
    $sb = New-Object Text.StringBuilder 256
    [void][GmWin]::GetClassName($p.MainWindowHandle, $sb, 256)
    return "{0}:{1}:{2}.exe" -f ($p.MainWindowTitle -replace ':', '#3A'), ($sb.ToString() -replace ':', '#3A'), $p.ProcessName
}

# The game source. GreMi's stream shows the game through Display Capture (the whole
# monitor), which shows whatever is on that monitor, and OBS's Game Capture only follows
# the app in front. So the capture makes its own Window Capture of the F1 window
# (Windows' own window capture: no hook in the game, keeps reading a window that is
# covered or in the background, only not a minimised one). It sits off-canvas in the
# live scene (invisible on stream, no audio) and is deleted again at the end.
# -ObsSource names an existing source instead.
$ObsReaderName = "GreMi standings reader"
function Obs-Prepare {
    if ($ObsSource) { $script:ObsSrc = $ObsSource; return }
    $win = F1-Window
    if (-not $win) { throw "F1 isn't running" }
    try { [void](Obs-Call "RemoveInput" @{ inputName = $ObsReaderName }) } catch { }   # left over from a crash
    $scene = Obs-ProgramScene
    $id = (Obs-Call "CreateInput" @{ sceneName = $scene; inputName = $ObsReaderName; inputKind = "window_capture"
        inputSettings = @{ window = $win; method = 2; priority = 2; cursor = $false; client_area = $true }
        sceneItemEnabled = $false }).sceneItemId
    $script:ObsCreated = $true
    $script:ObsSrc = $ObsReaderName
    Obs-Hide $scene $id
}

function Obs-ProgramScene {
    $r = Obs-Call "GetCurrentProgramScene"
    if ($r.sceneName) { return $r.sceneName }
    return $r.currentProgramSceneName
}

# a scene item far outside the canvas, locked, then switched on: nothing shows on stream
function Obs-Hide($scene, $id) {
    $script:ObsAdded += , @{ scene = $scene; id = $id }
    [void](Obs-Call "SetSceneItemTransform" @{ sceneName = $scene; sceneItemId = $id
        sceneItemTransform = @{ positionX = -90000.0; positionY = -90000.0 } })
    [void](Obs-Call "SetSceneItemLocked" @{ sceneName = $scene; sceneItemId = $id; sceneItemLocked = $true })
    [void](Obs-Call "SetSceneItemEnabled" @{ sceneName = $scene; sceneItemId = $id; sceneItemEnabled = $true })
}

# OBS only keeps a source fresh while it is showing: after a scene switch, put the source
# (off-canvas) in the new live scene too.
function Obs-Show {
    if ((Obs-Call "GetSourceActive" @{ sourceName = $script:ObsSrc }).videoShowing) { return }
    $scene = Obs-ProgramScene
    if (-not $scene -or @($script:ObsAdded | Where-Object { $_.scene -eq $scene }).Count) { return }
    $id = (Obs-Call "CreateSceneItem" @{ sceneName = $scene; sourceName = $script:ObsSrc; sceneItemEnabled = $false }).sceneItemId
    Obs-Hide $scene $id
}

function Obs-Cleanup {
    if ($script:ObsCreated -or $script:ObsAdded.Count) {
        try {
            if (-not $script:Obs -or $script:Obs.State -ne [Net.WebSockets.WebSocketState]::Open) { Obs-Disconnect; Obs-Connect }
            if ($script:ObsCreated) {
                [void](Obs-Call "RemoveInput" @{ inputName = $ObsReaderName })   # takes its scene items with it
            } else {
                foreach ($a in $script:ObsAdded) {
                    try { [void](Obs-Call "RemoveSceneItem" @{ sceneName = $a.scene; sceneItemId = $a.id }) } catch { }
                }
            }
        } catch { }
        $script:ObsCreated = $false
        $script:ObsAdded = @()
    }
    Obs-Disconnect
}

# A capture that has no picture is pure black; a night race (Jeddah, Vegas) is dark but
# never all zero, so look at 1600 points and only call it blank when every one is ~black.
function Is-Blank($bmp) {
    for ($i = 0; $i -lt 40; $i++) {
        for ($j = 0; $j -lt 40; $j++) {
            $c = $bmp.GetPixel([int](($bmp.Width - 1) * ($i + 0.5) / 40), [int](($bmp.Height - 1) * ($j + 0.5) / 40))
            if ($c.R + $c.G + $c.B -gt 12) { return $false }
        }
    }
    return $true
}

# The game's picture from OBS, or $null (no OBS, no game, black picture)
function Obs-Shot {
    if ($NoObs) { return $null }
    try {
        if (-not $script:Obs -or $script:Obs.State -ne [Net.WebSockets.WebSocketState]::Open) {
            Obs-Disconnect
            Obs-Connect
        }
        if (-not $script:ObsSrc) { Obs-Prepare }
        Obs-Show
        $r = Obs-Call "GetSourceScreenshot" @{ sourceName = $script:ObsSrc; imageFormat = "png" }
        if (-not $r.image) { throw "OBS sent no picture" }
        $ms = New-Object IO.MemoryStream (, [Convert]::FromBase64String($r.image))
        $png = [System.Drawing.Bitmap]::FromStream($ms)
        $bmp = New-Object System.Drawing.Bitmap $png.Width, $png.Height, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.Clear([System.Drawing.Color]::Black)
        $g.DrawImage($png, 0, 0, $png.Width, $png.Height)
        $g.Dispose(); $png.Dispose(); $ms.Dispose()
        if ($bmp.Width -lt 320 -or (Is-Blank $bmp)) {
            $bmp.Dispose()
            $script:ObsNote = "the F1 picture in OBS is black (game minimised, or not captured yet)"
            return $null
        }
        $script:ObsNote = "ok"
        return $bmp
    } catch {
        $script:ObsNote = $_.Exception.Message -replace '^Exception calling "\w+" with "\d+" argument\(s\): ', ''
        if ($script:ObsNote -match 'Failed to render') { $script:ObsNote = "OBS has no F1 picture yet (game minimised?)" }
        if ($script:ObsNote -notmatch 'F1 isn.t running') { Obs-Disconnect }
        return $null
    }
}

if ($TestObs) {
    $shot = $null
    try {
        for ($i = 0; $i -lt 6 -and -not $shot; $i++) {   # a new window capture needs a moment for its first frame
            $shot = Obs-Shot
            if (-not $shot) { if ($script:ObsNote -notmatch 'black|no F1 picture') { break }; Start-Sleep -Seconds 1 }
        }
    } finally { Obs-Cleanup }
    if ($shot) {
        if ($KeepDir) {
            New-Item -ItemType Directory -Force -Path $KeepDir | Out-Null
            $shot.Save((Join-Path $KeepDir "obs-test.png"), [System.Drawing.Imaging.ImageFormat]::Png)
        }
        Write-Output ("OBS ok: reading the F1 window ({0}x{1})" -f $shot.Width, $shot.Height)
        $shot.Dispose()
    } elseif ($script:ObsNote -match 'F1 isn.t running') {
        Write-Output "OBS ok: connected (F1 isn't running, so the game picture is checked after your next race)"
    } else {
        Write-Output ("OBS not used: {0}" -f $script:ObsNote)
    }
    return
}
if (-not $OutFile -and -not $PostImage) { throw "-OutFile is needed (or -TestObs)" }

$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Foundation.IAsyncOperation`1, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.RandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

$awaiter = [WindowsRuntimeSystemExtensions].GetMember("GetAwaiter") |
    Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Await($op, [Type]$type) { $awaiter.MakeGenericMethod($type).Invoke($null, @($op)).GetResult() }

$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new("en-US"))
if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $engine) { throw "Windows OCR has no language installed (Settings > Time & language > Language: add English)" }
$maxDim = [int][Windows.Media.Ocr.OcrEngine]::MaxImageDimension

$tmp = Join-Path $env:TEMP ("gmcls_" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
$LapLike = '^\d{1,2}[:.]\d{2}[.,:]\d{3}$'
$GapLike = '^(\+\d{1,3}[.,]\d{3}|DNF|DSQ)$'

# OCR of one picture file -> words @(text, x, y, w, h) in that picture's pixels
function Read-File($path) {
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    try {
        $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
        $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    } finally { $stream.Dispose() }
    $out = New-Object System.Collections.ArrayList
    foreach ($line in $result.Lines) {
        foreach ($w in $line.Words) {
            $r = $w.BoundingRect
            [void]$out.Add(@($w.Text, $r.X, $r.Y, $r.Width, $r.Height))
        }
    }
    return , $out
}

# Windows OCR reads at most $maxDim pixels a side: big pictures go in overlapping
# tiles, and a word counts for the tile whose own part holds its centre.
function Spans($size) {
    if ($size -le $maxDim) { return , @(, @(0, $size, 0, $size)) }
    $n = [math]::Max(2, [math]::Ceiling($size / ($maxDim / 2)) - 1)
    $stride = ($size - $maxDim) / ($n - 1)
    $spans = @()
    for ($i = 0; $i -lt $n; $i++) {
        $a = [int]($i * $stride)
        $ownA = if ($i -eq 0) { 0 } else { ($a + [int](($i - 1) * $stride) + $maxDim) / 2 }
        $ownB = if ($i -eq $n - 1) { $size } else { ([int](($i + 1) * $stride) + $a + $maxDim) / 2 }
        $spans += , @($a, $maxDim, $ownA, $ownB)
    }
    return , $spans
}

function Read-Bitmap($bmp, $scale) {
    $words = New-Object System.Collections.ArrayList
    foreach ($sx in (Spans $bmp.Width)) {
        foreach ($sy in (Spans $bmp.Height)) {
            $rect = New-Object System.Drawing.Rectangle $sx[0], $sy[0], ([math]::Min($sx[1], $bmp.Width - $sx[0])), ([math]::Min($sy[1], $bmp.Height - $sy[0]))
            $tile = $bmp.Clone($rect, $bmp.PixelFormat)
            $path = Join-Path $tmp "tile.png"
            $tile.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
            $tile.Dispose()
            foreach ($w in (Read-File $path)) {
                $cx = $w[1] + $sx[0] + $w[3] / 2
                $cy = $w[2] + $sy[0] + $w[4] / 2
                if ($cx -lt $sx[2] -or $cx -ge $sx[3] -or $cy -lt $sy[2] -or $cy -ge $sy[3]) { continue }
                [void]$words.Add(@($w[0], [math]::Round(($w[1] + $sx[0]) / $scale, 1), [math]::Round(($w[2] + $sy[0]) / $scale, 1),
                    [math]::Round($w[3] / $scale, 1), [math]::Round($w[4] / $scale, 1)))
            }
        }
    }
    return , $words
}

# Two versions of each screenshot: enlarged (small text reads better), and the
# same in inverted grey with more contrast (white-on-colour rows read better).
function Variants($shot) {
    $scale = if ($shot.Height -le 1440) { 2 } else { 1 }
    $big = New-Object System.Drawing.Bitmap ($shot.Width * $scale), ($shot.Height * $scale)
    $g = [System.Drawing.Graphics]::FromImage($big)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($shot, 0, 0, $big.Width, $big.Height)
    $g.Dispose()
    $inv = New-Object System.Drawing.Bitmap $big.Width, $big.Height
    $g = [System.Drawing.Graphics]::FromImage($inv)
    # out = 1.15 - 1.5 * grey: white text turns black, dark and coloured rows turn light
    $r = [single](-1.5 * 0.30); $gr = [single](-1.5 * 0.59); $bl = [single](-1.5 * 0.11); $o = [single]1.15
    $m = New-Object System.Drawing.Imaging.ColorMatrix (, [single[][]]@(
        [single[]]@($r, $r, $r, 0, 0), [single[]]@($gr, $gr, $gr, 0, 0), [single[]]@($bl, $bl, $bl, 0, 0),
        [single[]]@(0, 0, 0, 1, 0), [single[]]@($o, $o, $o, 0, 1)))
    $attr = New-Object System.Drawing.Imaging.ImageAttributes
    $attr.SetColorMatrix($m)
    $g.DrawImage($big, (New-Object System.Drawing.Rectangle 0, 0, $inv.Width, $inv.Height), 0, 0, $big.Width, $big.Height,
        [System.Drawing.GraphicsUnit]::Pixel, $attr)
    $g.Dispose()
    return @(@("plain", $big, $scale), @("invert", $inv, $scale))
}

$script:FromObs = 0; $script:FromScreen = 0; $script:ShotSrc = "file"
function Shots {
    if ($ImagePath) { return , @(, [System.Drawing.Bitmap]::FromFile((Resolve-Path $ImagePath))) }
    $o = Obs-Shot
    if ($o) { $script:FromObs++; $script:ShotSrc = "obs"; return , @(, $o) }
    $script:FromScreen++; $script:ShotSrc = "screen"
    $list = @()
    foreach ($s in [System.Windows.Forms.Screen]::AllScreens) {
        $b = $s.Bounds
        $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
        $g.Dispose()
        $list += , $bmp
    }
    return , $list
}

function Json-Text($s) {
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.Append('"')
    foreach ($ch in $s.ToCharArray()) {
        $code = [int]$ch
        if ($ch -eq '"') { [void]$sb.Append('\"') }
        elseif ($ch -eq '\') { [void]$sb.Append('\\') }
        elseif ($code -lt 32) { [void]$sb.Append(('\u{0:x4}' -f $code)) }
        else { [void]$sb.Append($ch) }
    }
    [void]$sb.Append('"')
    return $sb.ToString()
}

# ------------------------------------------------------------------ after the race
#
# -PostRace watch|on (RaceUploader.ps1 setting "postRace"). Once the standings are read,
# it keeps looking at the game through OBS until the results page, through the
# podium. The XP and awards pages wait for Enter (all under one shared countdown to
# the lobby), so it presses Enter there right away. On the results page it:
#   1. takes pictures of the whole results table: rows 1-14, then (more than 14, after the save: Right into the table
#      cars) scrolls down and takes the rest. They stay on this PC (KeepDir) and
#      their text joins the standings frames (best way to name hidden cars: every
#      row has its lap time);
#   2. saves the full race replay: Enter (past the winner popup / opens the menu), Down to
#      "Save Full Race Replay", Enter, waits for "REPLAY SAVED", Okay. The new .frr
#      in Documents\My Games\F1 25\replays goes in replays-log.jsonl with the
#      telemetry name, so the shot tool finds each race's crash times.
# Before every key it reads the screen again, and it only presses a key on a screen
# it knows (one Enter too many on "Advance" leaves the results). Keys first go to the
# game in the background (no focus change); if the game ignores them, the game is
# brought forward for those few seconds and the window that was in front gets the
# focus back. "watch" presses nothing and keeps a picture of every new screen with
# its text in post-race-log.txt (to learn the online screens).

if (-not ("GmKeys" -as [type])) {
    Add-Type @"
using System; using System.Runtime.InteropServices; using System.Threading;
public static class GmKeys {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool attach);
    [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern uint SendInput(uint n, byte[] inputs, int size);

    public static bool Focus(IntPtr h) {
        if (GetForegroundWindow() == h) return true;
        uint pid;
        uint fgThread = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
        uint me = GetCurrentThreadId();
        bool attached = fgThread != 0 && fgThread != me && AttachThreadInput(me, fgThread, true);
        try {
            if (IsIconic(h)) ShowWindow(h, 9);
            SetForegroundWindow(h); BringWindowToTop(h);
            if (GetForegroundWindow() != h) {
                // Windows only lets the app that had the last input take the focus: a tap of Alt counts
                keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero);
                SetForegroundWindow(h); BringWindowToTop(h);
            }
        } finally { if (attached) AttachThreadInput(me, fgThread, false); }
        for (int i = 0; i < 20 && GetForegroundWindow() != h; i++) Thread.Sleep(25);
        return GetForegroundWindow() == h;
    }

    public static void Restore(IntPtr h) {
        if (h == IntPtr.Zero || !IsWindow(h) || GetForegroundWindow() == h) return;
        Focus(h);
    }

    // A key to a window that is not in front (games often ignore this; the caller checks)
    public static void Post(IntPtr h, ushort vk, ushort scan, bool extended) {
        long l = 1 | ((long)scan << 16) | (extended ? 1L << 24 : 0);
        PostMessage(h, 0x100, (IntPtr)vk, (IntPtr)l);
        Thread.Sleep(60);
        PostMessage(h, 0x101, (IntPtr)vk, (IntPtr)(l | (3L << 30)));
    }

    // A key as a hardware scan code to the window in front (games read scan codes)
    public static void Key(ushort scan, bool extended) {
        int size = IntPtr.Size == 8 ? 40 : 28, off = IntPtr.Size == 8 ? 8 : 4;
        for (int k = 0; k < 2; k++) {
            byte[] buf = new byte[size];
            BitConverter.GetBytes((uint)1).CopyTo(buf, 0);                       // INPUT_KEYBOARD
            BitConverter.GetBytes(scan).CopyTo(buf, off + 2);                    // wScan
            uint flags = 8u | (extended ? 1u : 0u) | (k == 1 ? 2u : 0u);         // SCANCODE | EXTENDED | KEYUP
            BitConverter.GetBytes(flags).CopyTo(buf, off + 4);
            SendInput(1, buf, size);
            if (k == 0) Thread.Sleep(60);
        }
    }
}
"@
}

# name -> virtual key, scan code, extended
$script:KeyCodes = @{ enter = @(0x0D, 0x1C, $false); down = @(0x28, 0x50, $true); up = @(0x26, 0x48, $true)
           pagedown = @(0x22, 0x51, $true); pageup = @(0x21, 0x49, $true)
           right = @(0x27, 0x4D, $true); left = @(0x25, 0x4B, $true) }
$script:MenuItems = @("advance", "save full race replay", "view replay", "race director")
$script:Prev = [IntPtr]::Zero      # the window that was in front before we took the focus
$script:PostLog = @()

$script:DryShots = @(); $script:DryAt = 0; $script:DryKeys = @()
function Game-Handle {
    if ($PostDryRun) { return [IntPtr]1 }
    $p = Get-Process -ErrorAction SilentlyContinue |
        Where-Object { $_.ProcessName -match $GameProcess -and $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
    if ($p) { return $p.MainWindowHandle }
    return [IntPtr]::Zero
}

function Post-Note($text) {
    $script:PostLog += , ("[{0}] {1}" -f (Get-Date -Format "HH:mm:ss"), $text)
}

# Lines of text: @{ text; x; y; w; h }. Menu and page titles are big, so the picture is
# shrunk to fit Windows OCR's size limit instead of tiled.
function Read-Lines($bmp) {
    $scale = [math]::Min(1.0, $maxDim / [double][math]::Max($bmp.Width, $bmp.Height))
    $src = $bmp
    if ($scale -lt 1) {
        $src = New-Object System.Drawing.Bitmap ([int]($bmp.Width * $scale)), ([int]($bmp.Height * $scale))
        $g = [System.Drawing.Graphics]::FromImage($src)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.DrawImage($bmp, 0, 0, $src.Width, $src.Height)
        $g.Dispose()
    }
    $path = Join-Path $tmp "look.png"
    $src.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    if ($src -ne $bmp) { $src.Dispose() }
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    try {
        $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $sb = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
        $result = Await ($engine.RecognizeAsync($sb)) ([Windows.Media.Ocr.OcrResult])
    } finally { $stream.Dispose() }
    $lines = @()
    foreach ($line in $result.Lines) {
        $x0 = 1e9; $y0 = 1e9; $x1 = 0; $y1 = 0
        foreach ($w in $line.Words) {
            $r = $w.BoundingRect
            $x0 = [math]::Min($x0, $r.X); $y0 = [math]::Min($y0, $r.Y)
            $x1 = [math]::Max($x1, $r.X + $r.Width); $y1 = [math]::Max($y1, $r.Y + $r.Height)
        }
        $lines += , @{ text = $line.Text.ToLowerInvariant(); x = $x0 / $scale; y = $y0 / $scale; w = ($x1 - $x0) / $scale; h = ($y1 - $y0) / $scale }
    }
    return , $lines
}

# Mean brightness around a menu row (the highlighted row is a light box)
function Row-Light($bmp, $line) {
    $x0 = [int][math]::Max(0, $line.x - $line.h); $x1 = [int][math]::Min($bmp.Width - 1, $line.x + $line.w + $line.h)
    $y0 = [int][math]::Max(0, $line.y - $line.h * 0.4); $y1 = [int][math]::Min($bmp.Height - 1, $line.y + $line.h * 1.4)
    $sum = 0.0; $n = 0
    for ($y = $y0; $y -le $y1; $y += 3) {
        for ($x = $x0; $x -le $x1; $x += 3) {
            $c = $bmp.GetPixel($x, $y); $sum += 0.3 * $c.R + 0.59 * $c.G + 0.11 * $c.B; $n++
        }
    }
    if ($n -eq 0) { return 0 }
    return $sum / $n
}

# What the game shows: saved | error | menu (+ highlighted row) | table | awards | xp | lobby | other
function Screen-State($bmp) {
    $lines = Read-Lines $bmp
    $all = ($lines | ForEach-Object { $_.text }) -join " | "
    $laps = @($lines | ForEach-Object { $_.text -split '\s+' } | Where-Object { $_ -match $LapLike }).Count
    if ($all -match 'replay saved') { return @{ kind = "saved"; text = $all } }
    if ($all -match 'replay' -and $all -match 'not enough|unable|failed|error|storage') { return @{ kind = "error"; text = $all } }
    $rows = @{}
    foreach ($l in $lines) {
        for ($i = 0; $i -lt $script:MenuItems.Count; $i++) {
            if ($l.text -eq $script:MenuItems[$i] -or ($i -eq 1 -and $l.text -match 'save full race replay')) { $rows[$i] = $l }
        }
    }
    if ($rows.ContainsKey(1) -and $rows.Count -ge 3) {
        $best = -1; $bestLight = -1.0
        foreach ($i in $rows.Keys) { $v = Row-Light $bmp $rows[$i]; if ($v -gt $bestLight) { $bestLight = $v; $best = $i } }
        return @{ kind = "menu"; selected = $best; text = $all; laps = $laps }
    }
    if ($all -match 'results' -and $all -match '\bwinner\b' -and $all -notmatch 'driver of the day') { return @{ kind = "results"; text = $all; laps = $laps } }   # winner popup over the table
    if ($all -match 'results' -and $laps -ge 4) { return @{ kind = "table"; text = $all; laps = $laps } }
    # awards: the big outlined titles read badly ("fastest lap mnost", "cleanest"), the buttons well
    # (Brazil 29 Nov: "fastest lap | ends: | e:23 | day | mmost" under the online banner was read as the lobby)
    if ($all -match 'driver of the day|most overtakes|cleanest|add as ea friend|already friends|race winner' -or
        ($all -match 'fastest lap|\blap\b' -and $all -match 'continue|\bday\b|overtak|mmost|mnost|friends') -or
        ($all -match 'fastest lap' -and $all -match '\bends\b')) {
        return @{ kind = "awards"; text = $all } }
    # the "PODIUM PASS" splash before the XP page reads as "podium | pass" or "pomunn | pass": Enter skips it too
    if ($all -match 'podium pass' -or ($all -match 'podium|pomunn' -and ($all -match '\bpass\b' -or @($lines).Count -le 4)) -or ($all -match '\bxp\b' -and $all -match 'advance')) { return @{ kind = "xp"; text = $all } }
    # the "communicating with online services" banner also shows on the awards and results pages: not the lobby by itself
    if ($all -match 'loading|waiting for players|\blobby\b|fanzone') { return @{ kind = "lobby"; text = $all } }
    if ($all -match 'results|\bwinner\b') { return @{ kind = "results"; text = $all; laps = $laps } }   # the winner popup first
    return @{ kind = "other"; text = $all; laps = $laps }
}

if (-not ("GmGameRect" -as [type])) {
    Add-Type -ReferencedAssemblies System.Drawing @"
using System; using System.Drawing; using System.Runtime.InteropServices;
public static class GmGameRect {
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref POINT p);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    // the game's client area from the screen (only right while it is in front)
    public static Bitmap Shot(IntPtr h) {
        RECT r; if (!GetClientRect(h, out r) || r.R < 320 || r.B < 200) return null;
        POINT p = new POINT(); ClientToScreen(h, ref p);
        Bitmap bmp = new Bitmap(r.R, r.B);
        using (Graphics g = Graphics.FromImage(bmp)) g.CopyFromScreen(p.X, p.Y, 0, 0, new Size(r.R, r.B));
        return bmp;
    }
}
"@
}

# The game's picture: OBS (works in the background), else the screen while F1 is in front
function Look {
    if ($PostDryRun) {
        if ($script:DryAt -ge $script:DryShots.Count) { return $null }
        $bmp = [System.Drawing.Bitmap]::FromFile($script:DryShots[$script:DryAt])
        return @{ bmp = $bmp; state = (Screen-State $bmp) }
    }
    $bmp = Obs-Shot
    if (-not $bmp) {
        $h = Game-Handle
        if ($h -ne [IntPtr]::Zero -and [GmKeys]::GetForegroundWindow() -eq $h) { $bmp = [GmGameRect]::Shot($h) }
    }
    if (-not $bmp) { return $null }
    return @{ bmp = $bmp; state = (Screen-State $bmp) }
}

function Keep-Post($bmp, $tag) {
    if (-not $KeepDir -or -not $bmp) { return }
    $dir = Join-Path $KeepDir "post-race"
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $name = "{0}-{1}-{2}.jpg" -f ([IO.Path]::GetFileNameWithoutExtension($OutFile)), (Get-Date -Format "HHmmss"), $tag
    try { $bmp.Save((Join-Path $dir $name), [System.Drawing.Imaging.ImageFormat]::Jpeg) } catch { }
}

# Keys reach the game in the background (no focus change) only if the game takes them,
# which is tested once with Down/Up in the replay menu (a highlight that moves is easy
# to check, and harmless); the answer is kept in keys-mode.txt for every next race.
# Until then, and when it doesn't, the game comes forward for those few seconds.
$script:KeyModeFile = if ($KeepDir) { Join-Path $KeepDir "keys-mode.txt" } else { "" }
$script:KeyMode = "test"
if ($script:KeyModeFile -and (Test-Path $script:KeyModeFile)) {
    $m = (Get-Content $script:KeyModeFile -Raw).Trim()
    if ($m -in @("background", "focus")) { $script:KeyMode = $m }
}
function Set-KeyMode($m) {
    $script:KeyMode = $m
    if ($script:KeyModeFile) { try { Set-Content -Path $script:KeyModeFile -Value $m } catch { } }
}

function Tap($name) {
    $k = $script:KeyCodes[$name]
    if ($null -eq $k -or $k.Count -ne 3) { throw "no key code for $name" }
    if ($PostDryRun) { $script:DryKeys += $name; $script:DryAt++; return }
    $h = Game-Handle
    if ($h -eq [IntPtr]::Zero) { throw "the game closed" }
    if ($script:KeyMode -eq "background" -and [GmKeys]::GetForegroundWindow() -ne $h) {
        [GmKeys]::Post($h, [uint16]$k[0], [uint16]$k[1], [bool]$k[2]); return
    }
    if ([GmKeys]::GetForegroundWindow() -ne $h) {
        if ($script:Prev -eq [IntPtr]::Zero) { $script:Prev = [GmKeys]::GetForegroundWindow() }
        if (-not [GmKeys]::Focus($h)) { throw "couldn't bring the game forward" }
        Start-Sleep -Milliseconds 150
    }
    [GmKeys]::Key([uint16]$k[1], [bool]$k[2])
}

# One key, then a fresh look. $test: scriptblock on the new state that says a background
# key worked; only given for the harmless menu moves.
function Press($name, [scriptblock]$test = $null) {
    $h = Game-Handle
    if ($test -and $script:KeyMode -eq "test" -and $script:Prev -ne [IntPtr]::Zero) { Give-Focus-Back; Start-Sleep -Milliseconds 300 }
    if ($test -and $script:KeyMode -eq "test" -and [GmKeys]::GetForegroundWindow() -ne $h) {
        $k = $script:KeyCodes[$name]
    if ($null -eq $k -or $k.Count -ne 3) { throw "no key code for $name" }
        if ($PostDryRun) { $script:DryKeys += "$name (background)"; $script:DryAt++ }
        else { [GmKeys]::Post($h, [uint16]$k[0], [uint16]$k[1], [bool]$k[2]) }
        Start-Sleep -Milliseconds 800
        $l = Look
        if ($l -and (& $test $l.state)) { Set-KeyMode "background"; Post-Note "$name in the background: works, no focus needed from now on"; return $l }
        if ($l) { $l.bmp.Dispose() }
        Set-KeyMode "focus"
        Post-Note "$name in the background: the game ignored it, it comes forward for keys from now on"
    }
    Tap $name
    Start-Sleep -Milliseconds 600
    $l = Look
    Post-Note ("{0}: {1}" -f $name, $(if ($l) { $l.state.kind } else { "no picture" }))
    return $l
}

function Give-Focus-Back {
    if ($script:Prev -ne [IntPtr]::Zero) { [GmKeys]::Restore($script:Prev); $script:Prev = [IntPtr]::Zero }
}

# The results table's text joins the standings frames (classification_ocr.py names cars from it)
function Add-Table($bmp, $tag) {
    $lapB64 = if ($Recorder.LatestLap) { [Convert]::ToBase64String($Recorder.LatestLap) } else { $FinishLap }
    $t = [math]::Round(((Get-Date) - $started).TotalSeconds, 1)
    $read = $false
    foreach ($v in (Variants $bmp)) {
        $words = Read-Bitmap $v[1] $v[2]
        $v[1].Dispose()
        if (@($words | Where-Object { $_[0] -match $LapLike }).Count -ge 4) {
            [void]$frames.Add(@{ t = $t; st = 0; lap = $lapB64; screen = 0; src = "results"; variant = $v[0]; w = $bmp.Width; h = $bmp.Height; words = $words })
            $read = $true
        }
    }
    # only a picture whose rows were read counts (and is kept)
    if (-not $read) { return $false }
    if ($KeepDir) {
        New-Item -ItemType Directory -Force -Path $KeepDir | Out-Null
        $bmp.Save((Join-Path $KeepDir ("{0}-results-{1}.png" -f [IO.Path]::GetFileNameWithoutExtension($OutFile), $tag)), [System.Drawing.Imaging.ImageFormat]::Png)
    }
    $script:TablePics++
    return $true
}

# The bottom rows: Right moves from the side menu into the table, then Down to the very end.
# Always 22 Downs: $cars only counts the cars still in the session, but DNFs and drivers who
# left stay on the table (GreMi, 27 Nov 2026); extra Downs at the bottom do nothing.
function Scroll-Table($cars) {
    if ($PostDryRun -or $cars -le 8) { return }
    try {
        Start-Sleep -Milliseconds 500
        Tap "right"; Start-Sleep -Milliseconds 400
        for ($i = 0; $i -lt 22; $i++) { Tap "down"; Start-Sleep -Milliseconds 70 }
        $read = $false; $keptPic = $false
        for ($try = 0; $try -lt 3 -and -not $read; $try++) {
            Start-Sleep -Milliseconds 500
            $l2 = Look
            if ($l2) {
                if (-not $keptPic) { Keep-Post $l2.bmp "scrolled"; $keptPic = $true }
                try { $read = [bool](Add-Table $l2.bmp "2") } finally { $l2.bmp.Dispose() }
            }
        }
        Post-Note ("scrolled the table: right, down x22 ({0} cars): bottom rows {1}" -f $cars, $(if ($read) { "read" } else { "NOT read" }))
    } catch { Post-Note ("scroll failed: " + $_.Exception.Message) }
    finally { Give-Focus-Back }
}

# Keep the first results-table picture for later (a copy: the caller disposes its own)
$script:HeldTable = $null
$script:PodiumSkipped = $null
function Hold-Table($bmp) {
    if ($script:HeldTable -or -not $bmp) { return }
    $script:HeldTable = $bmp.Clone()
}

function Post-Race {
    if (-not $ReplaysDir) { $ReplaysDir = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "My Games\F1 25\replays" }
    # cars in the race: results packet when in, else the participants packet (both: count at byte 29)
    $res = if ((UidOf $Recorder.ResultsPacket) -eq $sessionUid) { $Recorder.ResultsPacket } else { $Recorder.LatestParticipants }
    $cars = if ($PostDryRun) { 10 } elseif ($res -and $res.Length -gt 29) { [int]$res[29] } else { 22 }
    $before = @{}
    if (Test-Path $ReplaysDir) { Get-ChildItem $ReplaysDir -Filter *.frr | ForEach-Object { $before[$_.Name] = $true } }
    $doKeys = $PostRace -eq "on"
    # only with OBS running (GreMi: no OBS = no stream = nothing needed)
    $probe = if ($PostDryRun) { $null } else { Obs-Shot }
    if ($probe) { $probe.Dispose() }
    elseif (-not $PostDryRun -and $script:ObsNote -match "OBS isn.t running") { return "After the race: skipped (OBS is closed)" }
    $deadline = (Get-Date).AddSeconds($PostSeconds)
    $script:TablePics = 0; $scrolled = $true; $saved = $false; $outcome = "results page not seen"; $scrollTried = $false; $s = $null
    $last = ""; $sawAwards = $false; $enters = 0; $asked = $null; $pageEnters = 0; $sawPage = $false; $podiumRetries = 0; $lobbyReads = 0
    Post-Note "watching for the results page ($cars cars, keys: $(if ($doKeys) { 'on' } else { 'off' }))"
    try {
        while ((Get-Date) -lt $deadline -and -not $saved) {
            if (-not $PostDryRun -and (UidOf $Recorder.LatestLap) -ne $sessionUid) { $outcome = "the next session started"; break }
            $l = Look
            if (-not $l) {
                if ($PostDryRun) { $outcome = "dry run: out of pictures"; break }
                if ((Game-Handle) -eq [IntPtr]::Zero) { $outcome = "the game closed"; break }
                Start-Sleep -Seconds 2; continue
            }
            $s = $l.state
            if ($s.kind -ne $last) { Keep-Post $l.bmp $s.kind; Post-Note ("{0}: {1}" -f $s.kind, ($s.text -replace '\s+', ' ').Substring(0, [math]::Min(300, $s.text.Length))); $last = $s.kind }
            if ($s.kind -eq "awards") { $sawAwards = $true }
            # the lobby after the awards ends it, but only when read twice in a row (one misread mustn't)
            if ($s.kind -eq "lobby") { $lobbyReads++ } else { $lobbyReads = 0 }
            if ($s.kind -eq "lobby" -and $sawAwards -and $lobbyReads -ge 2) { $outcome = "back in the lobby before the results page"; $l.bmp.Dispose(); break }
            # the table picture is read AFTER the save (its OCR takes seconds the countdown may not have)
            if ($s.kind -eq "table") { Hold-Table $l.bmp; $outcome = "results table pictured" }
            # podium skipped but still up (the Enter didn't take, or the dark walk-off scene follows): Enter
            # again every 3 s on an empty/dark screen without race HUD, up to 10 times, until XP/awards show
            if ($doKeys -and $s.kind -eq "other" -and $script:PodiumSkipped -and -not $sawPage -and $podiumRetries -lt 10 -and
                ((Get-Date) - $script:PodiumSkipped).TotalSeconds -ge 3 -and -not ($s.text -match 'km/h|kph|mph|\bdrs\b|\bers\b')) {
                try { Tap "enter"; $podiumRetries++; $script:PodiumSkipped = Get-Date; Post-Note "podium still up: Enter ($podiumRetries)" } catch { } finally { Give-Focus-Back }
            }
            # a lobby read ("loading..." right after the podium Enter) doesn't count as a page seen
            if ($s.kind -in @("xp", "awards", "table", "results", "menu", "saved")) { $sawPage = $true }
            $l.bmp.Dispose()
            # XP and awards pages wait for Enter (one countdown runs for all of them, so no waiting)
            if ($doKeys -and $s.kind -in @("xp", "awards")) {
                if (++$pageEnters -gt 12) { $outcome = "the XP/awards pages didn't move on"; break }
                $was = $s.kind
                $l = Press "enter" { param($x) $x.kind -ne $was }
                if ($l) { if ($l.state.kind -ne $last) { Keep-Post $l.bmp $l.state.kind; $last = $l.state.kind }; $l.bmp.Dispose() }
                Start-Sleep -Milliseconds 300
                continue
            }
            if (-not $doKeys -or $s.kind -notin @("table", "results", "menu", "saved", "error")) {
                if ($doKeys) { Start-Sleep -Milliseconds 400 } else { Start-Sleep -Seconds 2 }
                continue
            }

            # the results page: act, reading the screen before every key
            for ($step = 0; $step -lt 40 -and -not $saved; $step++) {
                if ($s.kind -eq "table" -and -not $scrolled) {
                    # rows 15 and up: scroll to the bottom, picture, back up
                    $n = $cars
                    for ($i = 0; $i -lt $n; $i++) { Tap $ScrollKey; Start-Sleep -Milliseconds 120 }
                    Start-Sleep -Milliseconds 500
                    $l2 = Look
                    if ($l2 -and $l2.state.kind -eq "table") { [void](Add-Table $l2.bmp "2") }
                    if ($l2) { $l2.bmp.Dispose() }
                    $up = if ($ScrollKey -eq "pagedown") { "pageup" } else { "up" }
                    for ($i = 0; $i -lt $n; $i++) { Tap $up; Start-Sleep -Milliseconds 120 }
                    Start-Sleep -Milliseconds 400
                    $scrolled = $true
                    $l = Look; if (-not $l) { break }; $s = $l.state; $l.bmp.Dispose(); continue
                }
                if ($s.kind -eq "table" -or $s.kind -eq "results") {
                    if (++$enters -gt 4) { $outcome = "Enter didn't open the menu"; break }
                    $l = Press "enter"
                }
                elseif ($s.kind -eq "menu") {
                    if ($s.selected -eq 1) {
                        if ($asked -and ((Get-Date) - $asked).TotalSeconds -lt 8) { Start-Sleep -Milliseconds 800; $l = Look }   # still saving
                        else { $asked = Get-Date; $l = Press "enter" }
                    }
                    elseif ($s.selected -lt 1) { $l = Press "down" { param($x) $x.kind -eq "menu" -and $x.selected -eq 1 } }
                    else { $l = Press "up" { param($x) $x.kind -eq "menu" -and $x.selected -lt $s.selected } }
                }
                elseif ($s.kind -eq "saved") {
                    $l = Press "enter"
                    $saved = $true; $outcome = "saved"
                }
                elseif ($s.kind -eq "error") { $outcome = "the game said: " + $s.text; $deadline = Get-Date; break }
                else { break }   # not the results page (any more)
                if (-not $l) { break }
                if ($l.state.kind -ne $s.kind) { Keep-Post $l.bmp $l.state.kind }
                # online the winner popup goes straight to the side menu, with the table beside it
                # (the small menu-reading OCR misses the lap times; Add-Table reads it at full size)
                if (($l.state.kind -eq "menu" -or ($l.state.kind -eq "table" -and $l.state.laps -ge 4)) -and -not $script:HeldTable) { Hold-Table $l.bmp }
                $s = $l.state; $l.bmp.Dispose()
                # saving takes ~2 s: wait for the dialog instead of pressing on
                if ($asked -and $s.kind -ne "saved" -and $s.kind -ne "menu") {
                    for ($w = 0; $w -lt 5; $w++) {
                        Start-Sleep -Milliseconds 800
                        $l = Look; if (-not $l) { break }
                        $s = $l.state; $l.bmp.Dispose()
                        if ($s.kind -eq "saved") { break }
                    }
                }
            }
            # after the save: a second picture of the bottom rows (Right into the table, Down x22)
            if ($saved -and -not $scrollTried) { $scrollTried = $true; Scroll-Table $cars }
            Give-Focus-Back
            if (-not $saved) { Start-Sleep -Seconds 2 }
        }
    } catch {
        $outcome = "{0} (line {1}: {2})" -f $_.Exception.Message, $_.InvocationInfo.ScriptLineNumber, $_.InvocationInfo.Line.Trim()
    } finally {
        Give-Focus-Back
    }
    # the save wasn't confirmed, but the results page is still up: scroll for the bottom rows anyway
    if ($doKeys -and -not $saved -and -not $scrollTried -and $s -and $s.kind -in @("table", "results", "menu", "saved", "error")) {
        $scrollTried = $true
        try { Scroll-Table $cars } catch { Post-Note ("scroll failed: " + $_.Exception.Message) } finally { Give-Focus-Back }
    }
    # the results table held during the save: read it now (first picture of rows 1-14)
    if ($script:HeldTable) {
        try { [void](Add-Table $script:HeldTable "1") } catch { Post-Note ("table picture failed: " + $_.Exception.Message) }
        $script:HeldTable.Dispose(); $script:HeldTable = $null
    }

    $file = $null
    if ($saved) {
        for ($i = 0; $i -lt 20 -and -not $file; $i++) {
            Start-Sleep -Milliseconds 500
            $file = Get-ChildItem $ReplaysDir -Filter *.frr -ErrorAction SilentlyContinue |
                Where-Object { -not $before.ContainsKey($_.Name) } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
        }
        if ($file -and $KeepDir) {
            $row = @{ replay = $file.Name; mb = [math]::Round($file.Length / 1MB); telemetry = $Recording; saved = (Get-Date).ToString("s") } | ConvertTo-Json -Compress
            try { Add-Content -Path (Join-Path $KeepDir "replays-log.jsonl") -Value $row -Encoding UTF8 } catch { }
        }
    }
    $pics = if ($script:TablePics) { "results table: $($script:TablePics) picture(s)" } else { "results table not pictured" }
    $rep = if ($file) { "replay saved: $($file.Name) ($([math]::Round($file.Length / 1MB)) MB)" }
           elseif ($saved) { "replay saved (file not found in $ReplaysDir yet)" }
           elseif ($doKeys) { "replay not saved: $outcome" } else { "watch only" }
    $sum = "After the race: $pics; $rep$(if ($doKeys) { ' [keys: ' + $script:KeyMode + ']' })"
    Post-Note $sum
    if ($KeepDir) { try { Add-Content -Path (Join-Path $KeepDir "post-race-log.txt") -Value (@("", "== $Recording") + $script:PostLog) } catch { } }
    return $sum
}

if ($PostImage) {
    $bmp = [System.Drawing.Bitmap]::FromFile((Resolve-Path $PostImage))
    $s = Screen-State $bmp
    Write-Output ("{0}{1}: {2}" -f $s.kind, $(if ($s.kind -eq "menu") { " " + $script:MenuItems[$s.selected] } else { "" }), $s.text)
    $bmp.Dispose()
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
    return
}

$frames = New-Object System.Collections.ArrayList
$good = 0; $goodFinal = 0
$best = $null; $bestScore = 0
$first = $null   # the first picture, kept for checking when nothing could be read
$started = Get-Date
# Everything is tied to this race's session id: packets of the next session (the lobby moved
# on) are never mixed in, and a new session ends the capture.
function UidOf($b) { if ($b -and $b.Length -ge 15) { [BitConverter]::ToUInt64($b, 7) } else { [uint64]0 } }
$sessionUid = if ($FinishLap) { UidOf ([Convert]::FromBase64String($FinishLap)) }
              elseif ($Recorder) { UidOf $Recorder.LatestLap } else { [uint64]0 }
$startParts = if ($Recorder -and (UidOf $Recorder.LatestParticipants) -eq $sessionUid) { $Recorder.LatestParticipants } else { $null }
$resultsSince = $null
$postNow = $null; $postSeen = 0
$podiumSeen = 0; $podiumEnters = 0; $podiumAt = [datetime]::MinValue
$doneSince = $null; $doneChecks = 0; $podiumWhy = ""
# every car is done (lap data result status, byte 45 of each car: 2 = still racing, 3+ = finished/DNF/DSQ/...)
function All-Done($p) {
    if (-not $p -or $p.Length -lt 64) { return $false }
    $n = if ([BitConverter]::ToUInt16($p, 0) -ge 2026) { 24 } else { 22 }
    $body = $p.Length - 29 - 2
    if ($body -le 0 -or $body % $n -ne 0) { return $false }
    $size = $body / $n
    if ($size -le 45) { return $false }
    $any = $false
    for ($i = 0; $i -lt $n; $i++) { $s = $p[29 + $i * $size + 45]; if ($s -eq 2) { return $false }; if ($s -ge 3) { $any = $true } }
    return $any
}
$lapSeen = $null; $lapSince = Get-Date   # the game's latest lap packet and when it last changed
$inv = [Globalization.CultureInfo]::InvariantCulture
if ($PostDryRun) {
    $script:DryShots = @(Get-ChildItem $PostDryRun -File | Where-Object { $_.Extension -match '^\.(png|jpg)$' } | Sort-Object Name | ForEach-Object { $_.FullName })
    if (-not $KeepDir) { $KeepDir = Join-Path $tmp "keep" }
    $script:KeyModeFile = ""; $script:KeyMode = "test"
    $sum = Post-Race
    $script:PostLog | ForEach-Object { Write-Output $_ }
    Write-Output ("keys: " + ($script:DryKeys -join ", "))
    Write-Output $sum
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
    return
}
try {
while ($true) {
    $t = [math]::Round(((Get-Date) - $started).TotalSeconds, 1)
    if ($Recorder -and $sessionUid -and (UidOf $Recorder.LatestLap) -ne $sessionUid) { break }   # next session started
    # the game stopped sending (left to the menu, closed or crashed): nothing more will come
    if ($Recorder) {
        if (-not [object]::ReferenceEquals($Recorder.LatestLap, $lapSeen)) { $lapSeen = $Recorder.LatestLap; $lapSince = Get-Date }
        elseif (((Get-Date) - $lapSince).TotalSeconds -ge 45) { break }
    }
    # the live standings as the game sees them right now: the anchor for the tower rows
    $lap = if ($Recorder -and $Recorder.LatestLap) { [Convert]::ToBase64String($Recorder.LatestLap) } else { $FinishLap }
    $st = if ($Recorder -and $Recorder.LatestLap) { [BitConverter]::ToSingle($Recorder.LatestLap, 15) } else { $FinishTime }
    $final = $Recorder -and $sessionUid -and (UidOf $Recorder.ResultsPacket) -eq $sessionUid
    if ($final -and -not $resultsSince) { $resultsSince = Get-Date }
    $si = 0
    foreach ($shot in (Shots)) {
        $kept = $false
        foreach ($v in (Variants $shot)) {
            $words = Read-Bitmap $v[1] $v[2]
            $v[1].Dispose()
            # classification screen: lap times; standings tower: gaps (+1.234) and DNFs
            $laps = @($words | Where-Object { $_[0] -match $LapLike }).Count
            $gaps = @($words | Where-Object { $_[0] -match $GapLike }).Count
            if ($laps -ge 4 -or $gaps -ge 4) {
                [void]$frames.Add(@{ t = $t; st = $st; lap = $lap; screen = $si; src = $script:ShotSrc; variant = $v[0]; w = $shot.Width; h = $shot.Height; words = $words })
                $kept = $true
                if ($laps + $gaps -gt $bestScore -and $KeepDir) {
                    if ($best) { $best.Dispose() }
                    $best = $shot.Clone(); $bestScore = $laps + $gaps
                }
            }
        }
        if ($kept) { $good++; if ($final) { $goodFinal++ } }
        if (-not $first -and $KeepDir) { $first = $shot.Clone() }
        # the post-race pages are up (podium over): the after-race part takes over now. Online the
        # results packet only comes when the lobby is back, after the countdown (14 Nov 2026).
        if ($PostRace -in @("watch", "on") -and $script:ShotSrc -eq "obs" -and -not $kept -and $Recorder) {
            # only the XP and awards pages count (the race HUD can read like "results"), seen twice
            # in a row, so the standings tower keeps being read until the podium is over
            $ss = Screen-State $shot
            $k = $ss.kind
            if ($k -in @("xp", "awards")) { $postSeen++; if ($postSeen -ge 2) { $postNow = $k } } else { $postSeen = 0 }
            # after a podium skip the pages can fly by: any after-race page hands over at once
            if ($podiumEnters -gt 0 -and $k -in @("xp", "awards", "results", "table", "menu")) { $postNow = $k }
            # the podium celebration (~20 s) is skipped with Enter (GreMi, 25 Nov 2026), so the results
            # page comes before the lobby countdown ends. Only when BOTH hold:
            #  a) GreMi finished, and the lap data says every car is done (no "racing" status) on two
            #     checks in a row at least 3 s apart;
            #  b) two pictures in a row look like the podium: not a known page, no standings tower
            #     (not kept), no race HUD (no lap times, gaps, speed, lap counter).
            if ($PostRace -eq "on" -and -not $postNow -and $podiumEnters -lt 12) {
                $done = $FinishLap -and (All-Done $Recorder.LatestLap)
                if ($done) { if (-not $doneSince) { $doneSince = Get-Date; $doneChecks = 0 }; $doneChecks++ } else { $doneSince = $null; $doneChecks = 0 }
                # (was 3 s apart: every second here counts, the lobby can come back ~10 s after the results, 25 Nov 2026)
                $carsDone = $done -and $doneChecks -ge 2 -and ((Get-Date) - $doneSince).TotalSeconds -ge 1
                $words = @(($ss.text -split '[\s|]+') | Where-Object { $_ })
                $hud = @($words | Where-Object { $_ -match $LapLike -or $_ -match $GapLike }).Count -gt 0 -or
                       $ss.text -match 'km/h|kph|mph|\blap\s*\d+\s*/\s*\d+|\bpos\b|\bdrs\b|\bers\b'
                $looks = $k -eq "other" -and -not $hud
                if ($looks) { $podiumSeen++ } else { $podiumSeen = 0 }
                $why = "cars done: $(if ($carsDone) { 'yes' } elseif ($done) { 'settling' } else { 'no' }); screen: $(if ($looks) { "podium-like x$podiumSeen" } else { $k + $(if ($hud) { ' + race HUD' }) })"
                if ($why -ne $podiumWhy) { Post-Note "podium check: $why"; $podiumWhy = $why }
                if ($carsDone -and $podiumSeen -ge 2) {
                    if ($podiumEnters -eq 0) { Keep-Post $shot "podium"; Post-Note ("podium: confirmed, screen text: " + ($ss.text -replace '\s+', ' ').Substring(0, [math]::Min(200, $ss.text.Length))) }
                    if (((Get-Date) - $podiumAt).TotalSeconds -ge 2) {
                        # hand over to the after-race part at once (it looks every ~1 s, this loop only every few s);
                        # it presses Enter again if the podium is still up (Monaco 25 Nov 2026: 6 s lost here)
                        try { Tap "enter"; $podiumEnters++; $podiumAt = Get-Date; Post-Note "podium: Enter to skip ($podiumEnters)"; $postNow = "after-podium"; $script:PodiumSkipped = Get-Date }
                        catch { Post-Note ("podium skip failed: " + $_.Exception.Message); $podiumEnters = 99 }
                        finally { Give-Focus-Back }   # GreMi's own window gets the focus back right away
                    }
                }
            }
        }
        $shot.Dispose()
        $si++
    }
    if ($postNow) { Post-Note "standings: stopped after $good screenshots, the $postNow page is up"; break }
    $elapsed = ((Get-Date) - $started).TotalSeconds
    if ($ImagePath -or $elapsed -ge $Seconds) { break }
    if (-not $Recorder -and $good -ge $WantScreens) { break }
    # after the results packet: a few frames of the classification screen, or 60 s, then stop
    if ($resultsSince -and ($goodFinal -ge $WantScreens -or ((Get-Date) - $resultsSince).TotalSeconds -ge 60)) { break }
    Start-Sleep -Seconds $Every
}
# after a race (not quali): the results page, its table and the full race replay
$postSummary = $null
# GreMi finished this race (or its results are in), and the after-race pages are up or still to come
if ($PostRace -in @("watch", "on") -and $Recorder -and $sessionUid -and -not $ImagePath -and
    ($FinishLap -or (UidOf $Recorder.ResultsPacket) -eq $sessionUid) -and (UidOf $Recorder.LatestLap) -eq $sessionUid) {
    $postSummary = Post-Race
}
} finally { Give-Focus-Back; Obs-Cleanup }   # GreMi's window back in front (if a key took it); the off-canvas game source out of OBS again

if ($Recorder) {
    if ((UidOf $Recorder.ResultsPacket) -eq $sessionUid) { $Results = [Convert]::ToBase64String($Recorder.ResultsPacket) }
    if ((UidOf $Recorder.LatestParticipants) -eq $sessionUid) { $startParts = $Recorder.LatestParticipants }
    if ($startParts) { $Participants = [Convert]::ToBase64String($startParts) }
}

# Payload: the packets and every kept frame's words
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append('{"v":2,"recording":' + (Json-Text $Recording) + ',"captured":"' + (Get-Date).ToString("s") +
    '","finish_time":' + $FinishTime.ToString($inv) + ',"finish_lap":"' + $FinishLap +
    '","results":"' + $Results + '","participants":"' + $Participants + '","frames":[')
for ($i = 0; $i -lt $frames.Count; $i++) {
    $f = $frames[$i]
    if ($i) { [void]$sb.Append(',') }
    [void]$sb.Append('{"t":' + $f.t.ToString($inv) + ',"st":' + ([double]$f.st).ToString($inv) + ',"lap":"' + $f.lap +
        '","screen":' + $f.screen + ',"src":"' + $f.src + '","variant":"' + $f.variant + '","w":' + $f.w + ',"h":' + $f.h + ',"words":[')
    for ($j = 0; $j -lt $f.words.Count; $j++) {
        $w = $f.words[$j]
        if ($j) { [void]$sb.Append(',') }
        $nums = ($w[1..4] | ForEach-Object { ([double]$_).ToString([Globalization.CultureInfo]::InvariantCulture) }) -join ','
        [void]$sb.Append('[' + (Json-Text $w[0]) + ',' + $nums + ']')
    }
    [void]$sb.Append(']}')
}
[void]$sb.Append(']}')
$plain = [Text.Encoding]::UTF8.GetBytes($sb.ToString())

# Encrypt: RSA-OAEP wraps a fresh AES-256 key + HMAC key; AES-CBC, HMAC-SHA256 over IV + data
$keys = New-Object byte[] 64
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($keys)
$rsa = New-Object Security.Cryptography.RSACryptoServiceProvider
$rsa.FromXmlString($PublicKeyXml)
$wrapped = $rsa.Encrypt($keys, $true)
$aes = New-Object Security.Cryptography.AesManaged
$aes.KeySize = 256; $aes.Mode = "CBC"; $aes.Padding = "PKCS7"
$aes.Key = [byte[]]$keys[0..31]
$aes.GenerateIV()
$ct = $aes.CreateEncryptor().TransformFinalBlock($plain, 0, $plain.Length)
$hm = New-Object Security.Cryptography.HMACSHA256 (, [byte[]]$keys[32..63])
$ms = New-Object IO.MemoryStream
$ms.Write($aes.IV, 0, 16); $ms.Write($ct, 0, $ct.Length)
$tag = $hm.ComputeHash($ms.ToArray())

$out = New-Object IO.MemoryStream
$magic = [Text.Encoding]::ASCII.GetBytes("GMCLS1`n")
$out.Write($magic, 0, $magic.Length)
$out.Write([BitConverter]::GetBytes([uint16]$wrapped.Length), 0, 2)
$out.Write($wrapped, 0, $wrapped.Length)
$body = $ms.ToArray(); $out.Write($body, 0, $body.Length)
$out.Write($tag, 0, $tag.Length)
New-Item -ItemType Directory -Force -Path (Split-Path $OutFile) | Out-Null
[IO.File]::WriteAllBytes("$OutFile.part", $out.ToArray())
Move-Item -Force "$OutFile.part" $OutFile

if ($best) {
    New-Item -ItemType Directory -Force -Path $KeepDir | Out-Null
    $best.Save((Join-Path $KeepDir ([IO.Path]::GetFileNameWithoutExtension($OutFile) + ".png")), [System.Drawing.Imaging.ImageFormat]::Png)
    $best.Dispose()
} elseif ($first) {
    # nothing readable: keep what the first picture showed, to see why
    New-Item -ItemType Directory -Force -Path $KeepDir | Out-Null
    $first.Save((Join-Path $KeepDir ([IO.Path]::GetFileNameWithoutExtension($OutFile) + "-nothing-read.png")), [System.Drawing.Imaging.ImageFormat]::Png)
}
if ($first) { $first.Dispose() }
Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
$via = if ($script:FromObs) { "OBS $($script:FromObs)x" } else { "" }
if ($script:FromScreen) { $via = ($via + ", monitors $($script:FromScreen)x").TrimStart(", ") }
if ($script:FromScreen -and $script:ObsNote -and $script:ObsNote -ne "ok") { $via += " (OBS: $($script:ObsNote))" }
$line = "Classification: {0} frames from {1} screenshots kept -> {2} [{3}]" -f $frames.Count, $good, (Split-Path $OutFile -Leaf), $via
if ($KeepDir) {   # also in a log next to the pictures, in case the uploader window doesn't show it
    try { Add-Content -Path (Join-Path $KeepDir "capture-log.txt") -Value ("[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $line) } catch { }
}
Write-Output $line
if ($postSummary) { Write-Output $postSummary }
