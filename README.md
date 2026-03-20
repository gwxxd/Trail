# EduMind AI (MVP Baseline)

EduMind AI 是一个面向学校小组项目的 GenAI 个性化学习平台原型。本仓库已初始化为 6 周短周期 MVP 的实现基线，目标是快速打通“教师建课 -> 学生学习 -> AI问答 -> 数据回流”闭环。

## 1. 技术栈确认

- Frontend: Next.js 14 + TypeScript
- Backend: FastAPI + Python 3.11
- Database: PostgreSQL (下一阶段接入)
- Cache/Queue: Redis/Celery (下一阶段接入)
- Deployment (Dev): Docker Compose

## 2. 当前目录结构

```text
.
├── apps/
│   └── web/                  # 教师端/学生端 MVP Web 应用
├── services/
│   └── api/                  # FastAPI 服务
├── docs/
│   ├── mvp-scope.md          # MVP 范围与验收标准
│   └── task-board.md         # 6周任务拆解
├── infra/
│   └── docker-compose.yml    # 本地联调编排
└── README.md
```

## 3. 本地启动

### 3.1 启动前端

```bash
npm install
npm run dev:web
```

访问: http://localhost:3000

### 3.2 启动后端

```bash
cd services/api
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

健康检查: http://localhost:8000/health

### 3.3 使用 Docker Compose 启动（可选）

```bash
cd infra
docker compose up --build
```

## 4. 已实现内容（Start Implementation）

- MVP 首页骨架（Next.js）
- FastAPI 健康检查与示例能力接口
- 登录接口（JWT）与 `auth/me` 用户信息接口
- RBAC 鉴权示例接口（教师/学生/管理员）
- 项目基础结构与开发文档

## 5. 演示账号（MVP）

- 教师: teacher@edumind.local / teacher123
- 学生: student@edumind.local / student123
- 管理员: admin@edumind.local / admin123

登录后会返回 Bearer Token，可用于访问受角色限制接口。

## 6. RBAC 快速验证

```bash
# 1) 登录拿 token
curl -X POST http://localhost:8000/api/v1/auth/login \
	-H "Content-Type: application/json" \
	-d '{"email":"teacher@edumind.local","password":"teacher123"}'

# 2) 带 token 访问用户信息
curl http://localhost:8000/api/v1/auth/me \
	-H "Authorization: Bearer <TOKEN>"

# 3) 访问角色资源
curl http://localhost:8000/api/v1/rbac/teacher -H "Authorization: Bearer <TOKEN>"
curl http://localhost:8000/api/v1/rbac/student -H "Authorization: Bearer <TOKEN>"
curl http://localhost:8000/api/v1/rbac/admin -H "Authorization: Bearer <TOKEN>"
```

## 7. 一键端到端联调（推荐）

先确保前后端服务都已启动，然后在项目根目录执行：

```bash
bash scripts/e2e-smoke.sh
```

脚本会自动断言以下流程：

- 教师/学生登录
- 教师建课、加章节、发布
- 学生读取课程、提交练习、发起AI问答
- 教师读取看板统计
- 学生访问管理员接口被拒绝（403）

如需指定后端地址：

```bash
BASE_URL=http://127.0.0.1:8000 bash scripts/e2e-smoke.sh
```

## 8. 三分钟演示流程

1. 打开教师账号并进入教师端课程管理，创建并发布课程。
2. 打开学生账号进入学生学习页，查看课程、提交练习并提问。
3. 回到教师看板查看提交总数、平均分等数据回流。

## 9. 接下来优先开发

1. 登录与角色权限（教师/学生/管理员）
2. 课程与章节 CRUD API
3. 教师端建课与发布页面
4. 学生端学习流程与练习提交
5. AI问答接口接入课程上下文

## 10. 参考文档

- MVP范围: `docs/mvp-scope.md`
- 任务清单: `docs/task-board.md`