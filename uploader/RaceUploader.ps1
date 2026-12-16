# GreMi Gang race uploader
#
# Watches the Pits n' Giggles save folder (data\<date>\race-info\) and sends
# every new save to gremigaming/race-stats on GitHub. The site rebuilds itself
# a few minutes after each upload.
#
# First run asks for the save folder (found automatically when possible) and a
# GitHub token. Both are stored in %APPDATA%\GreMiRaceUploader, the token
# encrypted for this Windows account only.
#
# It also records your own car's detailed telemetry (inputs, speed, wheel slip,
# suspension, tyre temps) with TelemetryRecorder.cs, which must sit next to this
# script. Pits n' Giggles forwards the game's data to it: Settings > UDP
# Forwarding > Target 1 = 127.0.0.1:20778. One file per session goes to the
# "telemetry" release of gremigaming/race-stats.
#
# In every race, ClassificationCapture.ps1 (also next to this script) reads the
# standings (from the moment you finish) with Windows' OCR, so the site knows who
# drove the cars with hidden names. The pictures come from OBS's game source when
# OBS runs (so you can switch screens or scenes), else from the monitors. Only the
# words go out, encrypted (.gmcls); the best screenshot stays in
# %APPDATA%\GreMiRaceUploader\classification. If OBS's WebSocket server has a
# password the uploader can't find, it asks for it once (kept encrypted, like the token).

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = "gremigaming/race-stats"
$Api = "https://api.github.com/repos/$Repo"
$ConfigDir = Join-Path $env:APPDATA "GreMiRaceUploader"
$ConfigFile = Join-Path $ConfigDir "config.json"
$DoneFile = Join-Path $ConfigDir "uploaded.txt"
$CheckEverySeconds = 2   # a new race save goes out within ~5 s (GreMi: on the site within 2 minutes)
$TelemetryPort = 20778
$TelemetryDir = Join-Path $ConfigDir "telemetry"
$TelemetrySentDir = Join-Path $TelemetryDir "sent"
$TelemetryTag = "telemetry"
$KeepSentDays = 30
$LiveFile = Join-Path $ConfigDir "live.json"
$LiveUrl = "wss://live.gremigaming.com/ingest"
$ShotsDir = Join-Path $ConfigDir "classification"
# After each race (ClassificationCapture.ps1 -PostRace): "on" = results table pictures +
# full race replay save, "watch" = only look (no keys), "off". Override: "postRace" in config.json.
$DefaultPostRace = "on"

function Say($text, $color = "Gray") {
    Write-Host ("[{0}] {1}" -f (Get-Date -Format "HH:mm:ss"), $text) -ForegroundColor $color
}

# ------------------------------------------------------------------ settings

function Find-DataFolder {
    Say "Looking for the Pits n' Giggles save folder..."
    $roots = @($env:USERPROFILE, $env:LOCALAPPDATA, ${env:ProgramFiles}, ${env:ProgramFiles(x86)}) |
        Where-Object { $_ -and (Test-Path $_) }
    $found = foreach ($root in $roots) {
        Get-ChildItem -Path $root -Directory -Recurse -Depth 7 -Filter "race-info" -ErrorAction SilentlyContinue |
            Where-Object { $_.Parent.Name -match '^\d{4}_\d{2}_\d{2}$' -and $_.Parent.Parent.Name -eq "data" } |
            ForEach-Object { $_.Parent.Parent.FullName }
    }
    $found = @($found | Sort-Object -Unique)
    if ($found.Count -eq 1) { return $found[0] }
    if ($found.Count -gt 1) {
        Write-Host ""
        for ($i = 0; $i -lt $found.Count; $i++) { Write-Host ("  {0}) {1}" -f ($i + 1), $found[$i]) }
        $pick = Read-Host "Several save folders found. Type the number of the one to use"
        return $found[[int]$pick - 1]
    }
    Say "Couldn't find it by myself. Pick the 'data' folder next to Pits n' Giggles." Yellow
    Add-Type -AssemblyName System.Windows.Forms
    $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
    $dialog.Description = "Pick the Pits n' Giggles 'data' folder (it holds folders like 2026_09_30)"
    if ($dialog.ShowDialog() -ne "OK") { throw "No folder picked." }
    return $dialog.SelectedPath
}

function Get-Settings {
    if (Test-Path $ConfigFile) {
        $c = Get-Content $ConfigFile -Raw | ConvertFrom-Json
        $secure = $c.token | ConvertTo-SecureString
        $token = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
            [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
        return @{ DataDir = $c.dataDir; Token = $token; ObsPassword = (Unprotect $c.obsPassword); ObsAsked = [bool]$c.obsAsked
            PostRace = $(if ($c.postRace) { [string]$c.postRace } else { $DefaultPostRace }) }
    }
    New-Item -ItemType Directory -Force -Path $ConfigDir | Out-Null
    $dataDir = Find-DataFolder
    Say "Save folder: $dataDir" Green
    Write-Host ""
    Write-Host "Paste your GitHub token (it starts with github_pat_) and press Enter."
    Write-Host "Right-click pastes in this window. The token stays on this PC, encrypted."
    $secure = Read-Host "Token" -AsSecureString
    $token = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
    $token = $token.Trim()
    Test-Token $token
    @{ dataDir = $dataDir; token = ($secure | ConvertFrom-SecureString) } |
        ConvertTo-Json | Set-Content $ConfigFile
    Add-Autostart
    return @{ DataDir = $dataDir; Token = $token; ObsPassword = ""; ObsAsked = $false; PostRace = $DefaultPostRace }
}

function Unprotect($text) {
    if (-not $text) { return "" }
    try {
        $secure = $text | ConvertTo-SecureString
        return [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
    } catch { return "" }
}

function Save-Setting($name, $value) {
    $c = Get-Content $ConfigFile -Raw | ConvertFrom-Json
    $c | Add-Member -NotePropertyName $name -NotePropertyValue $value -Force
    $c | ConvertTo-Json | Set-Content $ConfigFile
}

# OBS check at start: can the standings be read from OBS's game source? Asks once for
# the OBS WebSocket password when OBS wants one and it isn't in OBS's settings file.
function Test-Obs($settings) {
    $capture = Join-Path $PSScriptRoot "ClassificationCapture.ps1"
    if (-not (Test-Path $capture)) { return }
    $run = {
        try { [string](& $capture -TestObs -KeepDir $ShotsDir -ObsPassword $script:ObsPassword | Select-Object -Last 1) }
        catch { "OBS not used: $($_.Exception.Message)" }
    }
    $r = & $run
    if ($r -match 'password' -and -not $settings.ObsAsked) {
        Say "OBS wants its WebSocket password, so the standings can be read from OBS while you're on another screen." Yellow
        Write-Host "In OBS: Tools > WebSocket Server Settings > Show Connect Info > Server Password: copy it,"
        Write-Host "paste it here and press Enter (Enter alone skips; the monitors are read instead)."
        $secure = Read-Host "OBS password" -AsSecureString
        $pw = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)).Trim()
        Save-Setting "obsAsked" $true
        $settings.ObsAsked = $true
        if ($pw) {
            Save-Setting "obsPassword" ($pw | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString)
            $script:ObsPassword = $pw
            $r = & $run
        }
    }
    if ($r -like "OBS ok*") {
        Say "$r - standings are read from OBS after each race, so you can switch screens and scenes." Green
    } else {
        Say "$r. Until OBS works the standings are read from your monitors (stay on the game after the flag)." Yellow
        if ($r -match 'password' -and $settings.ObsAsked) {
            Say "To give the OBS password again: delete `"obsAsked`" and `"obsPassword`" in $ConfigFile and restart." Yellow
        }
    }
}

function Test-Token($token) {
    try {
        $r = Invoke-RestMethod -Uri $Api -Headers (Headers $token)
    } catch {
        throw "GitHub didn't accept that token. Run the uploader again and paste a new one."
    }
    if (-not $r.permissions.push) {
        throw "The token can read race-stats but can't upload. Give it Contents: Read and write."
    }
    Say "Token works." Green
}

function Add-Autostart {
    $answer = Read-Host "Start the uploader automatically when Windows starts? (Y/N)"
    if ($answer -notmatch '^[Yy]') { return }
    $startup = [Environment]::GetFolderPath("Startup")
    $bat = Join-Path $startup "GreMi Race Uploader.bat"
    $line = 'start "GreMi Race Uploader" /min powershell -NoProfile -ExecutionPolicy Bypass -File "{0}"' -f $PSCommandPath
    Set-Content -Path $bat -Value $line -Encoding ASCII
    Say "Added to Windows startup." Green
}

# ------------------------------------------------------------------ uploading

function StatusOf($err) {
    $code = $err.Exception.Response.StatusCode
    if ($null -eq $code) { return 0 }
    return [int]$code
}

function Headers($token) {
    @{
        Authorization          = "Bearer $token"
        Accept                 = "application/vnd.github+json"
        "User-Agent"           = "GreMi-Race-Uploader"
        "X-GitHub-Api-Version" = "2022-11-28"
    }
}

function Send-Race($file, $token) {
    # Only multiplayer sessions go to the site; career and Grand Prix saves stay on this PC
    $data = $null
    try { $data = Get-Content -Raw -Path $file.FullName | ConvertFrom-Json } catch {
        # Pits n' Giggles is still writing it (doesn't parse yet): try again next round. After a
        # minute it goes as it is, so a save that never parses can't hold up the uploads forever.
        if ($file.LastWriteTime -gt (Get-Date).AddSeconds(-60)) { return $null }
    }
    if ($data -and $data.'session-info' -and $data.'session-info'.'network-game' -ne 1) {
        return "skipped (not multiplayer)"
    }
    $day = $file.Directory.Parent.Name
    $path = "races/$day/" + [Uri]::EscapeDataString($file.Name)
    $url = "$Api/contents/$path"
    $liveResult = $null
    $liveError = $null
    if ($script:LiveToken) {
        try {
            $liveResult = [GmLiveArtifactUploader]::Upload($LiveUrl, $script:LiveToken, "race", $day, $file.Name, $file.FullName)
        } catch { $liveError = $_.Exception.Message }
    }
    $archiveResult = "uploaded"
    try {
        Invoke-RestMethod -Uri ("{0}?ref=main" -f $url) -Headers (Headers $token) | Out-Null
        $archiveResult = "already there"
    } catch {
        if ((StatusOf $_) -ne 404) { throw }
        $body = @{
            message = "race: $($file.Name)"
            content = [Convert]::ToBase64String([IO.File]::ReadAllBytes($file.FullName))
            branch  = "main"
        } | ConvertTo-Json
        try {
            Invoke-RestMethod -Method Put -Uri $url -Headers (Headers $token) -Body $body -ContentType "application/json" | Out-Null
        } catch {
            # GitHub sometimes answers 422 while the file did get saved (a commit landed on main at
            # the same moment). Only call it archived when GitHub really has the file now.
            if ((StatusOf $_) -ne 422) { throw }
            $err = $_
            Start-Sleep -Seconds 2
            try { Invoke-RestMethod -Uri ("{0}?ref=main" -f $url) -Headers (Headers $token) | Out-Null } catch { throw $err }
        }
    }
    # the live server refuses a file it can never take (an empty or cut-off recording): that won't
    # change by retrying, so it counts as done (GitHub has it) instead of failing every few seconds
    if ($liveError -match 'invalid artifact size') { $liveError = $null; $liveResult = "live skipped (too small)" }
    if ($liveError) { throw "archived on GitHub; live publish will retry ($liveError)" }
    if ($liveResult) { return "$archiveResult, $liveResult" }
    return $archiveResult
}

# ------------------------------------------------------------------ telemetry

function Start-Recorder {
    $source = Join-Path $PSScriptRoot "TelemetryRecorder.cs"
    if (-not (Test-Path $source)) {
        Say "TelemetryRecorder.cs isn't next to this script, so driving telemetry isn't recorded." Yellow
        return $null
    }
    try {
        if (-not ("GmTelemetryRecorder" -as [type])) { Add-Type -Path $source }
        $recorder = New-Object GmTelemetryRecorder -ArgumentList $TelemetryDir, $TelemetryPort
        $recorder.Start()
        Say "Telemetry recorder listening on 127.0.0.1:$TelemetryPort (Pits n' Giggles UDP Forwarding target)." Cyan
        return $recorder
    } catch {
        Say "Telemetry recorder couldn't start, race uploads still work ($($_.Exception.Message))" Yellow
        return $null
    }
}

# Live Race Viewer: a light copy of the recorder's data goes to the live server
# (gremigaming/race-control-stats live/). Asks once for the live token that the
# server setup printed; Enter skips it (delete live.json to be asked again).
function Start-Live($recorder) {
    $script:LiveToken = $null
    if (-not (Test-Path $LiveFile)) {
        Write-Host ""
        Write-Host "Live Race Viewer: paste the live token from the server setup and press Enter."
        Write-Host "Just press Enter to skip (races still upload as before)."
        $secure = Read-Host "Live token" -AsSecureString
        $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
            [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)).Trim()
        if ($plain) { @{ token = ($secure | ConvertFrom-SecureString) } | ConvertTo-Json | Set-Content $LiveFile }
        else { @{ off = $true } | ConvertTo-Json | Set-Content $LiveFile }
    }
    $c = Get-Content $LiveFile -Raw | ConvertFrom-Json
    if ($c.off -or -not $c.token) { return $null }
    $token = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR(($c.token | ConvertTo-SecureString))).Trim()
    $script:LiveToken = $token
    if (-not ("GmLiveArtifactUploader" -as [type])) {
        $source = Join-Path $PSScriptRoot "TelemetryRecorder.cs"
        if (-not (Test-Path $source)) {
            Say "TelemetryRecorder.cs is missing, so direct live publishing is unavailable." Yellow
            $script:LiveToken = $null
            return $null
        }
        try { Add-Type -Path $source } catch {
            Say "Live artifact uploader couldn't load ($($_.Exception.Message))." Yellow
            $script:LiveToken = $null
            return $null
        }
    }
    if (-not $recorder) { return $null }
    try {
        $live = New-Object GmLiveUplink -ArgumentList $LiveUrl, $token
        $live.Start()
        $recorder.Live = $live
        Say "Live viewer uplink on (sends to live.gremigaming.com while you're in a session)." Cyan
        return $live
    } catch {
        Say "Live uplink couldn't start, everything else still works ($($_.Exception.Message))" Yellow
        return $null
    }
}

# GreMi, 16 Dec 2026: the GridMi Hub (race-stats hub/, run by the GridMi app) is the live server on
# this PC. The OBS overlay reads it without going over the internet. It gets its own copy of the
# uplink; the cloud server keeps getting everything exactly as before.
function Start-LocalHub($recorder) {
    if (-not $recorder) { return $null }
    $tokenFile = Join-Path $env:USERPROFILE "GridMi\hub\token.txt"
    if (-not (Test-Path $tokenFile)) { return $null }
    try {
        $hubToken = (Get-Content $tokenFile -Raw).Trim()
        $hub = New-Object GmLiveUplink -ArgumentList "ws://127.0.0.1:8765/ingest", $hubToken
        $hub.Start()
        $recorder.Local = $hub
        Say "GridMi Hub uplink on (the OBS overlay reads the race from this PC)." Cyan
        return $hub
    } catch {
        Say "GridMi Hub uplink couldn't start, the cloud uplink still works ($($_.Exception.Message))" Yellow
        return $null
    }
}

$script:TelemetryRelease = $null

function Get-TelemetryRelease($token) {
    if ($script:TelemetryRelease) { return $script:TelemetryRelease }
    try {
        $script:TelemetryRelease = Invoke-RestMethod -Uri "$Api/releases/tags/$TelemetryTag" -Headers (Headers $token)
    } catch {
        if ((StatusOf $_) -ne 404) { throw }
        $body = @{
            tag_name         = $TelemetryTag
            target_commitish = "main"
            name             = "Driving telemetry"
            body             = "GreMi's own car telemetry, one file per session, sent by uploader/RaceUploader.ps1. Read with scripts/telemetry/gmtel.py."
        } | ConvertTo-Json
        $script:TelemetryRelease = Invoke-RestMethod -Method Post -Uri "$Api/releases" -Headers (Headers $token) -Body $body -ContentType "application/json"
    }
    return $script:TelemetryRelease
}

$script:SentNotMoved = New-Object System.Collections.Generic.HashSet[string]

function Send-Telemetry($file, $token, $type = "application/gzip") {
    if ($script:SentNotMoved.Contains($file.Name)) {
        # Already uploaded; only the move to 'sent' is left (stays put quietly while still locked)
        try {
            Move-Item -Force -Path $file.FullName -Destination (Join-Path $TelemetrySentDir $file.Name) -ErrorAction Stop
            [void]$script:SentNotMoved.Remove($file.Name)
        } catch { }
        return $null
    }
    $liveResult = $null
    $liveError = $null
    if ($script:LiveToken) {
        $kind = if ($file.Name.EndsWith(".gmcls", [StringComparison]::OrdinalIgnoreCase)) { "classification" } else { "telemetry" }
        $day = if ($file.Name -match '^(\d{4})-(\d{2})-(\d{2})') { "$($Matches[1])_$($Matches[2])_$($Matches[3])" } else { throw "Couldn't read race day from $($file.Name)" }
        try {
            $liveResult = [GmLiveArtifactUploader]::Upload($LiveUrl, $script:LiveToken, $kind, $day, $file.Name, $file.FullName)
        } catch { $liveError = $_.Exception.Message }
    }
    $release = Get-TelemetryRelease $token
    $url = "https://uploads.github.com/repos/$Repo/releases/$($release.id)/assets?name=" + [Uri]::EscapeDataString($file.Name)
    try {
        Invoke-RestMethod -Method Post -Uri $url -Headers (Headers $token) -InFile $file.FullName -ContentType $type | Out-Null
        $result = "uploaded"
    } catch {
        if ((StatusOf $_) -ne 422) { throw }
        $result = "already there"
    }
    # the live server refuses a file it can never take (an empty or cut-off recording): that won't
    # change by retrying, so it counts as done (GitHub has it) instead of failing every few seconds
    if ($liveError -match 'invalid artifact size') { $liveError = $null; $liveResult = "live skipped (too small)" }
    if ($liveError) { throw "archived on GitHub; live publish will retry ($liveError)" }
    if ($liveResult) { $result += ", $liveResult" }
    New-Item -ItemType Directory -Force -Path $TelemetrySentDir | Out-Null
    try {
        Move-Item -Force -Path $file.FullName -Destination (Join-Path $TelemetrySentDir $file.Name) -ErrorAction Stop
    } catch {
        # Sent fine, but Windows (virus scan, the classification reader) still holds the file.
        # Remember it so the next round only moves it instead of reporting a failed upload.
        [void]$script:SentNotMoved.Add($file.Name)
    }
    return $result
}

function Remove-OldTelemetry {
    if (-not (Test-Path $TelemetrySentDir)) { return }
    Get-ChildItem -Path $TelemetrySentDir -File |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepSentDays) } |
        Remove-Item -Force -ErrorAction SilentlyContinue
}

# Classification screen (ClassificationCapture.ps1): starts when GreMi crosses the
# finish line (the standings tower shows the whole grid then), or when the race's
# results come in if he didn't finish. It runs next to this loop in the same
# process, so it can read the recorder's live lap data for every screenshot.
$script:Captures = @()
$script:CapturedSessions = New-Object System.Collections.Generic.HashSet[string]

function Start-Classification($recorder, $name, $finishLap, $finishTime, $why) {
    $script = Join-Path $PSScriptRoot "ClassificationCapture.ps1"
    if (-not (Test-Path $script) -or -not $name) { return }
    if (-not $script:CapturedSessions.Add($name)) { return }  # this race is already being read
    $ps = [powershell]::Create()
    [void]$ps.AddCommand($script).AddParameter("OutFile", (Join-Path $TelemetryDir ($name -replace '\.gmtel\.gz$', '.gmcls'))).
        AddParameter("Recorder", $recorder).AddParameter("Recording", $name).AddParameter("KeepDir", $ShotsDir).
        AddParameter("FinishLap", $finishLap).AddParameter("FinishTime", [double]$finishTime).AddParameter("ObsPassword", $script:ObsPassword).
        AddParameter("PostRace", $script:PostRace)
    $script:Captures += , @($ps, $ps.BeginInvoke())
    Say "$why`: reading the standings for the next few minutes (from OBS when it runs, else the screen)." Cyan
}

function Show-ClassificationJobs {
    $left = @()
    foreach ($c in $script:Captures) {
        if (-not $c[1].IsCompleted) { $left += , $c; continue }
        try {
            $c[0].EndInvoke($c[1]) | ForEach-Object { Say "$_" Green }
            foreach ($e in $c[0].Streams.Error) { Say "Classification: $e" Yellow }
        } catch {
            Say "Classification screen not read ($($_.Exception.Message))" Yellow
        }
        $c[0].Dispose()
    }
    $script:Captures = $left
}

function Remove-OldShots {
    if (-not (Test-Path $ShotsDir)) { return }
    Get-ChildItem -Path $ShotsDir -File -Recurse -Include *.png, *.jpg |   # pictures only (logs stay)
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepSentDays) } |
        Remove-Item -Force -ErrorAction SilentlyContinue
}

# ------------------------------------------------------------------ main

$Host.UI.RawUI.WindowTitle = "GreMi Race Uploader"
# One copy only. 25 Nov 2026: the startup copy (19:04) and a double-clicked one (19:07) ran
# side by side; only the first could hold the telemetry port, and when that window went
# away the other kept uploading results without recording (Texas + Singapore lost).
$script:SingleCopy = New-Object System.Threading.Mutex($false, "Local\GreMiRaceUploader")
$script:IsOnlyCopy = $false
try { $script:IsOnlyCopy = $script:SingleCopy.WaitOne(0) }
catch [System.Threading.AbandonedMutexException] { $script:IsOnlyCopy = $true }   # the last copy was closed hard: ours now
if (-not $script:IsOnlyCopy) {
    Write-Host "The race uploader is already running (look for the other 'GreMi Race Uploader' window, maybe minimised)." -ForegroundColor Yellow
    Write-Host "This copy closes itself in 15 seconds; keep the other one open." -ForegroundColor Yellow
    Start-Sleep -Seconds 15
    exit
}
Write-Host "GreMi Race Uploader. Leave this window open (minimised is fine)." -ForegroundColor Cyan
$settings = Get-Settings
$done = New-Object System.Collections.Generic.HashSet[string]
if (Test-Path $DoneFile) { Get-Content $DoneFile | ForEach-Object { [void]$done.Add($_) } }
Say "Watching $($settings.DataDir)" Cyan
Say "Race results publish live when saved; GitHub keeps the archive and fallback."
$recorder = Start-Recorder
$script:ObsPassword = $settings.ObsPassword
$script:PostRace = $settings.PostRace
if ($script:PostRace -eq "on") { Say "After each race: results table pictures + full race replay save (F1 may come to the front for a few seconds on the results page)." Cyan }
elseif ($script:PostRace -eq "watch") { Say "After each race: watching the results screens (no key presses)." Cyan }
if ($recorder) { Test-Obs $settings }
$recorderStatus = ""
$live = Start-Live $recorder
$localHub = Start-LocalHub $recorder
$liveStatus = ""
$resultsSeen = 0
$finishSeen = 0

while ($true) {
    # Publish finalized results before sending potentially large recordings. The live
    # league worker can show provisional standings while replay analysis catches up.
    $files = Get-ChildItem -Path $settings.DataDir -Recurse -Filter "*.json" -ErrorAction SilentlyContinue |
        Where-Object { $_.Directory.Name -eq "race-info" -and -not $done.Contains($_.Name) } |
        Sort-Object LastWriteTime
    $racePending = $false
    foreach ($file in $files) {
        # Pits n' Giggles may still be writing it (Send-Race also waits until the save parses)
        if ($file.LastWriteTime -gt (Get-Date).AddSeconds(-2)) { $racePending = $true; continue }
        try {
            $result = Send-Race $file $settings.Token
            if ($null -eq $result) { $racePending = $true; continue }
            [void]$done.Add($file.Name)
            Add-Content -Path $DoneFile -Value $file.Name
            Say "$($file.Name): $result" Green
        } catch {
            if ((StatusOf $_) -eq 401) {
                Say "GitHub refused the token (expired?). Delete $ConfigFile and start the uploader again." Red
            } else {
                Say "$($file.Name): upload failed, trying again soon ($($_.Exception.Message))" Yellow
            }
        }
    }

    # A race save waiting for its next round goes first: a recording upload (20+ MB, twice)
    # started now would keep it off the site for a minute or more.
    if ($recorder -and -not $racePending) {
        if ($recorder.Status -ne $recorderStatus) {
            $recorderStatus = $recorder.Status
            Say "Telemetry: $recorderStatus"
        }
        $sessions = Get-ChildItem -Path $TelemetryDir -Filter "*.gmtel.gz" -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime
        foreach ($file in $sessions) {
            try {
                $result = Send-Telemetry $file $settings.Token
                if ($null -ne $result) { Say "Telemetry $($file.Name) ($([math]::Round($file.Length / 1MB, 1)) MB): $result" Green }
            } catch {
                Say "Telemetry $($file.Name): upload failed, trying again soon ($($_.Exception.Message))" Yellow
            }
        }
        $captures = Get-ChildItem -Path $TelemetryDir -Filter "*.gmcls" -File -ErrorAction SilentlyContinue
        foreach ($file in $captures) {
            try {
                $result = Send-Telemetry $file $settings.Token "application/octet-stream"
                if ($null -ne $result) { Say "Classification $($file.Name): $result" Green }
            } catch {
                Say "Classification $($file.Name): upload failed, trying again soon ($($_.Exception.Message))" Yellow
            }
        }
        Show-ClassificationJobs
        Remove-OldTelemetry
        Remove-OldShots
    }
    if ($live -and $live.Status -ne $liveStatus) {
        $liveStatus = $live.Status
        Say "Live: $liveStatus"
    }

    # wait, but start the classification capture the moment a race's results come in
    for ($i = 0; $i -lt $CheckEverySeconds; $i++) {
        try {
            if ($recorder -and $recorder.FinishCount -ne $finishSeen) {
                $finishSeen = $recorder.FinishCount
                Start-Classification $recorder $recorder.FinishName ([Convert]::ToBase64String($recorder.FinishLap)) $recorder.FinishTime "You finished"
            }
            if ($recorder -and $recorder.ResultsCount -ne $resultsSeen) {
                $resultsSeen = $recorder.ResultsCount
                $race = $recorder.ResultsSessionType -ge 15 -and $recorder.ResultsSessionType -le 17
                if ($race) { Start-Classification $recorder $recorder.ResultsName "" 0 "Race results in" }
            }
            if ($script:Captures.Count) { Show-ClassificationJobs }
        } catch { Say "Classification capture didn't start ($($_.Exception.Message))" Yellow }
        Start-Sleep -Seconds 1
    }
}
