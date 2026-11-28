#!/usr/bin/env bash
# 单租户写入探针：取服务票（或用访问密钥）→ 写一条带唯一标记的记录 → 打印真实流名与标记。
# 只在获准的测试租户运行；需要 curl ≥ 7.76、jq、uuidgen。令牌与密钥不打印，不要开 shell 跟踪。
#
#   PORTAL_BASE_URL=https://<门户> TENANT_ID=<测试租户 UUID> \
#   SA_CLIENT_ID=<本 App 的 SA id> SA_CLIENT_SECRET=<secret> ./smoke-ingest.sh
#
#   PORTAL_BASE_URL=https://<门户> ACCESS_KEY=xsak_… ./smoke-ingest.sh     # 采集器的访问密钥
#
# 可选：API_BASE_URL（签票用的门户 API 源，缺省同 PORTAL_BASE_URL）、STREAM（缺省 console）。
set -euo pipefail

: "${PORTAL_BASE_URL:?缺 PORTAL_BASE_URL（提供 /svc 路由的门户源）}"
API_BASE_URL="${API_BASE_URL:-$PORTAL_BASE_URL}"
STREAM="${STREAM:-console}"

if [ -n "${ACCESS_KEY:-}" ]; then
  token=$ACCESS_KEY
else
  : "${TENANT_ID:?缺 TENANT_ID（测试租户 UUID）}"
  : "${SA_CLIENT_ID:?缺 SA_CLIENT_ID（本 App 的 <APP_PREFIX>_SA_CLIENT_ID）}"
  : "${SA_CLIENT_SECRET:?缺 SA_CLIENT_SECRET}"
  token=$(jq -nc --arg t "$TENANT_ID" \
      '{grant_type:"client_credentials", tenant_id:$t, scope:"observability.ingest"}' |
    curl --fail-with-body -sS --max-time 10 -u "$SA_CLIENT_ID:$SA_CLIENT_SECRET" \
      -H 'Content-Type: application/json' --data-binary @- "${API_BASE_URL%/}/api/tokens/service" |
    jq -er 'if .ok != true then error(.error.code // "签票失败")
      elif ((.data.scope // "") | split(" ") | index("observability.ingest")) == null
      then error("签出的 scope 不含 observability.ingest：查必带应用是否已配置、账号是不是租户自助建的")
      else .data.access_token | strings | select(length > 0) end')
fi

marker="obs-$(uuidgen)"
stream=$(jq -nc --arg m "$marker" '[{level:"info", message:"日志接入验证", service:"smoke-ingest", request_id:$m}]' |
  curl --fail-with-body -sS --max-time 10 -H "Authorization: Bearer $token" -H 'Content-Type: application/json' \
    --data-binary @- "${PORTAL_BASE_URL%/}/svc/observability/v1/ingest/${STREAM}" |
  jq -er 'if .code == 200 and (.status | length) == 1 and
    .status[0].successful == 1 and .status[0].failed == 0
    then .status[0].name else error(.error.code // .status[0].error // "未完整写入") end')

cat <<EOF
写入成功：流 $stream，标记 $marker
到「日志与监控」用该租户的用户（不是这把凭据）查：选流 $stream，时间范围最近 15 分钟，搜 $marker。
这只证明写入通了；多租户发送器还要做双租户验收（SKILL.md §6）。
EOF
