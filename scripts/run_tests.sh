#!/usr/bin/env bash
# 全量门禁：层边界 + 架构 + Python 单测 + Node 契约测试。
# ci.yml（push/PR）、deploy.yml 的 gate（上线前）、android.yml 都调这一条，
# 本地也一样跑它——避免每个 workflow 各维护一套「该跑哪些测试」，漏一个就没人发现。
#
#   bash scripts/run_tests.sh
#
# 前置：python3（3.10+）与 node 20+；本仓库测试只用标准库，requirements.txt 只是为了
# 让被测脚本 import 得动。
set -uo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"

fail=0

echo '=== 层边界与架构 ==='
python scripts/check_layers.py || { echo 'FAIL scripts/check_layers.py'; fail=1; }
python scripts/check_arch.py   || { echo 'FAIL scripts/check_arch.py';   fail=1; }

echo ''
echo '=== 主题 1:1（原型 CSS 规格核对）==='
python scripts/check_cover_tint_parity.py --strict || { echo 'FAIL scripts/check_cover_tint_parity.py'; fail=1; }

echo ''
echo '=== Python 单测 ==='
py_total=0
py_fail=0
for f in tests/test_*.py; do
  py_total=$((py_total + 1))
  if ! python "$f"; then
    echo "FAIL $f"
    py_fail=$((py_fail + 1))
    fail=1
  fi
done
echo "Python：$((py_total - py_fail))/$py_total 通过"

echo ''
echo '=== Node 契约测试 ==='
js_total=0
js_fail=0
for f in tests/*.test.mjs; do
  js_total=$((js_total + 1))
  if ! node "$f"; then
    echo "FAIL $f"
    js_fail=$((js_fail + 1))
    fail=1
  fi
done
echo "Node：$((js_total - js_fail))/$js_total 通过"

echo ''
if [ "$fail" -ne 0 ]; then
  echo '门禁未通过。'
  exit 1
fi
echo "门禁通过（$py_total 个 Python + $js_total 个 Node 测试文件）。"
