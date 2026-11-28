import { X } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getBookContent, getBookMeta, MAIN_BOOK_ID } from '../game/contentStore';
import { useGame } from '../game/GameContext';
import { corpusVocab } from '../game/progress';

const COVERS: Record<string, string> = {
  'a-decade-apart': '/assets/cover-a-decade-apart.jpg',
  'baker-street': '/assets/cover-baker-street.jpg',
};

const HOW_TO_READ: Record<string, string[]> = {
  'a-decade-apart': [
    '一条故事线从头讲到尾，按顺序读，跳着读会看不懂前因后果。',
    '每一幕你就是主角本人，从几个选项里挑出该说的那句话。',
    '选错的句子会进复习队列，过些天用闪回的形式再考你一次。',
    '任何单词点一下可以查中文释义、听发音，查过的词也进复习队列。',
  ],
  'baker-street': [
    '一章一个独立案子，从哪一章读起都行，隔多久回来都接得上。',
    '你扮演华生医生。福尔摩斯负责推理，你负责追问和反应。',
    '选错的句子会进复习队列，过些天用闪回的形式再考你一次。',
    '任何单词点一下可以查中文释义、听发音，查过的词也进复习队列。',
  ],
};

const WHY: Record<string, string> = {
  'a-decade-apart':
    '从落地机场的第一句对话开始，一路租房、找工作、认识邻居、过节。你在故事里练的每一句，都是真到了国外要说的话。',
  'baker-street':
    '柯南道尔的原著故事，用今天的英语重写。读的时候你不只在学英语，也在读一部人人都听说过、却很少有人真读完原文的经典。',
};

export function BookDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { state, currentBookId, changeBook, jumpToScene } = useGame();

  const bookId = id || MAIN_BOOK_ID;
  const meta = getBookMeta(bookId);
  const content = getBookContent(bookId);

  const wordForms = useMemo(() => corpusVocab(content).size, [content]);
  const lessons = content.scenes.length;
  const minutes = lessons * 4;
  const duration = minutes >= 120 ? `${Math.round(minutes / 60)} 小时` : `${minutes} 分钟`;

  const saved = state?.books?.[bookId];
  const isCurrent = bookId === currentBookId;
  const started = isCurrent || saved !== undefined;
  const at = isCurrent ? (state?.sceneIndex ?? 0) : (saved?.sceneIndex ?? 0);

  const start = () => {
    if (!isCurrent) changeBook(bookId);
    navigate('/game', { replace: true });
  };

  const startAt = (startScene: number) => {
    if (!isCurrent) {
      changeBook(bookId);
      setTimeout(() => jumpToScene(startScene), 0);
    } else {
      jumpToScene(startScene);
    }
    navigate('/game', { replace: true });
  };

  return (
    <div className="page-wrap stack-md">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <button type="button" className="btn-ghost" aria-label="返回" onClick={() => navigate(-1)}>
          <X size={22} />
        </button>
      </div>

      <div className="hero-top">
        {COVERS[bookId] ? <img src={COVERS[bookId]} alt={meta.title} className="hero-cover" /> : <div className="hero-cover">{meta.emoji}</div>}
        <div className="stack-sm" style={{ flex: 1, justifyContent: 'center', gap: 4 }}>
          <div className="shelf-tag">{meta.tag}</div>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{meta.title}</div>
          <div className="muted" style={{ fontWeight: 600 }}>
            {meta.titleEn}
          </div>
          {meta.basedOn ? <div className="muted">{meta.basedOn}</div> : null}
        </div>
      </div>

      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65 }}>{meta.blurb}</p>

      <div className="stat-grid-3" style={{ marginTop: 0 }}>
        <div className="stat-tile">
          <span className="stat-tile-val">{lessons}</span>
          <span className="stat-tile-lbl">课</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-val">{meta.minLevel}</span>
          <span className="stat-tile-lbl">起步难度</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-val">{wordForms}</span>
          <span className="stat-tile-lbl">会读到的词</span>
        </div>
      </div>
      <div className="muted">每课四五分钟，全部读完大约 {duration}。难度标签只是建议，任何时候都能开。</div>

      <h3 className="section-heading" style={{ marginBottom: 0 }}>
        为什么读这本
      </h3>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65 }}>{WHY[bookId] ?? meta.blurb}</p>

      <h3 className="section-heading" style={{ marginBottom: 0 }}>
        怎么读
      </h3>
      <div className="stack-sm">
        {(HOW_TO_READ[bookId] ?? []).map((line, i) => (
          <div key={line} className="inline-row" style={{ alignItems: 'flex-start' }}>
            <span className="pill pill--accent" style={{ flexShrink: 0 }}>
              {i + 1}
            </span>
            <span style={{ fontSize: 14, lineHeight: 1.6 }}>{line}</span>
          </div>
        ))}
      </div>

      <h3 className="section-heading" style={{ marginBottom: 0 }}>
        能学到什么程度
      </h3>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65 }}>
        词汇量是全部书合起来算的，一个词不管在哪本书读到都只算一次，换书不会倒退。读完这本你会接触到约 {wordForms}{' '}
        个不同词形。真正算「掌握」的门槛更严：这个词要出现过五次以上，而且你在闪回里答对过。数字宁可小，也不虚报。
      </p>

      {!meta.serial && meta.chapterList.length > 0 ? (
        <div className="stack-sm">
          <h3 className="section-heading" style={{ marginBottom: 0 }}>
            目录
          </h3>
          <div className="muted">点任意一章从那里读起，已经学过的词和复习记录都会保留。</div>
          {meta.chapterList.map((ch) => {
            const reading = started && at >= ch.startScene && at < ch.startScene + ch.sceneCount;
            const done = started && at >= ch.startScene + ch.sceneCount;
            return (
              <button
                key={ch.index}
                type="button"
                className={`entry-card ${reading ? 'entry-card--accent' : ''}`}
                onClick={() => startAt(ch.startScene)}
              >
                <span className={`pill ${reading ? 'pill--accent' : ''}`}>{ch.index}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 800 }}>{ch.title}</div>
                  {ch.subtitle ? <div className="muted">{ch.subtitle}</div> : null}
                </div>
                <span className="muted">{reading ? '在读' : done ? '已读' : `${ch.sceneCount} 幕`}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <button type="button" className="btn-primary" onClick={start} style={{ marginTop: 8 }}>
        {started ? `继续读《${meta.title}》` : `开始读《${meta.title}》`}
      </button>
    </div>
  );
}
