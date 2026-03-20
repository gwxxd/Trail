#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://127.0.0.1:8000}"

pass() {
  echo "[PASS] $1"
}

fail() {
  echo "[FAIL] $1"
  exit 1
}

assert_code() {
  local got="$1"
  local expect="$2"
  local label="$3"
  if [[ "$got" == "$expect" ]]; then
    pass "$label (code=$got)"
  else
    fail "$label (expect=$expect, got=$got)"
  fi
}

extract_json_field() {
  local file="$1"
  local field="$2"
  python3 - <<PY
import json
with open("$file", "r", encoding="utf-8") as f:
    data = json.load(f)
print(data.get("$field", ""))
PY
}

echo "[INFO] BASE_URL=$BASE_URL"

health_code=$(curl -sS -o /tmp/e2e_health.json -w "%{http_code}" "$BASE_URL/health" || true)
assert_code "$health_code" "200" "健康检查"

teacher_login_code=$(curl -sS -o /tmp/e2e_teacher_login.json -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"teacher@edumind.local","password":"teacher123"}' || true)
assert_code "$teacher_login_code" "200" "教师登录"

student_login_code=$(curl -sS -o /tmp/e2e_student_login.json -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"student@edumind.local","password":"student123"}' || true)
assert_code "$student_login_code" "200" "学生登录"

teacher_token=$(extract_json_field /tmp/e2e_teacher_login.json access_token)
student_token=$(extract_json_field /tmp/e2e_student_login.json access_token)

[[ -n "$teacher_token" ]] || fail "教师 token 为空"
[[ -n "$student_token" ]] || fail "学生 token 为空"

create_course_code=$(curl -sS -o /tmp/e2e_course_create.json -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/courses" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $teacher_token" \
  -d '{"title":"E2E Demo Course","description":"smoke","target_grade":"G7","published":false}' || true)
assert_code "$create_course_code" "200" "教师创建课程"

course_id=$(extract_json_field /tmp/e2e_course_create.json id)
[[ -n "$course_id" ]] || fail "课程 ID 为空"

add_chapter_code=$(curl -sS -o /tmp/e2e_chapter_create.json -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/courses/$course_id/chapters" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $teacher_token" \
  -d '{"title":"章节一","content":"这是演示章节内容","order":1}' || true)
assert_code "$add_chapter_code" "200" "教师添加章节"

publish_course_code=$(curl -sS -o /tmp/e2e_course_publish.json -w "%{http_code}" \
  -X PATCH "$BASE_URL/api/v1/courses/$course_id" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $teacher_token" \
  -d '{"published":true}' || true)
assert_code "$publish_course_code" "200" "教师发布课程"

student_get_course_code=$(curl -sS -o /tmp/e2e_student_course.json -w "%{http_code}" \
  -H "Authorization: Bearer $student_token" \
  "$BASE_URL/api/v1/courses/$course_id" || true)
assert_code "$student_get_course_code" "200" "学生读取已发布课程"

student_submit_practice_code=$(curl -sS -o /tmp/e2e_student_practice.json -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/courses/$course_id/practice-submissions" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $student_token" \
  -d '{"answers_count":10,"correct_count":8}' || true)
assert_code "$student_submit_practice_code" "200" "学生提交练习"

student_qa_code=$(curl -sS -o /tmp/e2e_student_qa.json -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/ai/qa" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $student_token" \
  -d "{\"course_id\":\"$course_id\",\"question\":\"这一章讲了什么\"}" || true)
assert_code "$student_qa_code" "200" "学生课程问答"

teacher_analytics_code=$(curl -sS -o /tmp/e2e_teacher_analytics.json -w "%{http_code}" \
  -H "Authorization: Bearer $teacher_token" \
  "$BASE_URL/api/v1/analytics/teacher/overview" || true)
assert_code "$teacher_analytics_code" "200" "教师看板统计"

student_forbidden_code=$(curl -sS -o /tmp/e2e_forbidden.json -w "%{http_code}" \
  -H "Authorization: Bearer $student_token" \
  "$BASE_URL/api/v1/rbac/admin" || true)
assert_code "$student_forbidden_code" "403" "学生访问管理员资源被拒绝"

echo "[DONE] E2E smoke 全流程通过"
