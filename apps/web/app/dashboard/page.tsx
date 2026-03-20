"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type MeResponse = {
  email: string;
  name: string;
  role: "teacher" | "student" | "admin";
};

export default function DashboardPage() {
  const [user, setUser] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("edumind_token");
    if (!token) {
      setError("未登录，请先登录");
      return;
    }

    fetch("/backend/api/v1/auth/me", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error("登录状态失效，请重新登录");
        }
        return res.json() as Promise<MeResponse>;
      })
      .then((data) => setUser(data))
      .catch((err) => setError(err instanceof Error ? err.message : "加载失败"));
  }, []);

  const roleText = useMemo(() => {
    if (!user) return "";
    if (user.role === "teacher") return "教师";
    if (user.role === "student") return "学生";
    return "管理员";
  }, [user]);

  return (
    <main className="container">
      <section className="auth-card">
        <h1>RBAC 仪表页</h1>
        {error ? <p className="error">{error}</p> : null}

        {user ? (
          <>
            <p>当前用户: {user.name}</p>
            <p>邮箱: {user.email}</p>
            <p>角色: {roleText}</p>

            {user.role === "teacher" || user.role === "admin" ? (
              <p>
                <Link href="/teacher/courses">进入教师端课程管理</Link>
              </p>
            ) : null}

            {user.role === "teacher" || user.role === "admin" ? (
              <p>
                <Link href="/teacher/analytics">进入教师看板</Link>
              </p>
            ) : null}

            <p>
              <Link href="/student/courses">进入学生端学习页</Link>
            </p>

            <h2>角色权限说明</h2>
            <ul>
              <li>教师：可访问教师资源、学生资源。</li>
              <li>学生：仅可访问学生资源。</li>
              <li>管理员：可访问所有资源。</li>
            </ul>
          </>
        ) : (
          <p className="muted">正在加载用户信息...</p>
        )}

        <Link href="/login" className="link-btn">
          返回登录
        </Link>
      </section>
    </main>
  );
}
