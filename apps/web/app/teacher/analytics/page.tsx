"use client";

import { useEffect, useState } from "react";

type Overview = {
  total_courses: number;
  published_courses: number;
  total_submissions: number;
  unique_students: number;
  average_score: number;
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

type Submission = {
  id: string;
  course_id: string;
  student_email: string;
  answers_count: number;
  correct_count: number;
  score: number;
  submitted_at: string;
};

export default function TeacherAnalyticsPage() {
  const [token, setToken] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = localStorage.getItem("edumind_token") || "";
    setToken(t);
    if (!t) {
      setError("未登录，请先登录");
      return;
    }
    void loadOverview(t);
    void loadCourses(t);
  }, []);

  async function loadOverview(authToken: string) {
    const res = await fetch("/backend/api/v1/analytics/teacher/overview", {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    if (!res.ok) {
      setError("统计信息加载失败，需教师或管理员权限");
      return;
    }
    setOverview((await res.json()) as Overview);
  }

  async function loadCourses(authToken: string) {
    const res = await fetch("/backend/api/v1/courses", {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    if (!res.ok) return;
    const rows = (await res.json()) as CourseItem[];
    setCourses(rows);
    if (rows.length > 0) {
      const id = rows[0].id;
      setSelectedCourseId(id);
      await loadCourseSubmissions(authToken, id);
    }
  }

  async function loadCourseSubmissions(authToken: string, courseId: string) {
    const res = await fetch(`/backend/api/v1/courses/${courseId}/practice-submissions`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    if (!res.ok) {
      setSubmissions([]);
      return;
    }
    setSubmissions((await res.json()) as Submission[]);
  }

  async function onSelectCourse(courseId: string) {
    setSelectedCourseId(courseId);
    if (!token) return;
    await loadCourseSubmissions(token, courseId);
  }

  return (
    <main className="container">
      <section className="student-shell">
        <h1>教师看板（初版）</h1>
        {error ? <p className="error">{error}</p> : null}

        <div className="analytics-grid">
          <div className="analytics-card">
            <h3>课程总数</h3>
            <p>{overview?.total_courses ?? 0}</p>
          </div>
          <div className="analytics-card">
            <h3>已发布课程</h3>
            <p>{overview?.published_courses ?? 0}</p>
          </div>
          <div className="analytics-card">
            <h3>练习提交总数</h3>
            <p>{overview?.total_submissions ?? 0}</p>
          </div>
          <div className="analytics-card">
            <h3>参与学生数</h3>
            <p>{overview?.unique_students ?? 0}</p>
          </div>
          <div className="analytics-card">
            <h3>平均得分</h3>
            <p>{overview?.average_score ?? 0}%</p>
          </div>
        </div>

        <section className="student-panel">
          <h2>课程练习记录</h2>
          <div className="student-course-list">
            {courses.map((course) => (
              <button
                key={course.id}
                type="button"
                className={course.id === selectedCourseId ? "course-chip active" : "course-chip"}
                onClick={() => onSelectCourse(course.id)}
              >
                <strong>{course.title}</strong>
                <span>章节 {course.chapter_count}</span>
              </button>
            ))}
          </div>

          <ul className="history-list">
            {submissions.map((item) => (
              <li key={item.id}>
                {item.student_email} → {item.score}% ({item.correct_count}/{item.answers_count})
              </li>
            ))}
          </ul>
        </section>
      </section>
    </main>
  );
}
