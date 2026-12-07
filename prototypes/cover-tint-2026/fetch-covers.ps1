# 抓真实封面 + 算主色（原型用，可重跑）
# 用法：pwsh -File fetch-covers.ps1
#   1) 从 site/<slug>/feed.xml 的频道 itunes:image 取封面地址（原始发布方给的，不是我们造的）
#   2) 下到 covers/<showId>.jpg（居中裁成 400×400、JPEG q82，单张几十 KB，file:// 下能直接读）
#   3) 用 24×24 缩略图算主色，输出 covers/colors.json（c1 主色 / c2 压深色，白字压得住）
# 为什么离线算：file:// 打开的页面把图片读进 canvas 会被判污染，getImageData 抛错，
# 所以颜色必须在构建期算好回填 data.js，不能靠运行时采样。
# 抓不到的（prag 的 feed 本地没有、substack 直连不通）不写死假图，继续走渐变占位。

param([string]$Only, [switch]$Force)   # -Only algo 只补一个；-Force 强制重新下载（默认已存在就只重算颜色）

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$repo = Resolve-Path (Join-Path $root '..\..')
$covers = Join-Path $root 'covers'
New-Item -ItemType Directory -Force -Path $covers | Out-Null

# showId（data.js 里的 id）→ site 目录名（= feeds.json 的 slug）
$map = [ordered]@{
  hwmym    = 'how-we-made-your-mother'
  office   = 'office-ladies'
  smartless= 'smartless'
  '99pi'   = '99%-invisible'
  rest     = 'the-rest-is-history'
  prag     = 'the-pragmatic-engineer'
  algo     = 'algorithms-data-structures-programs'
  throw    = 'programming-throwdown'
  hidden   = 'hidden-brain'
  speak    = 'speaking-of-psychology'
  daily    = 'the-daily'
  case     = 'casefile-true-crime'
  twenties = 'the-psychology-of-your-20s'
  taproot  = 'the-taproot-podcast'
}

Add-Type -AssemblyName System.Drawing
$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
$colors = [ordered]@{}
$prior = Join-Path $covers 'colors.json'
if (Test-Path -LiteralPath $prior) {
  $old = Get-Content -LiteralPath $prior -Raw | ConvertFrom-Json
  foreach ($p in $old.PSObject.Properties) { $colors[$p.Name] = $p.Value }
}

function Convert-Hsl($rr, $ggg, $bb) {
  $mx = [Math]::Max($rr, [Math]::Max($ggg, $bb)); $mn = [Math]::Min($rr, [Math]::Min($ggg, $bb))
  $l = ($mx + $mn) / 2; $h = 0.0; $s = 0.0
  if ($mx -ne $mn) {
    $d = $mx - $mn
    $s = if ($l -gt 0.5) { $d / (2 - $mx - $mn) } else { $d / ($mx + $mn) }
    if ($mx -eq $rr) { $h = (($ggg - $bb) / $d + $(if ($ggg -lt $bb) { 6 } else { 0 })) / 6 }
    elseif ($mx -eq $ggg) { $h = (($bb - $rr) / $d + 2) / 6 }
    else { $h = (($rr - $ggg) / $d + 4) / 6 }
  }
  return @($h, $s, $l)
}
function Hue2Rgb($p, $q, $t) {
  if ($t -lt 0) { $t += 1 }; if ($t -gt 1) { $t -= 1 }
  if ($t -lt 1/6) { return $p + ($q - $p) * 6 * $t }
  if ($t -lt 1/2) { return $q }
  if ($t -lt 2/3) { return $p + ($q - $p) * (2/3 - $t) * 6 }
  return $p
}
function HslTo-Hex($h, $s, $l) {
  if ($s -eq 0) { $rr = $ggg = $bb = $l }
  else {
    $q = if ($l -lt 0.5) { $l * (1 + $s) } else { $l + $s - $l * $s }
    $p = 2 * $l - $q
    $rr = Hue2Rgb $p $q ($h + 1/3); $ggg = Hue2Rgb $p $q $h; $bb = Hue2Rgb $p $q ($h - 1/3)
  }
  return ('#{0:X2}{1:X2}{2:X2}' -f [int][Math]::Round($rr * 255), [int][Math]::Round($ggg * 255), [int][Math]::Round($bb * 255))
}
function Save-Jpg($bmp, $path, $quality) {
  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
  $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
  # 必须显式给 Int64，否则 New-Object 在 int/short/byte 之间挑不出重载，Save 报「参数无效」
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, ([System.Int64]$quality))
  $bmp.Save($path, $codec, $ep)
  $ep.Dispose()
}

# 本地 feed 拿不到封面时的兜底：走 iTunes 搜索接口拿发行方上传的 artworkUrl600
# （prag 的增强 feed 本地没有；algo / taproot 的图片 CDN（buzzsprout / podbean）在这台机器连不上）
$itunesFallback = [ordered]@{
  prag    = @{ q = 'the pragmatic engineer'; expect = 'Pragmatic Engineer' }
  algo    = @{ q = 'ADSP algorithms data structures'; expect = 'ADSP' }
  taproot = @{ q = 'Discover + Heal + Grow Taproot'; expect = 'Discover' }
}

function Get-ItunesArt($term, $expect) {
  $r = Invoke-WebRequest -Uri ("https://itunes.apple.com/search?term=" + [uri]::EscapeDataString($term) + "&entity=podcast&limit=3") -TimeoutSec 30
  $j = $r.Content | ConvertFrom-Json
  foreach ($x in $j.results) {
    if ($x.collectionName -like "*$expect*") { return $x.artworkUrl600 }
  }
  return $null
}

foreach ($id in $map.Keys) {
  if ($Only -and $id -ne $Only) { continue }
  $slug = $map[$id]
  $feed = Join-Path $repo "site\$slug\feed.xml"
  # 候选地址：先 feed 里发行方写的那张，再 iTunes 的 artworkUrl600（主机连不上时换源，而不是换图）
  $urls = @()
  if (Test-Path -LiteralPath $feed) {
    $m = Select-String -LiteralPath $feed -Pattern 'itunes:image href="([^"]+)"' | Select-Object -First 1
    if ($m) { $urls += $m.Matches[0].Groups[1].Value }
  }
  if ($itunesFallback.Contains($id)) {
    try {
      $fb = Get-ItunesArt $itunesFallback[$id].q $itunesFallback[$id].expect
      if ($fb) { $urls += $fb }
    } catch { Write-Host "itunes fail $id : $($_.Exception.Message)" }
  }
  if (-not $urls.Count) { Write-Host "skip $id (no artwork source, keep gradient placeholder)"; continue }

  $out = Join-Path $covers "$id.jpg"
  if ((Test-Path -LiteralPath $out) -and -not $Force) {
    # 图已经在，只重算颜色（改配色口径时走这条，不用重新下）
    $bmp = New-Object System.Drawing.Bitmap ([System.Drawing.Image]::FromFile($out))
    $url = '(cached)'
  } else {
    $raw = Join-Path $covers "_raw_$id.img"
    $ok = $false
    $url = $null
    foreach ($candidate in $urls) {
      foreach ($try in 1..2) {
        try {
          Invoke-WebRequest -Uri $candidate -OutFile $raw -Headers @{ 'User-Agent' = $ua } -TimeoutSec 45
          $ok = $true; $url = $candidate; break
        } catch {
          Write-Host "retry $id [$try] $(([uri]$candidate).Host): $($_.Exception.Message)"
          Start-Sleep -Seconds 1
        }
      }
      if ($ok) { break }
    }
    if (-not $ok) { Write-Host "fail $id (keep gradient placeholder)"; continue }

    # 居中裁成正方形 → 400×400 → JPEG q82
    $img = [System.Drawing.Image]::FromFile($raw)
    $side = [Math]::Min($img.Width, $img.Height)
    $srcX = [int](($img.Width - $side) / 2)
    $srcY = [int](($img.Height - $side) / 2)
    $bmp = New-Object System.Drawing.Bitmap 400, 400
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = 'HighQualityBicubic'
    $g.PixelOffsetMode = 'HighQuality'
    $g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, 400, 400), (New-Object System.Drawing.Rectangle $srcX, $srcY, $side, $side), 'Pixel')
    $g.Dispose(); $img.Dispose()
    Save-Jpg $bmp $out 82
    Remove-Item -LiteralPath $raw -Force
  }

  # 主色：24×24 缩略图 → HSL 分 12 个色相桶，按 s*v 加权取最重的桶，
  # 再对这个桶的像素加权平均（忽略近黑 / 近灰，否则黑白封面会把整屏压成灰）
  $tiny = New-Object System.Drawing.Bitmap $bmp, 24, 24
  $buckets = @{}
  for ($y = 0; $y -lt 24; $y++) {
    for ($x = 0; $x -lt 24; $x++) {
      $c = $tiny.GetPixel($x, $y)
      $r = $c.R / 255.0; $gg = $c.G / 255.0; $b = $c.B / 255.0
      $mx = [Math]::Max($r, [Math]::Max($gg, $b)); $mn = [Math]::Min($r, [Math]::Min($gg, $b))
      $v = $mx; $s = if ($mx -gt 0) { ($mx - $mn) / $mx } else { 0 }
      if ($s -lt 0.10 -or $v -lt 0.12) { continue }
      $h = 0.0
      if ($mx -eq $r) { $h = 60 * ((($gg - $b) / ($mx - $mn)) % 6) }
      elseif ($mx -eq $gg) { $h = 60 * ((($b - $r) / ($mx - $mn)) + 2) }
      else { $h = 60 * ((($r - $gg) / ($mx - $mn)) + 4) }
      if ($h -lt 0) { $h += 360 }
      $k = [int]([Math]::Round($h / 30)) % 12
      if (-not $buckets.ContainsKey($k)) { $buckets[$k] = New-Object 'System.Collections.Generic.List[double[]]' }
      $buckets[$k].Add(@($r, $gg, $b, ($s * $v)))
    }
  }
  $tiny.Dispose()

  $best = 0.0; $bestKey = -1
  # 必须按 0..11 顺序遍历：Hashtable 的 Keys 顺序随哈希变，权重接近时（比如一张蓝黄各半的封面）
  # 每次跑出来的主色会不一样，数据就不可复现了。
  foreach ($k in 0..11) {
    if (-not $buckets.ContainsKey($k)) { continue }
    $w = 0.0; foreach ($p in $buckets[$k]) { $w += $p[3] }
    if ($w -gt $best) { $best = $w; $bestKey = $k }
  }
  $r = 0.42; $gg = 0.40; $b = 0.48   # 兜底：灰蓝，别让整屏没颜色
  if ($bestKey -ge 0) {
    $ar = 0.0; $ag = 0.0; $ab = 0.0; $aw = 0.0
    foreach ($p in $buckets[$bestKey]) { $ar += $p[0] * $p[3]; $ag += $p[1] * $p[3]; $ab += $p[2] * $p[3]; $aw += $p[3] }
    if ($aw -gt 0) { $r = $ar / $aw; $gg = $ag / $aw; $b = $ab / $aw }
  }

  # 关键口径：整屏底色要压白字，钳的是**相对亮度**不是 HSL 的 l。
  # 同一个 l 下，黄色（#DDC62C）的相对亮度是蓝紫的 5 倍，按 l 钳会让黄封面那屏白字糊掉
  # （第一次就是这样翻车的：首页整屏橄榄黄）。所以按 h/s 固定、二分找 l，让相对亮度落在目标值。
  $hsl = Convert-Hsl $r $gg $b
  $h = $hsl[0]
  $s = [Math]::Min(0.72, [Math]::Max(0.42, $hsl[1]))

  function RelLum($rr, $ggg, $bb) {
    $lin = { param($c) if ($c -le 0.03928) { $c / 12.92 } else { [Math]::Pow((($c + 0.055) / 1.055), 2.4) } }
    return 0.2126 * (& $lin $rr) + 0.7152 * (& $lin $ggg) + 0.0722 * (& $lin $bb)
  }
  function FitLum($h, $s, $target) {
    $lo = 0.02; $hi = 0.90
    for ($i = 0; $i -lt 22; $i++) {
      $mid = ($lo + $hi) / 2
      $hex = HslTo-Hex $h $s $mid
      $rr = [Convert]::ToInt32($hex.Substring(1, 2), 16) / 255.0
      $ggg = [Convert]::ToInt32($hex.Substring(3, 2), 16) / 255.0
      $bbb = [Convert]::ToInt32($hex.Substring(5, 2), 16) / 255.0
      if ((RelLum $rr $ggg $bbb) -lt $target) { $lo = $mid } else { $hi = $mid }
    }
    return HslTo-Hex $h $s (($lo + $hi) / 2)
  }

  # c1 目标相对亮度 0.045 → 纯 c1 上白字约 11:1，叠 6% 卡片后仍 ≥8:1（12px 白字在 .58 alpha 上也过 4.5）；c2 目标 0.012 → 更深，压得住渐变卡
  $c1 = FitLum $h $s 0.045
  $c2 = FitLum $h ([Math]::Min(0.80, $s + 0.12)) 0.012
  $bmp.Dispose()

  $kb = [Math]::Round((Get-Item -LiteralPath $out).Length / 1KB)
  $colors[$id] = [ordered]@{ c1 = $c1; c2 = $c2; src = $url; kb = $kb }
  Write-Host ("{0,-9} {1} {2} {3,4}KB" -f $id, $c1, $c2, $kb)
}

$colors | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $covers 'colors.json') -Encoding UTF8
Write-Host "colors.json written: $($colors.Count) shows"

