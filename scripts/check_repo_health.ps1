#!/usr/bin/env pwsh
# 仓库体积体检：把「仓库为什么会慢慢胀起来」变成一条可重复执行、可进 CI 的命令。
#
# 2026-12-07 实测背景（这个脚本存在的原因）：
#   .git 曾达 1955 MB，其中 660 MB 是两次中断的 git index-pack 留下的 tmp_pack_*——
#   它们没有配对 .idx，git 自己把它们算作 garbage（`git count-objects -v` 的 garbage 项），
#   但不会自动清，会一直躺在盘上跟着备份/同步走。
#   归因后确认：没有任何单文件是「误入库的巨型资产」，最大可达 blob 只有 4.6 MB；
#   1.19 GB 有效 pack 是「14 个 feed.xml + progress.json + 验收截图」的历史版本累积
#   （近 90% 提交来自 github-actions[bot]）。所以治理方向是「清死数据 + 堵新增」，
#   而不是重写历史（filter-repo 会改掉所有 commit hash，必须人工决策）。
#
#   pwsh -File scripts/check_repo_health.ps1              # 快速体检（秒级）；有死 pack → 退出码 1
#   pwsh -File scripts/check_repo_health.ps1 -Blame       # 额外归因最大对象（要扫全历史，约 4 分钟）
#   pwsh -File scripts/check_repo_health.ps1 -Blame -TopBlobs 20
#
# 退出码：0 = 健康；1 = 有 garbage pack 或存在未跟踪的超大文件。

param(
    [int]$TopBlobs = 10,
    [switch]$Blame,
    [double]$WarnGitMb = 1600,
    [double]$MaxUntrackedMb = 50
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    $problems = New-Object System.Collections.Generic.List[string]

    # ---- 1. 死 pack（garbage）：能立省几十到几百 MB，且是纯浪费 ----
    $garbageFiles = @(Get-ChildItem -LiteralPath '.git/objects/pack' -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -like 'tmp_pack_*' })

    $countOut = & git count-objects -v
    $garbageCount = ($countOut | Select-String '^garbage:').ToString().Split(':')[-1].Trim()
    $garbageSize = ($countOut | Select-String '^size-garbage:').ToString().Split(':')[-1].Trim()

    Write-Host ''
    Write-Host '=== 死 pack（tmp_pack_*，无 .idx，git 无法读取） ==='
    if ($garbageFiles.Count -eq 0) {
        Write-Host '  [ok] 没有残留'
    } else {
        $mb = [math]::Round((($garbageFiles | Measure-Object Length -Sum).Sum / 1MB), 1)
        Write-Host ("  [!!] {0} 个，合计 {1} MB（git 计 garbage={2}, size-garbage={3}）" -f $garbageFiles.Count, $mb, $garbageCount, $garbageSize)
        foreach ($f in $garbageFiles) { Write-Host ("       {0}  {1} MB" -f $f.Name, [math]::Round($f.Length / 1MB, 1)) }
        Write-Host '       处理：先 `git fsck --connectivity-only` 确认退出码 0，再 Remove-Item 直删。'
        Write-Host '       注意：这台机器删除会进回收站，删完需手动清空才算回收磁盘。'
        $problems.Add("残留 $($garbageFiles.Count) 个死 pack，共 $mb MB")
    }

    # ---- 2. .git 总体积 ----
    $gitBytes = (Get-ChildItem -LiteralPath '.git' -Recurse -File -ErrorAction SilentlyContinue |
        Measure-Object Length -Sum).Sum
    $gitMb = [math]::Round($gitBytes / 1MB, 1)
    Write-Host ''
    Write-Host '=== .git 体积 ==='
    $warn = if ($gitMb -ge $WarnGitMb) { '  [!!]' } else { '  [ok]' }
    Write-Host ("{0} {1} MB（预警线 {2} MB）" -f $warn, $gitMb, $WarnGitMb)
    if ($gitMb -ge $WarnGitMb) { $problems.Add(".git 已达 $gitMb MB，超过预警线 $WarnGitMb MB") }

    # ---- 3. 碎片 pack（partial clone 下的诊断命令会落一地小 pack） ----
    $packs = @(Get-ChildItem -LiteralPath '.git/objects/pack' -Filter '*.pack' -File -ErrorAction SilentlyContinue)
    $promisor = @(Get-ChildItem -LiteralPath '.git/objects/pack' -Filter '*.promisor' -File -ErrorAction SilentlyContinue)
    Write-Host ''
    Write-Host '=== pack 碎片 ==='
    if ($packs.Count -le 20) {
        Write-Host ("  [ok] {0} 个 pack（promisor 标记 {1} 个）" -f $packs.Count, $promisor.Count)
    } else {
        Write-Host ("  [!!] {0} 个 pack——已碎片化。诊断类命令（fsck --unreachable / cat-file --batch-all-objects）" -f $packs.Count)
        Write-Host '       会触发 promisor 懒加载，一次就落几百上千个碎片 pack，仓库反而变大。'
        Write-Host '       处理：git gc（只合并碎片，不动可达内容）。'
        $problems.Add("pack 碎片 $($packs.Count) 个，跑 git gc 合并")
    }
    if ($promisor.Count -gt 0) {
        Write-Host '       注意：promisor pack 里的不可达对象 gc 不会删（partial clone 的保护），别指望靠 gc 瘦身。'
    }

    # ---- 4. 最大的可达对象（归因用，不判错；-Blame 才跑，因为要扫全历史） ----
    if ($Blame) {
        Write-Host ''
        Write-Host "=== 可达对象里最大的 $TopBlobs 个（找体积主因） ==="
        $rows = New-Object System.Collections.Generic.List[object]
        foreach ($idx in (Get-ChildItem -LiteralPath '.git/objects/pack' -Filter '*.idx' -File -ErrorAction SilentlyContinue)) {
            $out = & git verify-pack -v $idx.FullName 2>$null
            foreach ($l in $out) {
                $p = $l -split '\s+'
                if ($p.Count -ge 3 -and $p[1] -eq 'blob') {
                    $rows.Add([pscustomobject]@{ Bytes = [int64]$p[2]; Sha = $p[0] })
                }
            }
        }
        if ($rows.Count -eq 0) {
            Write-Host '  （没有可读的 pack，可能是 partial clone 且对象未落地）'
        } else {
            $top = $rows | Sort-Object Bytes -Descending | Select-Object -First $TopBlobs
            # 一次 rev-list 建 sha→path 字典，避免逐个 blob 重扫全历史。
            $shaToPath = @{}
            foreach ($line in (& git rev-list --objects --all 2>$null)) {
                $parts = $line -split '\s+', 2
                if ($parts.Count -eq 2 -and -not $shaToPath.ContainsKey($parts[0])) { $shaToPath[$parts[0]] = $parts[1] }
            }
            foreach ($r in $top) {
                $name = $shaToPath[$r.Sha]
                if (-not $name) { $name = '<仅历史版本，当前树里没有>' }
                Write-Host ("  {0,7} MB  {1}" -f [math]::Round($r.Bytes / 1MB, 2), $name)
            }
        }
    }

    # ---- 4. 未跟踪的超大文件（最容易被 git add -A 顺手吃进去） ----
    Write-Host ''
    Write-Host "=== 未跟踪的大文件（>$MaxUntrackedMb MB 且未被 ignore） ==="
    $untracked = @()
    foreach ($t in (& git ls-files --others --exclude-standard)) {
        if (Test-Path -LiteralPath $t) {
            $len = (Get-Item -LiteralPath $t).Length
            if ($len -gt ($MaxUntrackedMb * 1MB)) {
                $untracked += [pscustomobject]@{ MB = [math]::Round($len / 1MB, 1); Path = $t }
            }
        }
    }
    if ($untracked.Count -eq 0) {
        Write-Host '  [ok] 没有'
    } else {
        foreach ($u in ($untracked | Sort-Object MB -Descending)) { Write-Host ("  [!!] {0,7} MB  {1}" -f $u.MB, $u.Path) }
        Write-Host '       处理：确认不是交付物后加进 .gitignore；已经 add 过的用 git rm --cached。'
        $sumMb = [math]::Round((($untracked | Measure-Object MB -Sum).Sum), 1)
        if ($sumMb -ge $MaxUntrackedMb) { $problems.Add("有 $($untracked.Count) 个未跟踪大文件共 $sumMb MB") }
    }

    # ---- 汇总 ----
    Write-Host ''
    if ($problems.Count -eq 0) {
        Write-Host '仓库体积体检通过。'
        exit 0
    }
    Write-Host '仓库体积体检发现问题：'
    foreach ($p in $problems) { Write-Host "  - $p" }
    exit 1
}
finally {
    Pop-Location
}
