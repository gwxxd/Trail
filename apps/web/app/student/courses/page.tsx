"use client";

import { useEffect, useMemo, useState } from "react";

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

type Chapter = {
  id: string;
  title: string;
  content: string;
  order: number;
};

type PracticeSubmission = {
  id: string;
  course_id: string;
  student_email: string;
  answers_count: number;
  correct_count: number;
  score: number;
  submitted_at: string;
};

type AIAnswer = {
  answer: string;
  referenced_chapters: string[];
};

export default function StudentCoursesPage() {
  const [token, setToken] = useState<string>("");
  const [user, setUser] = useState<MeResponse | null>(null);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [submissions, setSubmissions] = useState<PracticeSubmission[]>([]);
  const [answersCount, setAnswersCount] = useState(10);
  const [correctCount, setCorrectCount] = useState(8);
  const [question, setQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState<AIAnswer | null>(null);
  const [asking, setAsking] = useState(false);

  const canLearn = useMemo(() => !!user && ["student", "teacher", "admin"].includes(user.role), [user]);

  useEffect(() => {
    const savedToken = localStorage.getItem("edumind_token") || "";
    setToken(savedToken);
    if (!savedToken) {
      setError("未检测到登录信息，请先登录。");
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
      .then((data) => setUser(data))
      .catch((err) => setError(err instanceof Error ? err.message : "用户信息加载失败"));
  }, []);

  useEffect(() => {
    if (!token || !canLearn) return;
    void loadCourses(token);
  }, [token, canLearn]);

  async function loadCourses(authToken: string) {
    setLoadingCourses(true);
    setError(null);
    try {
      const res = await fetch("/backend/api/v1/courses", {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (!res.ok) throw new Error("课程列表加载失败");
      const data = (await res.json()) as CourseItem[];
      const publishedCourses = data.filter((item) => item.published);
      setCourses(publishedCourses);
      if (publishedCourses.length > 0) {
        const initialId = publishedCourses[0].id;
        setSelectedCourseId(initialId);
        await loadChapters(authToken, initialId);
        await loadSubmissions(authToken, initialId);
      } else {
        setSelectedCourseId("");
        setChapters([]);
        setSubmissions([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "课程加载失败");
    } finally {
      setLoadingCourses(false);
    }
  }

  async function loadChapters(authToken: string, courseId: string) {
    setLoadingChapters(true);
    try {
      const res = await fetch(`/backend/api/v1/courses/${courseId}/chapters`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (!res.ok) throw new Error("章节加载失败");
      setChapters((await res.json()) as Chapter[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "章节加载失败");
    } finally {
      setLoadingChapters(false);
    }
  }

  async function onSelectCourse(courseId: string) {
    if (!token) return;
    setSelectedCourseId(courseId);
    await loadChapters(token, courseId);
    await loadSubmissions(token, courseId);
  }

  async function loadSubmissions(authToken: string, courseId: string) {
    setLoadingHistory(true);
    try {
      const res = await fetch(`/backend/api/v1/me/practice-submissions?course_id=${courseId}`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (!res.ok) throw new Error("练习记录加载失败");
      setSubmissions((await res.json()) as PracticeSubmission[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "练习记录加载失败");
    } finally {
      setLoadingHistory(false);
    }
  }

  async function submitPractice() {
    if (!token || !selectedCourseId) return;
    setError(null);

    const res = await fetch(`/backend/api/v1/courses/${selectedCourseId}/practice-submissions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ answers_count: answersCount, correct_count: correctCount })
    });

    if (!res.ok) {
      setError("提交练习失败，请检查题数与正确数");
      return;
    }

    await loadSubmissions(token, selectedCourseId);
  }

  async function askQuestion() {
    if (!token || !selectedCourseId || !question.trim()) return;
    setAsking(true);
    setError(null);

    try {
      const res = await fetch("/backend/api/v1/ai/qa", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          course_id: selectedCourseId,
          question: question.trim()
        })
      });

      if (!res.ok) {
        throw new Error("AI问答请求失败");
      }

      setAiAnswer((await res.json()) as AIAnswer);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI问答请求失败");
    } finally {
      setAsking(false);
    }
  }

  return (
    <main className="container">
      <section className="student-shell">
        <h1>学生端课程学习</h1>
        <p className="muted">当前页面仅展示已发布课程与章节内容。</p>

        {error ? <p className="error">{error}</p> : null}

        {!user ? <p className="muted">正在加载用户信息...</p> : null}
        {user && !canLearn ? <p className="error">当前账号无法访问学习页。</p> : null}

        {canLearn ? (
          <div className="student-layout">
            <aside className="student-panel">
              <h2>可学习课程</h2>
              {loadingCourses ? <p className="muted">课程加载中...</p> : null}
              {!loadingCourses && courses.length === 0 ? <p className="muted">暂无已发布课程。</p> : null}

              <div className="student-course-list">
                {courses.map((course) => (
                  <button
                    key={course.id}
                    type="button"
                    className={course.id === selectedCourseId ? "course-chip active" : "course-chip"}
                    onClick={() => onSelectCourse(course.id)}
                  >
                    <strong>{course.title}</strong>
                    <span>章节: {course.chapter_count}</span>
                  </button>
                ))}
              </div>
            </aside>

            <section className="student-panel">
              <h2>章节内容</h2>
              {loadingChapters ? <p className="muted">章节加载中...</p> : null}
              {!loadingChapters && selectedCourseId && chapters.length === 0 ? (
                <p className="muted">该课程暂无章节。</p>
              ) : null}
              {!selectedCourseId ? <p className="muted">请选择一门课程开始学习。</p> : null}

              <div className="chapter-list">
                {chapters.map((chapter) => (
                  <article key={chapter.id} className="chapter-card">
                    <h3>
                      第 {chapter.order} 节：{chapter.title}
                    </h3>
                    <p>{chapter.content || "暂无章节内容"}</p>
                  </article>
                ))}
              </div>

              {selectedCourseId ? (
                <div className="practice-box">
                  <h3>练习提交</h3>
                  <div className="practice-form-row">
                    <label>
                      总题数
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={answersCount}
                        onChange={(e) => setAnswersCount(Number(e.target.value))}
                      />
                    </label>
                    <label>
                      正确数
                      <input
                        type="number"
                        min={0}
                        max={answersCount}
                        value={correctCount}
                        onChange={(e) => setCorrectCount(Number(e.target.value))}
                      />
                    </label>
                    <button type="button" onClick={submitPractice}>
                      提交本次练习
                    </button>
                  </div>

                  <h3>我的练习记录</h3>
                  {loadingHistory ? <p className="muted">练习记录加载中...</p> : null}
                  {!loadingHistory && submissions.length === 0 ? <p className="muted">暂无提交记录。</p> : null}
                  <ul className="history-list">
                    {submissions.map((item) => (
                      <li key={item.id}>
                        得分 {item.score}%（{item.correct_count}/{item.answers_count}）
                      </li>
                    ))}
                  </ul>

                  <h3>AI课程问答</h3>
                  <div className="qa-box">
                    <textarea
                      rows={3}
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="例如：这一课程最核心的知识点是什么？"
                    />
                    <button type="button" onClick={askQuestion} disabled={asking || !question.trim()}>
                      {asking ? "回答中..." : "向AI提问"}
                    </button>
                  </div>

                  {aiAnswer ? (
                    <div className="qa-result">
                      <p>{aiAnswer.answer}</p>
                      {aiAnswer.referenced_chapters.length > 0 ? (
                        <p className="muted">参考章节：{aiAnswer.referenced_chapters.join("、")}</p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          </div>
        ) : null}
      </section>
    </main>
  );
}