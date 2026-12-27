import { type CSSProperties } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Zap,
} from "lucide-react";
import { PageHeader } from "../components/AppShell";
import { AuraEmblem } from "../components/AuraEmblem";
import { AchievementIcon } from "../components/Icons";
import { useAuth } from "../context/AuthContext";
import {
  ACHIEVEMENTS,
  formatNumber,
  getArchetype,
  levelStartXp,
} from "../lib/catalog";
import type { AttributeStat } from "../types";

const LEVEL_BANDS = [
  { name: "初行者", en: "NOVICE", min: 1, max: 2, startLevel: 1 },
  { name: "进阶者", en: "ADEPT", min: 3, max: 4, startLevel: 3 },
  { name: "探索者", en: "EXPLORER", min: 5, max: 6, startLevel: 5 },
  { name: "领航者", en: "PATHFINDER", min: 7, max: 9, startLevel: 7 },
  { name: "传光者", en: "LUMINARY", min: 10, max: 99, startLevel: 10 },
];

function polarPoint(cx: number, cy: number, radius: number, index: number, count: number): [number, number] {
  const angle = ((-90 + (360 / count) * index) * Math.PI) / 180;
  return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
}

function RadarChart({ attributes }: { attributes: AttributeStat[] }) {
  const count = attributes.length;
  const cx = 160;
  const cy = 154;
  const radius = 92;
  // Baseline level 1 with zero XP should not look like real growth, so untouched
  // dimensions start at the centre of the radar.
  const values = attributes.map((attr) => (attr.xp > 0 ? attr.level + attr.progress : 0));
  const maxScale = Math.max(3, Math.ceil(Math.max(...values, 1)));
  const rings = [0.25, 0.5, 0.75, 1];

  const ringPoints = (scale: number) =>
    attributes.map((_, index) => polarPoint(cx, cy, radius * scale, index, count).join(",")).join(" ");

  const dataPoints = values.map((value, index) => {
    const scaled = Math.min(1, Math.max(0, value / maxScale));
    return polarPoint(cx, cy, radius * scaled, index, count);
  });
  const dataPolygon = dataPoints.map(([x, y]) => `${x},${y}`).join(" ");

  const labelPositions = attributes.map((_, index) => {
    const [x, y] = polarPoint(cx, cy, radius + 31, index, count);
    const anchor: "end" | "start" | "middle" = x < cx - 12 ? "end" : x > cx + 12 ? "start" : "middle";
    return { x, y, anchor };
  });

  return (
    <div className="radar-wrap">
      <svg className="radar-chart" viewBox="0 0 320 304" role="img" aria-label="五维属性雷达图">
        {rings.map((scale) => (
          <polygon
            key={scale}
            points={ringPoints(scale)}
            fill={scale === 1 ? "rgba(23,24,21,.025)" : "none"}
            stroke="rgba(23,24,21,.11)"
            strokeWidth="1"
            strokeDasharray={scale === 1 ? undefined : "2 5"}
          />
        ))}
        {attributes.map((attr, index) => {
          const [x, y] = polarPoint(cx, cy, radius, index, count);
          return <line key={attr.id} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(23,24,21,.1)" strokeWidth="1" />;
        })}
        <polygon
          points={dataPolygon}
          fill="rgba(34,122,91,.16)"
          stroke="var(--ink)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {dataPoints.map(([x, y], index) => (
          <circle key={attributes[index].id} cx={x} cy={y} r="4.5" fill="#fff" stroke={attributes[index].color} strokeWidth="2.5" />
        ))}
        {attributes.map((attr, index) => {
          const { x, y, anchor } = labelPositions[index];
          const dy = y < cy - 50 ? -4 : y > cy + 55 ? 7 : 0;
          return (
            <text key={attr.id} x={x} y={y + dy} textAnchor={anchor} className="radar-label">
              <tspan x={x} dy="0" className="radar-label__name">{attr.label}</tspan>
              <tspan x={x} dy="16" className="radar-label__level">Lv.{attr.level}</tspan>
            </text>
          );
        })}
      </svg>
      <div className="radar-wrap__note">
        <span className="radar-wrap__dot" aria-hidden="true" /> 图形按当前最高属性自动缩放 · 未点亮维度从圆心起算
      </div>
    </div>
  );
}

export default function GrowthPage() {
  const { state } = useAuth();
  if (!state) return null;
  const { stats, user } = state;
  const archetype = getArchetype(user.archetypeId);
  const { levelInfo, attributes, achievements } = stats;
  const unlockedCount = achievements.filter((item) => item.unlocked).length;
  const roleColor = archetype?.color ?? "#227a5b";
  const currentBandIndex = Math.max(
    0,
    LEVEL_BANDS.findIndex((band) => levelInfo.level >= band.min && levelInfo.level <= band.max),
  );
  const activeAttributeCount = attributes.filter((attr) => attr.xp > 0).length;
  const nextBand = LEVEL_BANDS[currentBandIndex + 1];

  return (
    <div className="page growth-page">
      <PageHeader
        eyebrow="CHARACTER GROWTH"
        title="成长档案"
        subtitle="看看你正在成为谁。每一次打卡，都会悄悄写进这里。"
        actions={
          <Link to="/app/me" className="btn btn--secondary">
            <Sparkles size={16} aria-hidden="true" /> 更换我的角色
          </Link>
        }
      />

      {archetype ? (
        <section
          className="growth-hero on-dark"
          style={{ "--role-color": roleColor } as CSSProperties}
          aria-labelledby="growth-role-title"
        >
          <div className="growth-hero__bg" aria-hidden="true">
            <span className="growth-hero__glow" />
            <span className="growth-hero__ring growth-hero__ring--a" />
            <span className="growth-hero__ring growth-hero__ring--b" />
            <span className="growth-hero__ring growth-hero__ring--c" />
          </div>
          <div className="growth-hero__copy">
            <span className="eyebrow eyebrow--light">YOUR ARCHETYPE · {archetype.en}</span>
            <h2 id="growth-role-title">{archetype.name}</h2>
            <p className="growth-hero__tagline">{archetype.tagline}</p>
            <blockquote>「{archetype.quote}」</blockquote>
            <div className="growth-hero__level">
              <span className="growth-hero__badge">Lv.{levelInfo.level}</span>
              <strong>{levelInfo.title}</strong>
              <span>距离下一级还差 {levelInfo.xpToNext} XP</span>
            </div>
            <div className="growth-hero__bar" aria-hidden="true">
              <span style={{ width: `${Math.round(levelInfo.progress * 100)}%` }} />
            </div>
            <div className="growth-hero__foot">
              <span className="num">
                {formatNumber(levelInfo.xp)} / {formatNumber(levelInfo.nextLevelXp)} XP
              </span>
              <span>
                每一份经验，都来自真实的行动
              </span>
            </div>
          </div>
          <div className="growth-hero__visual">
            <span className="growth-hero__halo" aria-hidden="true" />
            <AuraEmblem
              archetypeId={archetype.id}
              level={levelInfo.level}
              size={302}
              variant="dark"
              showLevel={false}
              className="aura--pulse"
            />
            <div className="growth-hero__float growth-hero__float--top" aria-hidden="true">
              <span className="growth-hero__float-dot" /> {levelInfo.title}
            </div>
            <div className="growth-hero__float growth-hero__float--bottom" aria-hidden="true">
              <small>累计打卡</small>
              <strong className="num">{stats.totalCheckins} 次</strong>
            </div>
          </div>
        </section>
      ) : (
        <section className="growth-hero growth-hero--empty on-dark" aria-labelledby="growth-role-title">
          <span className="growth-hero__empty-icon">
            <Sparkles size={30} />
          </span>
          <h2 id="growth-role-title">先选一个想靠近的角色。</h2>
          <p>你的角色会决定这里的主色调、称号与专属徽章，之后随时可以更换。</p>
          <Link to="/app/me" className="btn btn--lime">
            选择我的角色 <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>
      )}

      <div className="growth-metrics">
        <div className="growth-metric">
          <span className="growth-metric__icon growth-metric__icon--lime">
            <Zap size={19} fill="currentColor" />
          </span>
          <div>
            <span>累计经验</span>
            <strong className="num">{formatNumber(stats.xp)} <small>XP</small></strong>
          </div>
        </div>
        <div className="growth-metric">
          <span className="growth-metric__icon growth-metric__icon--coral">
            <Target size={19} />
          </span>
          <div>
            <span>累计打卡</span>
            <strong className="num">{stats.totalCheckins} <small>次</small></strong>
          </div>
        </div>
        <div className="growth-metric">
          <span className="growth-metric__icon growth-metric__icon--blue">
            <Star size={19} />
          </span>
          <div>
            <span>已点亮徽章</span>
            <strong className="num">{unlockedCount} <small>/ {achievements.length}</small></strong>
          </div>
        </div>
        <div className="growth-metric">
          <span className="growth-metric__icon growth-metric__icon--amber">
            <ShieldCheck size={19} />
          </span>
          <div>
            <span>最长连续</span>
            <strong className="num">{stats.bestStreak} <small>天</small></strong>
          </div>
        </div>
      </div>

      <section className="dash-card growth-levels" aria-labelledby="growth-levels-title">
        <div className="dash-card__head growth-levels__head">
          <div>
            <span className="eyebrow">LEVEL PATH · 等级之路</span>
            <h2 id="growth-levels-title">每一级，都是一个更笃定的自己。</h2>
          </div>
          <span className="pill pill--soft">
            {nextBand ? `下一站 · ${nextBand.name}` : "已抵达最高称号"}
          </span>
        </div>
        <div className="level-bands">
          {LEVEL_BANDS.map((band, index) => {
            const active = index === currentBandIndex;
            const done = index < currentBandIndex;
            return (
              <div key={band.name} className={`level-band ${active ? "is-current" : ""} ${done ? "is-done" : ""}`}>
                <div className="level-band__rail" aria-hidden="true">
                  <span className="level-band__dot">{done ? <Check size={13} strokeWidth={3} /> : index + 1}</span>
                  {index < LEVEL_BANDS.length - 1 ? <span className="level-band__line" /> : null}
                </div>
                <span className="level-band__en">{band.en}</span>
                <h3>{band.name}</h3>
                <p className="level-band__range">Lv.{band.min}{band.max < 90 ? ` – ${band.max}` : "+"}</p>
                <span className="level-band__xp num">{formatNumber(levelStartXp(band.startLevel))} XP 起</span>
                {active ? <span className="level-band__tag">你在这里</span> : null}
              </div>
            );
          })}
        </div>
      </section>

      <div className="growth-two-col">
        <section className="dash-card growth-attributes" aria-labelledby="growth-attributes-title">
          <div className="dash-card__head">
            <div>
              <span className="eyebrow">FIVE DIMENSIONS · 五维能量</span>
              <h2 id="growth-attributes-title">你正在长出怎样的力量。</h2>
            </div>
            <span className="pill pill--soft">{activeAttributeCount} / 5 已点亮</span>
          </div>
          <div className="growth-attributes__layout">
            <RadarChart attributes={attributes} />
            <ul className="attribute-list">
              {attributes.map((attr) => (
                <li key={attr.id} className="attribute-row">
                  <div className="attribute-row__head">
                    <span className="attribute-row__name">
                      <i style={{ background: attr.color }} aria-hidden="true" />
                      <strong>{attr.label}</strong>
                      <small>{attr.en}</small>
                    </span>
                    <span className="attribute-row__level">Lv.{attr.level}</span>
                  </div>
                  <div className="attribute-row__bar" aria-hidden="true">
                    <span style={{ width: `${Math.round(attr.progress * 100)}%`, background: attr.color }} />
                  </div>
                  <div className="attribute-row__foot">
                    <span>累计 {attr.xp} XP</span>
                    <span>距离 Lv.{attr.level + 1} 还差 {attr.xpToNext} XP</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <p className="growth-attributes__note">
            <Sparkles size={14} aria-hidden="true" />
            健身积累体魄、学习积累智识、自律积累专注、创造积累灵感、生活积累心境。每 80 XP 提升 1 级。
          </p>
        </section>
      </div>

      <section className="growth-achievements" aria-labelledby="growth-achievements-title">
        <div className="growth-section-head">
          <div>
            <span className="eyebrow">MILESTONES · 徽章与里程碑</span>
            <h2 id="growth-achievements-title">把走过的路，别在胸前。</h2>
            <p>这些徽章不会额外增加 XP，它们只是安静地记得：你曾经做到过。</p>
          </div>
          <div className="growth-section-head__count">
            <strong className="num">{unlockedCount}</strong>
            <span>/ {ACHIEVEMENTS.length} 已点亮</span>
          </div>
        </div>
        <div className="achievement-grid">
          {achievements.map((achievement) => {
            const pct = Math.min(100, Math.round((achievement.progress / achievement.target) * 100));
            const remaining = Math.max(0, achievement.target - achievement.progress);
            return (
              <article
                key={achievement.id}
                className={`achievement-card tier--${achievement.tier} ${achievement.unlocked ? "is-unlocked" : "is-locked"}`}
              >
                <span className="achievement-card__icon">
                  <AchievementIcon icon={achievement.icon} size={24} strokeWidth={1.8} />
                  {!achievement.unlocked ? (
                    <span className="achievement-card__lock" aria-hidden="true">
                      <LockKeyhole size={10} />
                    </span>
                  ) : null}
                </span>
                <div className="achievement-card__copy">
                  <div className="achievement-card__title">
                    <h3>{achievement.name}</h3>
                    {achievement.unlocked ? (
                      <span className="achievement-card__unlocked">
                        <Check size={12} strokeWidth={3} aria-hidden="true" /> 已点亮
                      </span>
                    ) : (
                      <span className="achievement-card__progress num">
                        {achievement.progress} / {achievement.target}
                      </span>
                    )}
                  </div>
                  <p>{achievement.description}</p>
                  <div className="achievement-card__bar" aria-hidden="true">
                    <span style={{ width: `${achievement.unlocked ? 100 : pct}%` }} />
                  </div>
                  <span className="achievement-card__hint">
                    {achievement.unlocked ? "这份坚持，已经属于你。" : `还差 ${remaining} 即可点亮`}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="growth-footnote on-dark">
        <div>
          <span className="eyebrow eyebrow--light">A QUIET REMINDER</span>
          <p>“不必突然变成另一个人。<br />只要每天，都向想成为的自己，靠近一点点。”</p>
        </div>
        <Link to="/app" className="btn btn--lime">
          回到今日仪式 <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
