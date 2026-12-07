import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { openExternalUrl } from '../bridge/native';

const EMAIL = 'hello@joshlabs.app';

export function AboutPage() {
  const navigate = useNavigate();
  return (
    <div className="page-wrap stack-md">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <button type="button" className="btn-ghost" onClick={() => navigate(-1)}>
          <ArrowLeft size={18} /> 返回
        </button>
      </div>

      <div>
        <div className="inline-row" style={{ gap: 14, alignItems: 'center' }}>
          <img
            src="/assets/icon-192.png"
            alt="游戏化学英语"
            style={{ width: 56, height: 56, borderRadius: 14, flexShrink: 0 }}
          />
          <div>
            <div className="shelf-tag" style={{ letterSpacing: 2, marginBottom: 4 }}>
              为什么做这个 APP
            </div>
            <h1 className="page-title" style={{ fontSize: 32 }}>
              游戏化学英语
            </h1>
          </div>
        </div>
        <div style={{ fontSize: 17, fontWeight: 600, color: 'var(--accent)', marginTop: 10 }}>
          像玩故事游戏一样，自然学会英语。
        </div>
      </div>

      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.75 }}>
        大多数英语学习 App，本质上都是把「题目」换了个壳。你刷完一本单词书、跑完一个月
        Duolingo，能答对某些填空，但开不了口——因为大脑里存的是一张张孤立的词汇卡片，而不是活在情境里的语言。
      </p>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.75 }}>
        真正习得一门语言的人，往往不是「学」来的：是沉浸进去的。移民家庭的孩子、追美剧追到停不下来的人，他们的英语，是从故事里读出来的。
      </p>

      <div className="entry-card entry-card--accent stack-sm" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
        <div className="shelf-tag">我们只有一条设计规则</div>
        <div style={{ fontSize: 18, fontWeight: 800 }}>读完一课，你想不想读下一课。</div>
        <div className="muted">词汇量、语法覆盖、CEFR 进度，都是追故事的副产品，不是课程存在的理由。</div>
      </div>

      <h2 className="section-heading" style={{ marginBottom: 0 }}>
        我们承诺做到的三件事
      </h2>

      <div className="stack-sm">
        <div className="card stack-sm" style={{ gap: 4 }}>
          <div style={{ fontSize: 22 }}>📖</div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>不让你背单词</div>
          <div className="muted">
            你在故事里已经见过它五次了。用不同的说法、不同的人、不同的场合，它会在你来不及「背」它之前变成直觉。
          </div>
        </div>
        <div className="card stack-sm" style={{ gap: 4 }}>
          <div style={{ fontSize: 22 }}>📊</div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>不计虚假进度</div>
          <div className="muted">
            只统计你真的会用的词，不统计你见过但其实不知道的词。进度条诚实，才是让你有信心继续读下去的理由。
          </div>
        </div>
        <div className="card stack-sm" style={{ gap: 4 }}>
          <div style={{ fontSize: 22 }}>🔄</div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>不要你自己复习</div>
          <div className="muted">
            答错的知识点会被悄悄记下来，几课后换个方式再考你——不用你自己管，故事替你安排好。
          </div>
        </div>
      </div>

      <h2 className="section-heading" style={{ marginBottom: 0 }}>
        关于我们
      </h2>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.75 }}>
        我是 Josh，这个 App 的独立开发者。免费使用，如果你读完觉得有用——或者有什么问题——欢迎发邮件给我。
      </p>
      <button
        type="button"
        style={{ textAlign: 'left', color: 'var(--accent)', fontWeight: 700, textDecoration: 'underline' }}
        onClick={() => openExternalUrl(`mailto:${EMAIL}`)}
      >
        {EMAIL}
      </button>
    </div>
  );
}
