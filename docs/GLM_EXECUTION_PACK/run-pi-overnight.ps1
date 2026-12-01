<#
.SYNOPSIS
  Resumable overnight runner for Pi + GLM-5.4.
  Launches ONE fresh pi session per micro-task (T01..T14) to save 60-80% context tokens,
  enforces clean git checkpoints, and cools down gracefully on 5h / 429 rate limits.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\docs\GLM_EXECUTION_PACK\run-pi-overnight.ps1
  powershell -ExecutionPolicy Bypass -File .\docs\GLM_EXECUTION_PACK\run-pi-overnight.ps1 -PiBinary "pi" -PiPromptFlag "-p"
#>

param(
    [string]$PiBinary = "pi",
    [string]$PiPromptFlag = "-p",
    [string]$BranchName = "feat/edtech-joy-studio",
    [int]$MaxHours = 12,
    [int[]]$CooldownMinutes = @(15, 30, 60, 60, 60)
)

$ErrorActionPreference = "Continue"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$ProgressPath = Join-Path $PSScriptRoot "PROGRESS.json"
$LogDir = Join-Path $PSScriptRoot "logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

Set-Location $RepoRoot

function Write-Stamp([string]$Message) {
    $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Write-Host "[$ts] $Message"
}

function Ensure-Branch {
    $current = (git rev-parse --abbrev-ref HEAD).Trim()
    if ($current -ne $BranchName) {
        $exists = git branch --list $BranchName
        if ($exists) {
            git checkout $BranchName | Out-Null
        } else {
            git checkout -b $BranchName | Out-Null
        }
    }
}

function Get-NextRunnableTask {
    $json = Get-Content $ProgressPath -Raw | ConvertFrom-Json
    $doneSet = @{}
    foreach ($t in $json.tasks) {
        if ($t.status -eq "done") { $doneSet[$t.id] = $true }
    }
    foreach ($t in $json.tasks) {
        if ($t.status -ne "pending") { continue }
        $ready = $true
        foreach ($dep in $t.dependsOn) {
            if (-not $doneSet.ContainsKey($dep)) { $ready = $false; break }
        }
        if ($ready) { return $t }
    }
    return $null
}

function Reset-DirtyWorktree {
    $status = git status --porcelain
    if ($status) {
        Write-Stamp "Cleaning uncommitted worktree residue before next attempt..."
        git reset --hard HEAD | Out-Null
        git clean -fd -e docs/GLM_EXECUTION_PACK/logs | Out-Null
    }
}

function Test-RateLimitOutput([string]$Text) {
    return $Text -match "(?i)(429|rate[ _-]?limit|quota|5h|usage limit|too many requests|overloaded|try again later|insufficient balance)"
}

Ensure-Branch
$deadline = (Get-Date).AddHours($MaxHours)
$cooldownIndex = 0

Write-Stamp "Starting Pi + GLM-5.4 overnight orchestrator on branch '$BranchName' (max $MaxHours h)."

while ((Get-Date) -lt $deadline) {
    Reset-DirtyWorktree
    $task = Get-NextRunnableTask
    if (-not $task) {
        Write-Stamp "No remaining runnable pending tasks in PROGRESS.json. Overnight run complete!"
        break
    }

    $taskId = $task.id
    $logFile = Join-Path $LogDir ("{0}_{1}.log" -f $taskId, (Get-Date -Format "yyyyMMdd_HHmmss"))

    $singleTaskPrompt = @"
You are executing ONLY single micro-task $taskId ($($task.title)) in a fresh session.
1. Read AGENTS.md, docs/GLM_EXECUTION_PACK/00_MASTER_BLUEPRINT.md, docs/GLM_EXECUTION_PACK/01_GAMIFICATION_AND_JOY_DESIGN.md, and ONLY the $taskId section of docs/GLM_EXECUTION_PACK/02_TASK_QUEUE.md plus docs/GLM_EXECUTION_PACK/PROGRESS.json.
2. Strictly obey ALLOWED_FILES and FORBIDDEN_FILES for $taskId. Never modify src/db/db.ts or src/db/backup.ts.
3. Implement $taskId cleanly with full unit/regression tests, >=44px targets, keyboard accessibility, reduced-motion safety, 375px mobile safety, and en+zh copy.
4. Run targeted tests first, then run the exact required gate commands for $taskId (at minimum: npm run lint, npm test -- --runInBand, npm run build).
5. Max 3 repair attempts. If still failing after attempt 3: git reset --hard HEAD, mark $taskId as "blocked" with concise error notes in docs/GLM_EXECUTION_PACK/PROGRESS.json, commit & push PROGRESS.json, and EXIT immediately.
6. When all gates pass: update docs/GLM_EXECUTION_PACK/PROGRESS.json ($taskId -> "done", timestamp, short note), create ONE clean atomic git commit with the task's commit message, run git push -u origin $BranchName, and EXIT immediately (do NOT start the next task; the outer script will open a fresh session for the next task).
"@

    Write-Stamp "Launching fresh session for $taskId : $($task.title)"
    $output = & $PiBinary $PiPromptFlag $singleTaskPrompt 2>&1 | Tee-Object -FilePath $logFile | Out-String
    $exitCode = $LASTEXITCODE

    # Reload task status after session exit
    $updatedJson = Get-Content $ProgressPath -Raw | ConvertFrom-Json
    $updatedTask = $updatedJson.tasks | Where-Object { $_.id -eq $taskId } | Select-Object -First 1

    if ($updatedTask.status -eq "done") {
        Write-Stamp "SUCCESS: $taskId completed and committed! Resetting cooldown counter."
        $cooldownIndex = 0
        Start-Sleep -Seconds 5
        continue
    }

    if ($updatedTask.status -eq "blocked") {
        Write-Stamp "BLOCKED: $taskId marked blocked (see $logFile). Advancing to next independent task..."
        $cooldownIndex = 0
        Start-Sleep -Seconds 5
        continue
    }

    if (Test-RateLimitOutput $output) {
        $waitMin = $CooldownMinutes[[Math]::Min($cooldownIndex, $CooldownMinutes.Length - 1)]
        $cooldownIndex += 1
        Reset-DirtyWorktree
        Write-Stamp "RATE LIMIT / 5h LIMIT detected during $taskId. Cooling down cleanly for $waitMin minutes (log: $logFile)..."
        Start-Sleep -Seconds ($waitMin * 60)
        continue
    }

    Write-Stamp "Session for $taskId exited (code $exitCode) without marking done/blocked. Cleaning worktree and retrying after 2 minutes (log: $logFile)..."
    Reset-DirtyWorktree
    Start-Sleep -Seconds 120
}

Write-Stamp "Overnight orchestrator finished. Review docs/GLM_EXECUTION_PACK/PROGRESS.json and git log."
