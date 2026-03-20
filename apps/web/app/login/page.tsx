"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type LoginResult = {
  access_token: string;
  role: "teacher" | "student" | "admin";
};

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("teacher@edumind.local");
  const [password, setPassword] = useState("teacher123");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/backend/api/v1/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email, password })
      });

      if (!response.ok) {
        throw new Error("登录失败，请检查账号密码");
      }

      const data: LoginResult = await response.json();
      localStorage.setItem("edumind_token", data.access_token);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="container">
      <section className="auth-card">
        <h1>登录 EduMind AI</h1>
        <p className="muted">使用演示账号验证登录与RBAC流程。</p>

        <form onSubmit={onSubmit} className="auth-form">
          <label>
            邮箱
            <input value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>

          <label>
            密码
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <button type="submit" disabled={loading}>
            {loading ? "登录中..." : "登录"}
          </button>
        </form>

        {error ? <p className="error">{error}</p> : null}

        <div className="hint">
          <p>教师: teacher@edumind.local / teacher123</p>
          <p>学生: student@edumind.local / student123</p>
          <p>管理员: admin@edumind.local / admin123</p>
        </div>
      </section>
    </main>
  );
}
