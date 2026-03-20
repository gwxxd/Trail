import re
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.auth import (
    LoginRequest,
    LoginResponse,
    Role,
    UserInfo,
    authenticate_user,
    create_access_token,
    get_current_user,
    require_roles,
)

app = FastAPI(title="EduMind API", version="0.1.0")


class ChapterCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    content: str = Field(default="")
    order: int = Field(default=1, ge=1)


class ChapterUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    content: str | None = None
    order: int | None = Field(default=None, ge=1)


class ChapterOut(BaseModel):
    id: str
    title: str
    content: str
    order: int


class CourseCreate(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    description: str = Field(default="")
    target_grade: str = Field(default="")
    published: bool = False


class CourseUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = None
    target_grade: str | None = None
    published: bool | None = None


class CourseRecord(BaseModel):
    id: str
    title: str
    description: str
    target_grade: str
    published: bool
    created_by: str
    created_at: str
    updated_at: str
    chapters: list[ChapterOut]


class CourseListItem(BaseModel):
    id: str
    title: str
    description: str
    target_grade: str
    published: bool
    chapter_count: int
    created_by: str
    updated_at: str


class PracticeSubmissionCreate(BaseModel):
    answers_count: int = Field(ge=1, le=200)
    correct_count: int = Field(ge=0, le=200)


class PracticeSubmissionRecord(BaseModel):
    id: str
    course_id: str
    student_email: str
    answers_count: int
    correct_count: int
    score: float
    submitted_at: str


class TeacherOverview(BaseModel):
    total_courses: int
    published_courses: int
    total_submissions: int
    unique_students: int
    average_score: float


class AIQuestionRequest(BaseModel):
    course_id: str
    question: str = Field(min_length=1, max_length=500)


class AIQuestionResponse(BaseModel):
    answer: str
    referenced_chapters: list[str]


class OutlineGenerateRequest(BaseModel):
    course_title: str = Field(min_length=1, max_length=150)
    course_description: str = Field(default="", max_length=1000)
    target_grade: str = Field(default="", max_length=40)
    chapter_count: int = Field(default=5, ge=3, le=10)


class OutlineItem(BaseModel):
    title: str
    content: str
    order: int


class OutlineGenerateResponse(BaseModel):
    outline: list[OutlineItem]


COURSES: dict[str, CourseRecord] = {}
PRACTICE_SUBMISSIONS: list[PracticeSubmissionRecord] = []

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
@app.get("/api/v1/health")
def health_check() -> dict[str, str]:
    return {"status": "OK"}


@app.get("/api/v1/mvp/features")
def mvp_features() -> dict[str, list[str]]:
    return {
        "teacher": ["create_course", "edit_chapter", "generate_outline"],
        "student": ["learn_course", "submit_practice", "ask_ai"],
        "analytics": ["progress", "completion_rate", "activity"],
    }


@app.post("/api/v1/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest) -> LoginResponse:
    user = authenticate_user(payload.email, payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    token = create_access_token(user)
    return LoginResponse(access_token=token, role=user.role)


@app.get("/api/v1/auth/me", response_model=UserInfo)
def me(current_user: UserInfo = Depends(get_current_user)) -> UserInfo:
    return current_user


@app.get("/api/v1/rbac/teacher")
def teacher_only(_user: UserInfo = Depends(require_roles(Role.teacher, Role.admin))) -> dict[str, str]:
    return {"message": "Teacher-level resource access granted"}


@app.get("/api/v1/rbac/student")
def student_only(
    _user: UserInfo = Depends(require_roles(Role.student, Role.teacher, Role.admin)),
) -> dict[str, str]:
    return {"message": "Student-level resource access granted"}


@app.get("/api/v1/rbac/admin")
def admin_only(_user: UserInfo = Depends(require_roles(Role.admin))) -> dict[str, str]:
    return {"message": "Admin-level resource access granted"}


def _utc_now() -> str:
    return datetime.now(tz=timezone.utc).isoformat()


def _get_course_or_404(course_id: str) -> CourseRecord:
    course = COURSES.get(course_id)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")
    return course


def _ensure_course_visible(course: CourseRecord, user: UserInfo) -> None:
    if user.role == Role.student and not course.published:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")


def _score(correct_count: int, answers_count: int) -> float:
    if answers_count <= 0:
        return 0.0
    return round((correct_count / answers_count) * 100, 2)


def _tokenize(text: str) -> list[str]:
    return re.findall(r"[A-Za-z0-9\u4e00-\u9fff]+", text.lower())


def _build_outline(payload: OutlineGenerateRequest) -> list[OutlineItem]:
    grade = payload.target_grade.strip() or "通用"
    summary = payload.course_description.strip() or "围绕课程目标进行结构化学习。"

    chapter_templates = [
        ("课程导入与学习目标", "明确课程边界、学习成果和评价方式。"),
        ("核心概念与基础框架", "建立关键概念之间的关系图谱与基础框架。"),
        ("方法与案例拆解", "通过典型案例掌握核心方法和常见解题路径。"),
        ("实践任务与小组协作", "设计分层任务，组织讨论、共创与阶段反馈。"),
        ("综合复盘与能力迁移", "对知识点进行复盘，并迁移到新场景。"),
        ("进阶专题与拓展阅读", "引入更高阶主题与延伸资料，支持个性化探索。"),
        ("项目展示与形成性评价", "完成作品展示，结合量规进行同伴互评。"),
    ]

    rows: list[OutlineItem] = []
    for idx in range(payload.chapter_count):
        title_suffix, base_content = chapter_templates[idx % len(chapter_templates)]
        rows.append(
            OutlineItem(
                title=f"{payload.course_title} - 第{idx + 1}讲：{title_suffix}",
                content=f"适用年级：{grade}。{base_content} 课程说明：{summary[:120]}",
                order=idx + 1,
            )
        )
    return rows


@app.post("/api/v1/courses", response_model=CourseRecord)
def create_course(
    payload: CourseCreate,
    user: UserInfo = Depends(require_roles(Role.teacher, Role.admin)),
) -> CourseRecord:
    now = _utc_now()
    course = CourseRecord(
        id=str(uuid4()),
        title=payload.title,
        description=payload.description,
        target_grade=payload.target_grade,
        published=payload.published,
        created_by=user.email,
        created_at=now,
        updated_at=now,
        chapters=[],
    )
    COURSES[course.id] = course
    return course


@app.get("/api/v1/courses", response_model=list[CourseListItem])
def list_courses(user: UserInfo = Depends(get_current_user)) -> list[CourseListItem]:
    visible_courses = [
        course
        for course in COURSES.values()
        if user.role != Role.student or course.published
    ]

    return [
        CourseListItem(
            id=course.id,
            title=course.title,
            description=course.description,
            target_grade=course.target_grade,
            published=course.published,
            chapter_count=len(course.chapters),
            created_by=course.created_by,
            updated_at=course.updated_at,
        )
        for course in sorted(visible_courses, key=lambda item: item.updated_at, reverse=True)
    ]


@app.get("/api/v1/courses/{course_id}", response_model=CourseRecord)
def get_course(course_id: str, user: UserInfo = Depends(get_current_user)) -> CourseRecord:
    course = _get_course_or_404(course_id)
    _ensure_course_visible(course, user)
    return course


@app.patch("/api/v1/courses/{course_id}", response_model=CourseRecord)
def update_course(
    course_id: str,
    payload: CourseUpdate,
    _user: UserInfo = Depends(require_roles(Role.teacher, Role.admin)),
) -> CourseRecord:
    course = _get_course_or_404(course_id)
    updates = payload.model_dump(exclude_unset=True)
    for key, value in updates.items():
        setattr(course, key, value)
    course.updated_at = _utc_now()
    COURSES[course_id] = course
    return course


@app.delete("/api/v1/courses/{course_id}")
def delete_course(
    course_id: str,
    _user: UserInfo = Depends(require_roles(Role.teacher, Role.admin)),
) -> dict[str, str]:
    _get_course_or_404(course_id)
    del COURSES[course_id]
    return {"message": "Course deleted"}


@app.post("/api/v1/courses/{course_id}/chapters", response_model=ChapterOut)
def create_chapter(
    course_id: str,
    payload: ChapterCreate,
    _user: UserInfo = Depends(require_roles(Role.teacher, Role.admin)),
) -> ChapterOut:
    course = _get_course_or_404(course_id)
    chapter = ChapterOut(id=str(uuid4()), title=payload.title, content=payload.content, order=payload.order)
    course.chapters.append(chapter)
    course.chapters.sort(key=lambda item: item.order)
    course.updated_at = _utc_now()
    COURSES[course_id] = course
    return chapter


@app.get("/api/v1/courses/{course_id}/chapters", response_model=list[ChapterOut])
def list_chapters(course_id: str, user: UserInfo = Depends(get_current_user)) -> list[ChapterOut]:
    course = _get_course_or_404(course_id)
    _ensure_course_visible(course, user)
    return sorted(course.chapters, key=lambda item: item.order)


@app.patch("/api/v1/courses/{course_id}/chapters/{chapter_id}", response_model=ChapterOut)
def update_chapter(
    course_id: str,
    chapter_id: str,
    payload: ChapterUpdate,
    _user: UserInfo = Depends(require_roles(Role.teacher, Role.admin)),
) -> ChapterOut:
    course = _get_course_or_404(course_id)
    chapter = next((item for item in course.chapters if item.id == chapter_id), None)
    if not chapter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found")

    updates = payload.model_dump(exclude_unset=True)
    for key, value in updates.items():
        setattr(chapter, key, value)

    course.chapters.sort(key=lambda item: item.order)
    course.updated_at = _utc_now()
    COURSES[course_id] = course
    return chapter


@app.delete("/api/v1/courses/{course_id}/chapters/{chapter_id}")
def delete_chapter(
    course_id: str,
    chapter_id: str,
    _user: UserInfo = Depends(require_roles(Role.teacher, Role.admin)),
) -> dict[str, str]:
    course = _get_course_or_404(course_id)
    original_count = len(course.chapters)
    course.chapters = [item for item in course.chapters if item.id != chapter_id]
    if len(course.chapters) == original_count:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found")

    course.updated_at = _utc_now()
    COURSES[course_id] = course
    return {"message": "Chapter deleted"}


@app.post("/api/v1/courses/{course_id}/generate-outline", response_model=OutlineGenerateResponse)
def generate_outline(
    course_id: str,
    payload: OutlineGenerateRequest,
    _user: UserInfo = Depends(require_roles(Role.teacher, Role.admin)),
) -> OutlineGenerateResponse:
    _get_course_or_404(course_id)
    outline = _build_outline(payload)
    return OutlineGenerateResponse(outline=outline)


@app.post("/api/v1/courses/{course_id}/practice-submissions", response_model=PracticeSubmissionRecord)
def submit_practice(
    course_id: str,
    payload: PracticeSubmissionCreate,
    user: UserInfo = Depends(require_roles(Role.student, Role.teacher, Role.admin)),
) -> PracticeSubmissionRecord:
    if payload.correct_count > payload.answers_count:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="correct_count cannot exceed answers_count")

    course = _get_course_or_404(course_id)
    _ensure_course_visible(course, user)

    submission = PracticeSubmissionRecord(
        id=str(uuid4()),
        course_id=course_id,
        student_email=user.email,
        answers_count=payload.answers_count,
        correct_count=payload.correct_count,
        score=_score(payload.correct_count, payload.answers_count),
        submitted_at=_utc_now(),
    )
    PRACTICE_SUBMISSIONS.append(submission)
    return submission


@app.get("/api/v1/me/practice-submissions", response_model=list[PracticeSubmissionRecord])
def my_practice_submissions(
    course_id: str | None = None,
    user: UserInfo = Depends(require_roles(Role.student, Role.teacher, Role.admin)),
) -> list[PracticeSubmissionRecord]:
    rows = [item for item in PRACTICE_SUBMISSIONS if item.student_email == user.email]
    if course_id:
        rows = [item for item in rows if item.course_id == course_id]
    return sorted(rows, key=lambda item: item.submitted_at, reverse=True)


@app.get("/api/v1/courses/{course_id}/practice-submissions", response_model=list[PracticeSubmissionRecord])
def course_practice_submissions(
    course_id: str,
    _user: UserInfo = Depends(require_roles(Role.teacher, Role.admin)),
) -> list[PracticeSubmissionRecord]:
    _get_course_or_404(course_id)
    rows = [item for item in PRACTICE_SUBMISSIONS if item.course_id == course_id]
    return sorted(rows, key=lambda item: item.submitted_at, reverse=True)


@app.get("/api/v1/analytics/teacher/overview", response_model=TeacherOverview)
def teacher_overview(_user: UserInfo = Depends(require_roles(Role.teacher, Role.admin))) -> TeacherOverview:
    total_courses = len(COURSES)
    published_courses = len([item for item in COURSES.values() if item.published])
    total_submissions = len(PRACTICE_SUBMISSIONS)
    unique_students = len({item.student_email for item in PRACTICE_SUBMISSIONS})
    avg = round(sum(item.score for item in PRACTICE_SUBMISSIONS) / total_submissions, 2) if total_submissions else 0.0
    return TeacherOverview(
        total_courses=total_courses,
        published_courses=published_courses,
        total_submissions=total_submissions,
        unique_students=unique_students,
        average_score=avg,
    )


@app.post("/api/v1/ai/qa", response_model=AIQuestionResponse)
def ask_ai(
    payload: AIQuestionRequest,
    user: UserInfo = Depends(require_roles(Role.student, Role.teacher, Role.admin)),
) -> AIQuestionResponse:
    course = _get_course_or_404(payload.course_id)
    _ensure_course_visible(course, user)

    if not course.chapters:
        return AIQuestionResponse(
            answer="当前课程还没有章节内容，暂时无法基于课程上下文回答。",
            referenced_chapters=[],
        )

    question_tokens = _tokenize(payload.question)
    if not question_tokens:
        question_tokens = [payload.question.lower()]

    scored: list[tuple[int, ChapterOut]] = []
    for chapter in course.chapters:
        chapter_text = f"{chapter.title} {chapter.content}".lower()
        score = sum(1 for token in question_tokens if token in chapter_text)
        scored.append((score, chapter))

    top_matches = [item for item in sorted(scored, key=lambda x: x[0], reverse=True) if item[0] > 0][:2]
    if not top_matches:
        top_matches = [(0, course.chapters[0])]

    refs = [chapter.title for _, chapter in top_matches]
    snippets = []
    for _, chapter in top_matches:
        content = chapter.content.strip() or "该章节暂无详细内容。"
        snippets.append(f"《{chapter.title}》: {content[:120]}")

    answer = "基于课程内容，我建议你重点看以下章节：\n" + "\n".join(snippets)
    return AIQuestionResponse(answer=answer, referenced_chapters=refs)
