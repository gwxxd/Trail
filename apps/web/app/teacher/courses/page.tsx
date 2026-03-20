"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Role = "teacher" | "student" | "admin";

type MeResponse = {
  email: string;
  name: string;
  role: Role;
};

type CourseItem = {
  id: string;
  title: string;
  description: string;
  target_grade: string;
  published: boolean;
  chapter_count: number;
  created_by: string;
  updated_at: string;
};

type OutlineItem = {
  title: string;
  content: string;
  order: number;
};

type OutlineDraft = {
  courseId: string;
  courseTitle: string;
  courseDescription: string;
  targetGrade: string;
  chapterCount: number;
};

export default function TeacherCoursesPage() {
  const [token, setToken] = useState<string>("");
  const [user, setUser] = useState<MeResponse | null>(null);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetGrade, setTargetGrade] = useState("");

  const [chapterTitleByCourse, setChapterTitleByCourse] = useState<Record<string, string>>({});
  const [outlineDraft, setOutlineDraft] = useState<OutlineDraft | null>(null);
  const [outlineItems, setOutlineItems] = useState<OutlineItem[]>([]);
  const [generatingOutline, setGeneratingOutline] = useState(false);
  const [importingOutline, setImportingOutline] = useState(false);
  const [outlineError, setOutlineError] = useState<string | null>(null);

  const isTeacherRole = useMemo(
    () => user?.role === "teacher" || user?.role === "admin",
    [user]
  );

  useEffect(() => {
    const savedToken = localStorage.getItem("edumind_token") || "";
    setToken(savedToken);
    if (!savedToken) {
      setError("未检测到登录信息，请先去登录页登录。");
      return;
    }

    fetch("/backend/api/v1/auth/me", {
      headers: { Authorization: `Bearer ${savedToken}` }
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error("登录状态失效，请重新登录");
        }
        return res.json() as Promise<MeResponse>;
      })
      .then((data) => {
        setUser(data);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "用户信息加载失败");
      });
  }, []);

  useEffect(() => {
    if (!token || !isTeacherRole) return;
    void loadCourses(token);
  }, [token, isTeacherRole]);

  async function loadCourses(authToken: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/backend/api/v1/courses", {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (!res.ok) {
        throw new Error("课程列表加载失败");
      }
      const data = (await res.json()) as CourseItem[];
      setCourses(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }

  async function onCreateCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;

    setError(null);
    const res = await fetch("/backend/api/v1/courses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        title,
        description,
        target_grade: targetGrade,
        published: false
      })
    });

    if (!res.ok) {
      setError("创建课程失败，请检查输入内容");
      return;
    }

    setTitle("");
    setDescription("");
    setTargetGrade("");
    await loadCourses(token);
  }

  async function togglePublish(course: CourseItem) {
    if (!token) return;
    const res = await fetch(`/backend/api/v1/courses/${course.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ published: !course.published })
    });

    if (!res.ok) {
      setError("更新发布状态失败");
      return;
    }

    await loadCourses(token);
  }

  async function removeCourse(courseId: string) {
    if (!token) return;
    const res = await fetch(`/backend/api/v1/courses/${courseId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      setError("删除课程失败");
      return;
    }
    await loadCourses(token);
  }

  async function addChapter(courseId: string) {
    if (!token) return;
    const chapterTitle = (chapterTitleByCourse[courseId] || "").trim();
    if (!chapterTitle) return;

    const res = await fetch(`/backend/api/v1/courses/${courseId}/chapters`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ title: chapterTitle, content: "", order: 1 })
    });

    if (!res.ok) {
      setError("新增章节失败");
      return;
    }

    setChapterTitleByCourse((prev) => ({ ...prev, [courseId]: "" }));
    await loadCourses(token);
  }

  function openOutlineModal(course: CourseItem) {
    setOutlineError(null);
    setOutlineItems([]);
    setOutlineDraft({
      courseId: course.id,
      courseTitle: course.title,
      courseDescription: course.description,
      targetGrade: course.target_grade,
      chapterCount: 5
    });
  }

  function closeOutlineModal() {
    setOutlineDraft(null);
    setOutlineItems([]);
    setOutlineError(null);
    setGeneratingOutline(false);
    setImportingOutline(false);
  }

  async function generateOutline() {
    if (!token || !outlineDraft) return;
    setOutlineError(null);
    setGeneratingOutline(true);

    try {
      const res = await fetch(`/backend/api/v1/courses/${outlineDraft.courseId}/generate-outline`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          course_title: outlineDraft.courseTitle,
          course_description: outlineDraft.courseDescription,
          target_grade: outlineDraft.targetGrade,
          chapter_count: outlineDraft.chapterCount
        })
      });

      if (!res.ok) {
        throw new Error("大纲生成失败，请稍后重试");
      }

      const data = (await res.json()) as { outline: OutlineItem[] };
      setOutlineItems(data.outline || []);
      if (!data.outline || data.outline.length === 0) {
        setOutlineError("未生成有效大纲，请调整输入后重试");
      }
    } catch (err) {
      setOutlineError(err instanceof Error ? err.message : "大纲生成失败");
    } finally {
      setGeneratingOutline(false);
    }
  }

  async function importOutline() {
    if (!token || !outlineDraft || outlineItems.length === 0) return;

    setOutlineError(null);
    setImportingOutline(true);
    try {
      for (const item of outlineItems) {
        const res = await fetch(`/backend/api/v1/courses/${outlineDraft.courseId}/chapters`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            title: item.title,
            content: item.content,
            order: item.order
          })
        });

        if (!res.ok) {
          throw new Error("导入章节失败，请重试");
        }
      }

      await loadCourses(token);
      closeOutlineModal();
    } catch (err) {
      setOutlineError(err instanceof Error ? err.message : "导入失败");
      setImportingOutline(false);
    }
  }

  return (
    <main className="container">
      <section className="teacher-shell">
        <h1>教师端课程管理</h1>
        <p className="muted">实现路径：新建课程 -> 发布课程 -> 新增章节。</p>

        {error ? <p className="error">{error}</p> : null}

        {!user ? <p className="muted">正在加载用户信息...</p> : null}
        {user && !isTeacherRole ? (
          <p className="error">当前角色无权限访问教师端课程管理。</p>
        ) : null}

        {isTeacherRole ? (
          <>
            <form className="course-form" onSubmit={onCreateCourse}>
              <h2>新建课程</h2>
              <label>
                课程标题
                <input value={title} onChange={(e) => setTitle(e.target.value)} required />
              </label>

              <label>
                年级
                <input
                  value={targetGrade}
                  onChange={(e) => setTargetGrade(e.target.value)}
                  placeholder="例如 G7"
                />
              </label>

              <label>
                课程简介
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                />
              </label>

              <button type="submit">创建课程</button>
            </form>

            <section className="course-list">
              <h2>我的课程</h2>
              {loading ? <p className="muted">课程加载中...</p> : null}
              {!loading && courses.length === 0 ? <p className="muted">暂无课程，请先创建。</p> : null}

              {courses.map((course) => (
                <article className="course-item" key={course.id}>
                  <div className="course-head">
                    <div>
                      <h3>{course.title}</h3>
                      <p className="muted">{course.description || "无简介"}</p>
                      <p className="muted">
                        年级: {course.target_grade || "未设置"} | 章节数: {course.chapter_count}
                      </p>
                    </div>
                    <div className="course-actions">
                      <button type="button" onClick={() => openOutlineModal(course)}>
                        生成大纲
                      </button>
                      <button type="button" onClick={() => togglePublish(course)}>
                        {course.published ? "取消发布" : "发布课程"}
                      </button>
                      <button type="button" onClick={() => removeCourse(course.id)}>
                        删除
                      </button>
                    </div>
                  </div>

                  <div className="chapter-row">
                    <input
                      placeholder="新增章节标题"
                      value={chapterTitleByCourse[course.id] || ""}
                      onChange={(e) =>
                        setChapterTitleByCourse((prev) => ({
                          ...prev,
                          [course.id]: e.target.value
                        }))
                      }
                    />
                    <button type="button" onClick={() => addChapter(course.id)}>
                      添加章节
                    </button>
                  </div>
                </article>
              ))}
            </section>

            {outlineDraft ? (
              <div className="outline-modal-backdrop" role="dialog" aria-modal="true">
                <div className="outline-modal">
                  <h3>AI教学大纲生成</h3>
                  <p className="muted">可先调整课程输入，再生成建议章节。</p>

                  <div className="outline-form-grid">
                    <label>
                      课程标题
                      <input
                        value={outlineDraft.courseTitle}
                        onChange={(e) =>
                          setOutlineDraft((prev) =>
                            prev ? { ...prev, courseTitle: e.target.value } : prev
                          )
                        }
                      />
                    </label>

                    <label>
                      目标年级
                      <input
                        value={outlineDraft.targetGrade}
                        onChange={(e) =>
                          setOutlineDraft((prev) =>
                            prev ? { ...prev, targetGrade: e.target.value } : prev
                          )
                        }
                        placeholder="例如 G7"
                      />
                    </label>

                    <label className="outline-full-row">
                      课程简介
                      <textarea
                        value={outlineDraft.courseDescription}
                        onChange={(e) =>
                          setOutlineDraft((prev) =>
                            prev ? { ...prev, courseDescription: e.target.value } : prev
                          )
                        }
                        rows={3}
                      />
                    </label>

                    <label>
                      章节数量
                      <input
                        type="number"
                        min={3}
                        max={10}
                        value={outlineDraft.chapterCount}
                        onChange={(e) =>
                          setOutlineDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  chapterCount: Math.max(3, Math.min(10, Number(e.target.value) || 5))
                                }
                              : prev
                          )
                        }
                      />
                    </label>
                  </div>

                  <div className="outline-actions">
                    <button type="button" onClick={generateOutline} disabled={generatingOutline || importingOutline}>
                      {generatingOutline ? "生成中..." : "生成大纲"}
                    </button>
                    <button
                      type="button"
                      onClick={importOutline}
                      disabled={outlineItems.length === 0 || generatingOutline || importingOutline}
                    >
                      {importingOutline ? "导入中..." : "导入章节"}
                    </button>
                    <button type="button" className="outline-cancel" onClick={closeOutlineModal}>
                      取消
                    </button>
                  </div>

                  {outlineError ? <p className="error">{outlineError}</p> : null}

                  {outlineItems.length > 0 ? (
                    <ul className="outline-list">
                      {outlineItems.map((item) => (
                        <li className="outline-item" key={`${item.order}-${item.title}`}>
                          <h4>
                            {item.order}. {item.title}
                          </h4>
                          <p>{item.content}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">尚未生成大纲。</p>
                  )}
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </section>
    </main>
  );
}