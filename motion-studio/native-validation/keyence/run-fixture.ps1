#Requires -Version 5.1
[CmdletBinding()]
param(
    [ValidateNotNullOrEmpty()]
    [string]$GraphPath
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

if ($PSVersionTable.PSEdition -ne 'Desktop' -or ![Environment]::UserInteractive) {
    throw 'Run this command with Windows PowerShell (powershell.exe) in an interactive Windows session.'
}

$version = '12.41.0.0'
$seedTitle = 'KV STUDIO -[Editor: KV-8000] - [MotionStudioCapture]'
$graphMode = $PSBoundParameters.ContainsKey('GraphPath')
$projectName = if ($graphMode) { 'MotionStudioGraph' } else { 'MotionStudioGenerated' }
$editorTitle = "KV STUDIO -[Editor: KV-8000] - [$projectName]"
$dirtyEditorTitle = "KV STUDIO -[Editor: KV-8000] - [$projectName *]"
$simulatorTitle = "KV STUDIO -[Simulator: KV-8000] - [$projectName]"
$loopback = '127.0.0.1'
$port = 8501
$serverPath = Join-Path ${env:CommonProgramFiles(x86)} 'KEYENCE\AC\KvCommunication\AcCommServer2.exe'
$completeCounters = '00027 00006 00027'
$node = (Get-Command node -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$capture = Join-Path $PSScriptRoot 'capture.js'
$compare = Join-Path $PSScriptRoot '..\check.js'

function Wait-For($Description, [scriptblock]$Probe, [int]$Seconds = 20) {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    do {
        $result = & $Probe
        if ($result) { return $result }
        Start-Sleep -Milliseconds 150
    } while ($clock.Elapsed.TotalSeconds -lt $Seconds)
    throw "Timed out waiting for $Description."
}

function Complete-UiAction($Task, $Description) {
    if (!$Task.Wait(15000)) { throw "KV STUDIO did not complete $Description." }
}

function Wait-ForDialog($Editor, $Task, [string]$Title) {
    Wait-For $Title {
        if ($Task.IsFaulted) { $Task.GetAwaiter().GetResult() }
        $window = [KvStudioUi]::FindWindow($Editor.Id, $Title)
        if ($window -ne [IntPtr]::Zero) { return $window }
    }
}

function Get-GeneratedEditorTitle($Editor) {
    if ([KvStudioUi]::FindWindow($Editor.Id, $dirtyEditorTitle) -ne [IntPtr]::Zero) { return $dirtyEditorTitle }
    if ([KvStudioUi]::FindWindow($Editor.Id, $editorTitle) -ne [IntPtr]::Zero) { return $editorTitle }
}

function New-BlankFixture($Editor, [string]$Location) {
    $task = [KvStudioUi]::InvokeToolbar($Editor.Id, $seedTitle, 'New project(Ctrl+N)')
    $form = Wait-ForDialog $Editor $task 'New project'
    [KvStudioUi]::CreateBlankProject($form, $Editor.Id, $projectName, $Location)
    $path = Join-Path (Join-Path $Location $projectName) "$projectName.kpr"
    $null = Wait-For 'the new blank KV-8000 project' {
        if ($task.IsFaulted) { $task.GetAwaiter().GetResult() }
        $recorder = [KvStudioUi]::FindWindow($Editor.Id, 'KV STUDIO')
        if ($recorder -ne [IntPtr]::Zero) {
            $message = [KvStudioUi]::ReadDialog($recorder, $Editor.Id, 'KV STUDIO')
            if ($message -match '^Automatically set the operation recorder setting\?') {
                [KvStudioUi]::ClickDialogButton($recorder, $Editor.Id, 'KV STUDIO', 2, 'Set later(&N)')
                return
            }
        }
        $unitTitle = 'Confirm unit setting information'
        $units = [KvStudioUi]::FindWindow($Editor.Id, $unitTitle)
        if ($units -ne [IntPtr]::Zero) {
            if (!([KvStudioUi]::ReadDialog($units, $Editor.Id, $unitTitle) -match '^Setup unit setting info now\?')) {
                throw 'Unexpected unit settings dialog.'
            }
            [KvStudioUi]::ClickDialogButton($units, $Editor.Id, $unitTitle, 2, 'No(&N)')
            return
        }
        if ($task.IsCompleted -and (Get-GeneratedEditorTitle $Editor) -and (Test-Path -LiteralPath $path -PathType Leaf)) {
            return $true
        }
    }
    Complete-UiAction $task 'New project'
    return $path
}

function Get-HostLinkListener {
    Get-NetTCPConnection -State Listen | Where-Object LocalPort -eq $port
}

function Assert-SyntheticListener($Editor, [int]$ServerId) {
    $simulators = @(Get-Process Kvs | Where-Object { $_.MainWindowTitle -like '*[[]Simulator*' })
    $listeners = @(Get-HostLinkListener)
    if ($simulators.Count -ne 1 -or $simulators[0].Id -ne $Editor.Id -or
        $simulators[0].MainWindowTitle -cne $simulatorTitle -or $simulators[0].FileVersion -ne $version -or
        $listeners.Count -ne 1 -or $listeners[0].LocalAddress -cne $loopback -or
        $listeners[0].OwningProcess -ne $ServerId) {
        throw 'Expected the synthetic KV-8000 as the sole simulator with its own loopback listener.'
    }
    $server = Get-Process -Id $ServerId
    if ($server.Path -ine $serverPath -or $server.FileVersion -ne $version) {
        throw 'Unexpected process owns the Host Link listener.'
    }
}

function Send-HostLink($Stream, [ValidateSet('?K','?M','RDS DM200.U 3','M0')][string]$Request) {
    $requestBytes = [Text.Encoding]::ASCII.GetBytes("$Request`r")
    $Stream.Write($requestBytes, 0, $requestBytes.Length)
    $reply = New-Object 'System.Collections.Generic.List[byte]'
    while ($reply.Count -lt 64) {
        $byte = $Stream.ReadByte()
        if ($byte -lt 0) { break }
        if ($byte -eq 10 -and $reply.Count -gt 0 -and $reply[$reply.Count - 1] -eq 13) {
            return [Text.Encoding]::ASCII.GetString($reply.ToArray(), 0, $reply.Count - 1)
        }
        $reply.Add([byte]$byte)
    }
    throw "Invalid Host Link reply for $Request."
}

function Use-HostLink($Editor, [int]$ServerId, [scriptblock]$Operation) {
    Assert-SyntheticListener $Editor $ServerId
    $client = New-Object Net.Sockets.TcpClient
    try {
        $client.SendTimeout = 2000
        $client.ReceiveTimeout = 2000
        $client.Connect([Net.IPAddress]::Loopback, $port)
        & $Operation ($client.GetStream())
    } finally { $client.Dispose() }
}

function Close-SyntheticEditor($Editor) {
    if ($Editor.HasExited) { return }
    $Editor.Refresh()
    if ($Editor.MainWindowTitle -cnotin @($seedTitle, $editorTitle, $dirtyEditorTitle, $simulatorTitle)) {
        throw 'The synthetic editor has an unexpected window. Its temporary project is available for inspection.'
    }
    if (!$Editor.CloseMainWindow()) { throw 'Could not close the synthetic editor window.' }
    $result = Wait-For 'the synthetic editor to close' {
        if ($Editor.HasExited) { return $true }
        $dialog = [KvStudioUi]::FindWindow($Editor.Id, 'KV STUDIO')
        if ($dialog -ne [IntPtr]::Zero -and
            [KvStudioUi]::ReadDialog($dialog, $Editor.Id, 'KV STUDIO') -ccontains 'Exit KV STUDIO?') {
            return $dialog
        }
    } 10
    if ($result -is [IntPtr]) {
        [KvStudioUi]::AcceptDialog($result, $Editor.Id, 'KV STUDIO')
        if (!$Editor.WaitForExit(10000)) { throw 'The synthetic editor did not exit.' }
    }
}

$mutex = New-Object Threading.Mutex($false, 'Local\MotionStudioKeyenceFixture')
$locked = $false
$editor = $null
$completed = $false
try {
    try { $locked = $mutex.WaitOne(0) }
    catch [Threading.AbandonedMutexException] { $locked = $true }
    if (!$locked) { throw 'A synthetic KEYENCE fixture run is already in progress.' }
    if (!$graphMode -and (Get-HostLinkListener)) { throw 'Port 8501 already has a listener. Close the active simulator before running the fixture.' }

    if ($graphMode) {
        $graphFile = Get-Item -LiteralPath $GraphPath
        if ($graphFile -isnot [IO.FileInfo]) { throw 'Expected an exported Motion Studio graph file.' }
        $lines = & $node (Join-Path $PSScriptRoot 'plan.js') --graph $graphFile.FullName
        $listFile = 'ladder-list.txt'
    } else {
        $lines = & $node $capture list
        $listFile = 'capture-list.txt'
    }
    if ($LASTEXITCODE -ne 0 -or !$lines) { throw 'Could not generate the KV-8000 ladder.' }
    $instructions = ($lines -join [Environment]::NewLine) + [Environment]::NewLine

    $projectClass = (Get-Item -LiteralPath 'Registry::HKEY_CLASSES_ROOT\.kpr').GetValue('')
    $openKey = Get-Item -LiteralPath "Registry::HKEY_CLASSES_ROOT\$projectClass\shell\open\command"
    if ($openKey.GetValue('') -notmatch '^"(?<launcher>[^\"]+\\KvsLauncher\.exe)"\s+"%1"\s*$') {
        throw 'The installed .kpr launcher could not be identified.'
    }
    $launcher = $Matches.launcher
    if ((Get-Item -LiteralPath $launcher).VersionInfo.FileVersion -ne $version) {
        throw 'This fixture driver requires the KV STUDIO 12.41 launcher.'
    }

    Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
    $uiAssemblies = @([System.Windows.Automation.AutomationElement].Assembly.Location,
        [System.Windows.Automation.AutomationIdentifier].Assembly.Location)
    Add-Type -Path (Join-Path $PSScriptRoot 'KvStudioUi.cs') -ReferencedAssemblies $uiAssemblies

    $source = Join-Path $PSScriptRoot 'MotionStudioCapture'
    $folder = Join-Path ([IO.Path]::GetTempPath()) ('motion-studio-keyence-' + [guid]::NewGuid().ToString('N'))
    $seed = Join-Path $folder 'seed'
    $generated = Join-Path $folder 'generated'
    $null = New-Item -ItemType Directory -Path $seed, $generated
    [IO.File]::WriteAllText((Join-Path $folder $listFile), $instructions, [Text.Encoding]::ASCII)

    $files = @('Main.mod','UnitSet.ue2','MotionStudioCapture.acw','MotionStudioCapture.ftc','MotionStudioCapture.kpr',
        'MotionStudioCapture.lbl','MotionStudioCapture.mil','MotionStudioCapture.oua','MotionStudioCapture.spl')
    $files += 1..8 | ForEach-Object { 'MotionStudioCapture.cm' + $_ }
    foreach ($file in $files) { Copy-Item -LiteralPath (Join-Path $source $file) -Destination $seed }
    $fingerprints = @{
        'MotionStudioCapture.kpr' = 'D121E0E0F17DAE8BBCFB2BEA36D61462222E97631D057B6DF47D754D83BE0322'
        'Main.mod' = 'CF4D3B874FDF8368325F0F47C11BF4239C9C63DF258BF7B464A595BFD2E4B01C'
        'UnitSet.ue2' = '0A82278ADB1C68EDFA4DDE3C1FDA0FDF0114B676A426542FB9BF42F8B70018FA'
    }
    foreach ($file in $fingerprints.Keys) {
        if ((Get-FileHash -LiteralPath (Join-Path $seed $file)).Hash -ne $fingerprints[$file]) {
            throw "Synthetic baseline fingerprint mismatch for $file."
        }
    }
    Write-Host "Run files are in $folder"
    $projectArgument = '"{0}"' -f (Join-Path $seed 'MotionStudioCapture.kpr')
    Start-Process -FilePath $launcher -ArgumentList $projectArgument
    $editor = Wait-For 'a separate synthetic editor process' {
        $matches = @(Get-CimInstance Win32_Process -Filter "Name='Kvs.exe'" |
            Where-Object { $_.CommandLine -and $_.CommandLine.EndsWith($projectArgument, [StringComparison]::OrdinalIgnoreCase) })
        if ($matches.Count -gt 1) { throw 'Ambiguous synthetic editor process.' }
        if ($matches.Count -eq 1) { Get-Process -Id $matches[0].ProcessId }
    }
    if ($editor.FileVersion -ne $version) { throw 'Expected KV STUDIO executable version 12.41.0.0.' }
    $null = Wait-For 'the synthetic seed editor window' {
        [KvStudioUi]::FindWindow($editor.Id, $seedTitle) -ne [IntPtr]::Zero
    }

    $project = New-BlankFixture $editor $generated
    $main = Join-Path (Split-Path -Parent $project) 'Main.mod'
    $blankHash = (Get-FileHash -LiteralPath $main).Hash
    $listAction = [KvStudioUi]::OpenListEditor($editor.Id, (Get-GeneratedEditorTitle $editor))
    $dialog = Wait-ForDialog $editor $listAction 'List edit'
    [KvStudioUi]::InsertCaptureList($dialog, $editor.Id, $instructions)
    Complete-UiAction $listAction 'List Edit Insert'
    Write-Host 'Inserted the generated ladder into the empty KV-8000 Main module.'

    $conversion = [KvStudioUi]::InvokeToolbar($editor.Id, (Get-GeneratedEditorTitle $editor), 'Convert(Ctrl+F9)')
    $dialog = Wait-ForDialog $editor $conversion 'Convert result'
    $text = [KvStudioUi]::ReadDialog($dialog, $editor.Id, 'Convert result')
    [KvStudioUi]::AcceptDialog($dialog, $editor.Id, 'Convert result')
    Complete-UiAction $conversion 'Convert'
    $instructionCount = [regex]::Match(($text -join ' '), 'Total instructions\s*:\s*([1-9][0-9]*)\)')
    if ($text -cnotcontains 'Conversion successful.' -or !$instructionCount.Success) {
        throw "Convert did not report a successful instruction count. $($text -join ' ')"
    }
    $count = [int]$instructionCount.Groups[1].Value
    if (!$graphMode -and $count -ne 226) { throw "Expected 226 fixture instructions. Convert reported $count." }
    $summary = [KvStudioUi]::VerifyConversionSummary($editor.Id, (Get-GeneratedEditorTitle $editor))
    Complete-UiAction $summary 'conversion diagnostics'
    if (!$summary.Result) { throw 'Convert did not report zero errors and warnings.' }
    Write-Host "Convert passed with $count instructions, zero errors and zero warnings."

    $save = [KvStudioUi]::InvokeToolbar($editor.Id, (Get-GeneratedEditorTitle $editor), 'Save project(Ctrl+S)')
    Complete-UiAction $save 'Save project'
    $null = Wait-For 'the generated native project to save' {
        [KvStudioUi]::FindWindow($editor.Id, $editorTitle) -ne [IntPtr]::Zero -and
            (Get-FileHash -LiteralPath $main).Hash -ne $blankHash
    }
    Write-Host "Saved native project at $project"
    if ($graphMode) {
        $completed = $true
        return
    }

    if (Get-HostLinkListener) { throw 'Port 8501 became active before simulator startup.' }
    $start = [KvStudioUi]::InvokeToolbar($editor.Id, $editorTitle, 'Simulator(Ctrl+F2)')
    Complete-UiAction $start 'simulator startup'
    $null = Wait-For 'Simulator: KV-8000' {
        [KvStudioUi]::FindWindow($editor.Id, $simulatorTitle) -ne [IntPtr]::Zero
    }
    $listener = @(Wait-For 'the local Host Link listener' { Get-HostLinkListener })
    if ($listener.Count -ne 1) { throw 'Expected one Host Link listener.' }
    $serverId = $listener[0].OwningProcess
    Use-HostLink $editor $serverId {
        param($stream)
        if ((Send-HostLink $stream '?K') -cne '57' -or (Send-HostLink $stream '?M') -cne '0' -or
            (Send-HostLink $stream 'RDS DM200.U 3') -cne '00000 00000 00000') {
            throw 'Expected the fresh stopped KV-8000 fixture with zero counters.'
        }
    }

    $captured = $false
    try {
        $run = [KvStudioUi]::InvokeToolbar($editor.Id, $simulatorTitle, 'RUN/cont. scan')
        Complete-UiAction $run 'RUN/cont. scan'
        Use-HostLink $editor $serverId {
            param($stream)
            $null = Wait-For 'all 27 fixture scans' {
                (Send-HostLink $stream 'RDS DM200.U 3') -ceq $completeCounters
            }
            if ((Send-HostLink $stream '?M') -cne '1') { throw 'Expected simulator RUN mode at readback.' }
        }
        # Release the polling socket before the standalone capture command opens its connection.
        Assert-SyntheticListener $editor $serverId
        $words = & $node $capture capture
        if ($LASTEXITCODE -ne 0 -or !$words) { throw 'Host Link capture failed.' }
        $observed = Join-Path $folder 'observed-words.json'
        $words | Set-Content -LiteralPath $observed -Encoding ascii
        $captured = $true
        Write-Host 'Captured completed counters [27, 6, 27] during RUN.'
    } finally {
        try {
            Use-HostLink $editor $serverId {
                param($stream)
                if ((Send-HostLink $stream 'M0') -cne 'OK' -or (Send-HostLink $stream '?M') -cne '0') {
                    throw 'Host Link PROGRAM/stop did not complete.'
                }
                Write-Host 'Host Link PROGRAM/stop confirmed.'
            }
        } catch {
            if ($captured) { throw }
            Write-Warning "Could not stop the synthetic simulator during cleanup. $($_.Exception.Message)"
        }
    }

    $csv = Join-Path $folder 'captured.csv'
    $rows = & $node $capture decode $observed
    if ($LASTEXITCODE -ne 0 -or !$rows) { throw 'Capture decode failed.' }
    $rows | Set-Content -LiteralPath $csv -Encoding ascii
    & $node $compare compare $csv
    if ($LASTEXITCODE -ne 0) { throw 'The simulator capture did not match the frozen comparator.' }
    $completed = $true
} finally {
    try {
        if ($null -ne $editor) { Close-SyntheticEditor $editor }
    } catch {
        if ($completed) { throw }
        Write-Warning "Could not close the synthetic editor during cleanup. $($_.Exception.Message)"
    } finally {
        if ($locked) { $mutex.ReleaseMutex() }
        $mutex.Dispose()
    }
}
