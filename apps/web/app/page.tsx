import Link from 'next/link';

const features = [
  {
    title: '教师端建课',
    description: '支持课程创建、章节编辑和AI生成大纲。'
  },
  {
    title: '学生端学习',
    description: '支持课程学习、练习提交和AI答疑。'
  },
  {
    title: '学情看板',
    description: '展示进度、完成率和活跃度核心指标。'
  }
];

export default function HomePage() {
  return (
    <main className="container">
      <section className="hero">
        <p className="badge">MVP Sprint</p>
        <h1>EduMind AI</h1>
        <p className="subtitle">学校小组项目 6 周短周期实现基线</p>
      </section>

      <section className="grid">
        {features.map((item) => (
          <article key={item.title} className="card">
            <h2>{item.title}</h2>
            <p>{item.description}</p>
          </article>
        ))}
      </section>

      <section className="next-steps">
        <h2>下一步</h2>
        <ol>
          <li>接入登录与角色权限。</li>
          <li>打通课程创建与学习数据回流。</li>
          <li>接入后端AI问答接口。</li>
        </ol>
        <div style={{ marginTop: 12 }}>
          <Link href="/login">进入登录页</Link>
        </div>
      </section>
    </main>
  );
}
