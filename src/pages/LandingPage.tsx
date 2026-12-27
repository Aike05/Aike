import { useEffect, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CircleCheck,
  Clock,
  Compass,
  Flame,
  LayoutGrid,
  Leaf,
  Menu,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Logo, LogoMark } from "../components/Logo";
import { DemoButton } from "../components/DemoButton";
import { AuraEmblem } from "../components/AuraEmblem";
import { AuraIcon, DomainIcon } from "../components/Icons";
import { ARCHETYPES, getArchetype, getDomain, templatesForArchetype } from "../lib/catalog";
import { formatMonthDay, todayString, weekdayLabel } from "../lib/date";

const NAV_LINKS = [
  { href: "#why", label: "为什么是 Aike" },
  { href: "#system", label: "成长系统" },
  { href: "#roles", label: "角色图谱" },
  { href: "#rhythm", label: "每日节奏" },
  { href: "#devices", label: "全端体验" },
];

const FAQ_ITEMS = [
  {
    q: "Aike 是什么？",
    a: "一套把目标变成日常的角色养成系统。你可以为健身、学习、自律、创造或生活方式制定计划，通过每天打卡积累 XP，让角色升级，也让改变真正发生。",
  },
  {
    q: "它和普通的待办清单、习惯打卡 App 有什么不同？",
    a: "待办清单关心「做完没有」，Aike 更关心「你正在成为谁」。每一次打卡都会变成角色经验、五维属性和成长记录；计划只是路径，角色养成才是核心。",
  },
  {
    q: "计划可以随时调整吗？",
    a: "可以。你可以随时修改任务、练习日与周期，也可以暂停、恢复或归档计划。已经完成的打卡会留下，调整后按新节奏继续。",
  },
  {
    q: "打卡会不会很难坚持？",
    a: "我们把开始的门槛降到足够低：一次只专注一件事，像多邻国一样完成一项再进入下一项，即时看到 XP 和连续天数。也可以从每天 5 分钟的小计划起步。",
  },
  {
    q: "在手机和电脑上都能用吗？需要下载吗？",
    a: "不用下载。Aike 是一个响应式网页应用，兼容 iOS、Android、HarmonyOS、Windows 与 macOS 的现代浏览器。你也可以把它安装到桌面或主屏幕，用起来和原生应用一样顺手。",
  },
  {
    q: "现在需要付费吗？数据安全吗？",
    a: "当前版本可免费使用全部功能，没有隐藏付费项。你的计划与打卡数据只和你的账号关联，密码使用 scrypt 加盐哈希保存。",
  },
];

const SYSTEM_STEPS: Array<{
  no: string;
  title: string;
  desc: string;
  accent: string;
  icon: LucideIcon;
  hint: string;
}> = [
  {
    no: "01",
    title: "选一个想靠近的角色",
    desc: "破晓行者、星图学者、静水流深……从五种原型里，选一个此刻最想成为的自己。",
    accent: "coral",
    icon: Compass,
    hint: "五种角色原型",
  },
  {
    no: "02",
    title: "定一份做得到的计划",
    desc: "从模板出发，或亲手制定任务、练习日与周期。小一点没关系，重要的是适合你。",
    accent: "cobalt",
    icon: LayoutGrid,
    hint: "十二个灵感模板",
  },
  {
    no: "03",
    title: "每天，完成一点点",
    desc: "像多邻国一样逐项完成今日仪式。每一下打卡，都会换成角色经验与连续天数。",
    accent: "moss",
    icon: CircleCheck,
    hint: "沉浸式逐项打卡",
  },
  {
    no: "04",
    title: "看着自己，慢慢升级",
    desc: "五维属性、成长日历与十枚徽章，把看不见的努力，变成一条清晰可见的成长轨迹。",
    accent: "iris",
    icon: Sparkles,
    hint: "看得见的角色成长",
  },
];

const DEMO_STEPS = [
  {
    title: "无干扰深度学习",
    plan: "深度专注 45 分钟",
    domain: "study",
    accent: "cobalt",
    minutes: 45,
    xp: 20,
    tip: "把手机反面朝上，只留下眼前这一件事。",
  },
  {
    title: "用三句话复盘",
    plan: "深度专注 45 分钟",
    domain: "study",
    accent: "cobalt",
    minutes: 10,
    xp: 10,
    tip: "今天学到了什么？哪里还可以更好？明天先做什么？",
  },
  {
    title: "写下今日小确幸",
    plan: "慢晚仪式",
    domain: "lifestyle",
    accent: "amber",
    minutes: 10,
    xp: 10,
    tip: "记下一件今天让你嘴角上扬的小事，再小也算数。",
  },
];

function HeroPreview({ today }: { today: string }) {
  const bars = [42, 68, 36, 86, 58, 76, 30];
  return (
    <div className="app-window hero-app" aria-hidden="true">
      <div className="app-window__chrome">
        <span className="window-dots">
          <i />
          <i />
          <i />
        </span>
        <span className="window-title">Aike · 今日仪式</span>
        <span className="window-date">{formatMonthDay(today)}</span>
      </div>
      <div className="hero-app__body">
        <aside className="hero-app__rail">
          <LogoMark size={28} />
          <div className="hero-app__rail-nav">
            <span className="is-active">
              <Sparkles size={16} />
            </span>
            <span>
              <LayoutGrid size={16} />
            </span>
            <span>
              <Compass size={16} />
            </span>
            <span>
              <TrendingUp size={16} />
            </span>
          </div>
          <span className="hero-app__avatar">夏</span>
        </aside>

        <div className="hero-app__main">
          <div className="hp-heading">
            <div>
              <div className="hp-date">今日仪式 · 周{weekdayLabel(today)}</div>
              <h3>下午好，知夏。</h3>
            </div>
            <span className="hp-streak">
              <Flame size={14} fill="currentColor" /> 12
            </span>
          </div>

          <div className="hp-progress">
            <div className="hp-ring">
              <svg viewBox="0 0 52 52">
                <circle cx="26" cy="26" r="21" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="5" />
                <circle
                  cx="26"
                  cy="26"
                  r="21"
                  fill="none"
                  stroke="#D6F36A"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray="131.95"
                  strokeDashoffset="33"
                  transform="rotate(-90 26 26)"
                />
              </svg>
              <b>75%</b>
            </div>
            <div className="hp-progress__copy">
              <strong>6 / 8 已完成</strong>
              <span>距离今日圆满，只差 2 小步。</span>
            </div>
            <span className="hp-progress__xp">
              <Zap size={12} fill="currentColor" /> +135 XP
            </span>
          </div>

          <div className="hp-group">
            <div className="hp-group__title">
              <span className="hp-domain" data-accent="cobalt">
                <BookOpen size={14} />
              </span>
              <span>深度专注 45 分钟</span>
              <small>1 / 3</small>
            </div>
            <div className="hp-task is-done">
              <span className="hp-check">
                <Check size={12} strokeWidth={3} />
              </span>
              <span className="hp-task__title">写下今日唯一要事</span>
              <span className="hp-task__xp">+10 XP</span>
            </div>
            <div className="hp-task is-done">
              <span className="hp-check">
                <Check size={12} strokeWidth={3} />
              </span>
              <span className="hp-task__title">无干扰深度学习</span>
              <span className="hp-task__xp">+20 XP</span>
            </div>
            <div className="hp-task">
              <span className="hp-check" />
              <span className="hp-task__title">用三句话复盘</span>
              <span className="hp-task__xp">+10 XP</span>
            </div>
          </div>
        </div>

        <aside className="hero-app__aside">
          <div className="hp-card">
            <div className="hp-card__head">
              <span>本周节奏</span>
              <b>260 XP</b>
            </div>
            <div className="hp-bars">
              {bars.map((height, index) => (
                <i
                  key={index}
                  className={index === 4 ? "is-today" : ""}
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>
            <div className="hp-bar-labels">
              <span>一</span>
              <span>二</span>
              <span>三</span>
              <span>四</span>
              <span>五</span>
              <span>六</span>
              <span>日</span>
            </div>
          </div>
          <div className="hp-role" data-accent="cobalt">
            <div className="hp-role__top">
              <AuraEmblem archetypeId="scholar" level={6} size={68} showLevel={false} />
              <div>
                <small>当前角色</small>
                <strong>星图学者</strong>
              </div>
            </div>
            <div className="hp-role__bar">
              <span style={{ width: "72%" }} />
            </div>
            <div className="hp-role__foot">
              <span>Lv.6 探索者</span>
              <span>1,360 XP</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Hero() {
  const today = todayString();
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__ambient" aria-hidden="true">
        <span className="hero__blob hero__blob--a" />
        <span className="hero__blob hero__blob--b" />
      </div>
      <div className="hero__copy">
        <div className="hero__eyebrow">
          <span className="hero__pulse" aria-hidden="true" />
          角色养成式成长系统
          <span className="hero__eyebrow-sep" aria-hidden="true" />
          <span className="hero__eyebrow-tail">YOUR OWN RHYTHM</span>
        </div>
        <h1 id="hero-title" className="hero__title">
          <span className="hero__title-line">把想成为的自己，</span>
          <br />
          <span className="hero__title-accent">过成日常。</span>
        </h1>
        <p className="hero__lead">
          Aike 是一套只属于你的角色养成系统。制定健身、学习与自律计划，每天完成一点，
          让每一次打卡，都变成看得见的成长。
        </p>
        <div className="hero__actions">
          <Link to="/register" className="btn btn--primary btn--lg">
            免费开启我的成长
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
          <a href="#why" className="btn btn--ghost btn--lg hero__learn">
            看看它如何运作
            <ArrowDown size={17} aria-hidden="true" />
          </a>
        </div>
        <div className="hero__meta">
          <span>
            <Check size={14} strokeWidth={2.8} aria-hidden="true" /> 30 秒创建账号
          </span>
          <span>
            <Check size={14} strokeWidth={2.8} aria-hidden="true" /> 无需绑定支付方式
          </span>
          <DemoButton className="hero__demo" label="或先体验演示 →" loadingLabel="正在准备演示…" />
        </div>
      </div>

      <div className="hero__showcase-wrap">
        <div className="hero-showcase on-dark">
          <div className="hero-showcase__arcs" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="hero-showcase__top">
            <span className="hero-showcase__label">
              <span className="hero-showcase__live" aria-hidden="true" /> 产品一瞥
            </span>
            <span className="hero-showcase__date">{formatMonthDay(today)} · 今日</span>
          </div>
          <HeroPreview today={today} />
          <div className="hero-float hero-float--streak" aria-hidden="true">
            <span className="hero-float__icon hero-float__icon--flame">
              <Flame size={20} fill="currentColor" />
            </span>
            <span>
              <small>连续打卡</small>
              <strong>12 天</strong>
            </span>
          </div>
          <div className="hero-float hero-float--xp" aria-hidden="true">
            <span className="hero-float__icon hero-float__icon--lime">
              <Zap size={19} fill="currentColor" />
            </span>
            <span>
              <strong>+20 XP</strong>
              <small>已收入成长档案</small>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function ValueStrip() {
  return (
    <section className="value-strip" aria-label="Aike 成长系统一览">
      <div className="value-strip__inner">
        <p className="value-strip__statement">
          不是又一个待办清单。
          <span>而是一套让你愿意每天回来的成长系统。</span>
        </p>
        <div className="value-strip__stats">
          <div>
            <strong>5</strong>
            <span>种角色原型</span>
          </div>
          <div>
            <strong>12</strong>
            <span>条成长路径</span>
          </div>
          <div>
            <strong>10</strong>
            <span>枚可解锁徽章</span>
          </div>
          <div>
            <strong>∞</strong>
            <span>种成为自己的方式</span>
          </div>
        </div>
      </div>
    </section>
  );
}

const HEAT_LEVELS = Array.from({ length: 7 * 17 }, (_, index) => {
  const week = Math.floor(index / 7);
  const day = index % 7;
  const value = (week * 5 + day * 3 + ((week * day) % 4)) % 8;
  if (value === 0) return 0;
  if (value <= 2) return 1;
  if (value <= 4) return 2;
  if (value <= 6) return 3;
  return 4;
});

function WhySection() {
  return (
    <section className="section why" id="why">
      <div className="section__inner">
        <div className="section-head section-head--center why__head">
          <span className="eyebrow">WHY AIKE</span>
          <h2 className="section-title">
            计划会结束，
            <br />
            成长会留下。
          </h2>
          <p className="section-sub">
            我们不再用「完成了多少」定义你，而是把每一次微小的行动，
            都放进一个会陪你长大的角色里。
          </p>
        </div>

        <div className="bento">
          <article className="bento-card bento-card--character" data-accent="cobalt">
            <div className="bento-card__copy">
              <span className="eyebrow">ROLE, NOT A CHECKLIST</span>
              <h3>养成，而不是完成任务。</h3>
              <p>
                每一次打卡都在为角色积累经验。升级、解锁称号与徽章，
                看见自己一步步变成想要的样子。
              </p>
            </div>
            <div className="b-character">
              <div className="b-character__emblem">
                <AuraEmblem archetypeId="scholar" level={6} size={190} showLevel={false} />
              </div>
              <div className="b-character__info">
                <div className="b-character__name">
                  <div>
                    <span>当前角色</span>
                    <strong>星图学者</strong>
                  </div>
                  <span className="pill pill--dark">Lv.6 探索者</span>
                </div>
                <div className="b-progress" aria-hidden="true">
                  <span style={{ width: "72%" }} />
                </div>
                <div className="b-character__xp">
                  <span>1,360 XP</span>
                  <span>距离 Lv.7 还差 260 XP</span>
                </div>
                <div className="b-character__chips">
                  <span className="b-attr b-attr--mind">智识 Lv.8</span>
                  <span className="b-attr b-attr--body">体魄 Lv.5</span>
                  <span className="b-attr b-attr--spirit">心境 Lv.6</span>
                </div>
              </div>
            </div>
          </article>

          <article className="bento-card bento-card--xp on-dark">
            <div className="bento-card__copy">
              <span className="eyebrow eyebrow--light">EVERY EFFORT COUNTS</span>
              <h3>微小的完成，<br />会被认真记录。</h3>
              <p>每一次打卡都换成 XP。不是冰冷的数字，而是你真实花过的时间与心力。</p>
            </div>
            <div className="b-xp">
              <div className="b-xp__burst" aria-hidden="true">
                <span className="b-xp__ring b-xp__ring--a" />
                <span className="b-xp__ring b-xp__ring--b" />
                <span className="b-xp__ring b-xp__ring--c" />
              </div>
              <div className="b-xp__amount">
                <span>+</span>20<small>XP</small>
              </div>
              <div className="b-xp__caption">
                <span className="b-xp__chip">
                  <Flame size={14} fill="currentColor" /> 连续 12 天
                </span>
                <span>今日 6 / 8 已完成</span>
              </div>
            </div>
          </article>

          <article className="bento-card bento-card--rhythm" data-accent="moss">
            <div className="bento-card__copy">
              <span className="eyebrow">YOUR OWN PACE</span>
              <h3>按你的节奏来。</h3>
              <p>每天、工作日，或一周三次。计划可以随生活调整，重要的是持续回来。</p>
            </div>
            <div className="b-rhythm">
              <div className="b-rhythm__tabs" aria-hidden="true">
                <span className="is-active">工作日</span>
                <span>每天</span>
                <span>一 / 三 / 五</span>
              </div>
              <div className="b-rhythm__week" aria-hidden="true">
                {["一", "二", "三", "四", "五", "六", "日"].map((label, index) => (
                  <div key={label} className="b-rhythm__day">
                    <span className={`b-rhythm__dot ${index < 5 ? "is-done" : "is-rest"}`}>
                      {index < 5 ? <Check size={13} strokeWidth={3} /> : null}
                    </span>
                    <small>{label}</small>
                  </div>
                ))}
              </div>
              <div className="b-rhythm__note">
                <span className="b-rhythm__pulse" aria-hidden="true" />
                今天只和昨天的自己比
              </div>
            </div>
          </article>

          <article className="bento-card bento-card--insight" data-accent="amber">
            <div className="bento-card__copy">
              <span className="eyebrow">GROWTH YOU CAN SEE</span>
              <h3>看得见的积累。</h3>
              <p>打卡日历、五维属性、连续天数与成长足迹，把「我好像有进步」变成确定的答案。</p>
            </div>
            <div className="b-insight">
              <div className="b-insight__panel">
                <div className="b-insight__head">
                  <div>
                    <span>本月节奏</span>
                    <strong>21 天有光</strong>
                  </div>
                  <span className="b-insight__badge">
                    <TrendingUp size={14} /> 比上月 +18%
                  </span>
                </div>
                <div className="b-heatmap" aria-hidden="true">
                  {HEAT_LEVELS.map((level, index) => (
                    <i key={index} data-level={level} />
                  ))}
                </div>
                <div className="b-insight__legend" aria-hidden="true">
                  <span>少</span>
                  <i data-level="0" />
                  <i data-level="1" />
                  <i data-level="2" />
                  <i data-level="3" />
                  <i data-level="4" />
                  <span>多</span>
                </div>
              </div>
              <div className="b-insight__stats">
                <div>
                  <strong>12</strong>
                  <span>连续天数</span>
                </div>
                <div>
                  <strong>38</strong>
                  <span>累计打卡</span>
                </div>
                <div>
                  <strong>5.4h</strong>
                  <span>专注投入</span>
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

function SystemSection() {
  return (
    <section className="section system" id="system">
      <div className="section__inner">
        <div className="section-head system__head">
          <div>
            <span className="eyebrow">HOW IT WORKS</span>
            <h2 className="section-title" style={{ marginTop: 18 }}>
              四步，开启你的角色旅程。
            </h2>
          </div>
          <p className="section-sub">
            不需要脱胎换骨。你只需要选一个想靠近的方向，然后从今天最小的一步开始。
          </p>
        </div>
        <div className="system-steps">
          {SYSTEM_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <article key={step.no} className="system-step" data-accent={step.accent}>
                <div className="system-step__top">
                  <span className="system-step__no">{step.no}</span>
                  <span className="system-step__icon">
                    <Icon size={22} strokeWidth={1.8} />
                  </span>
                </div>
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
                <span className="system-step__hint">{step.hint}</span>
              </article>
            );
          })}
        </div>
        <div className="system__foot">
          <p>
            <Sparkles size={16} aria-hidden="true" /> 没有倒计时焦虑，没有排行榜内卷。这里只记录你与自己的约定。
          </p>
          <Link to="/register" className="text-link">
            现在，写下第一章 <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}

function RolesSection() {
  const [roleId, setRoleId] = useState(ARCHETYPES[0].id);
  const selected = getArchetype(roleId) ?? ARCHETYPES[0];
  const domain = getDomain(selected.domainId);
  const plans = templatesForArchetype(selected.id).slice(0, 2);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % ARCHETYPES.length
        : (index - 1 + ARCHETYPES.length) % ARCHETYPES.length;
    const next = ARCHETYPES[nextIndex];
    setRoleId(next.id);
    window.setTimeout(() => document.getElementById(`role-tab-${next.id}`)?.focus(), 0);
  }

  return (
    <section className="section roles" id="roles">
      <div className="section__inner">
        <div className="section-head roles__head">
          <div>
            <span className="eyebrow">CHOOSE YOUR ARCHETYPE</span>
            <h2 className="section-title" style={{ marginTop: 18 }}>
              你想成为谁，
              <br />
              就先按谁的方式生活。
            </h2>
          </div>
          <p className="section-sub">
            没有更好的角色，只有更靠近此刻的你。选一个开始，之后随时可以更换。
          </p>
        </div>

        <div className="roles__tabs" role="tablist" aria-label="角色原型">
          {ARCHETYPES.map((role, index) => (
            <button
              key={role.id}
              id={`role-tab-${role.id}`}
              type="button"
              role="tab"
              aria-selected={role.id === roleId}
              aria-controls="role-panel"
              tabIndex={role.id === roleId ? 0 : -1}
              className={`role-tab ${role.id === roleId ? "is-active" : ""}`}
              style={{ "--role-color": role.color } as CSSProperties}
              onClick={() => setRoleId(role.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <span className="role-tab__glyph">
                <AuraIcon glyph={role.glyph} size={18} strokeWidth={1.8} />
              </span>
              <span className="role-tab__text">
                <strong>{role.name}</strong>
                <small>{role.en}</small>
              </span>
            </button>
          ))}
        </div>

        <div
          id="role-panel"
          role="tabpanel"
          aria-labelledby={`role-tab-${selected.id}`}
          className="roles__panel on-dark"
          style={{ "--role-color": selected.color } as CSSProperties}
          key={selected.id}
        >
          <div className="roles__patterns" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="roles__copy">
            <span className="roles__overline">
              <span className="roles__overline-dot" /> {selected.en} · {domain.label}原型
            </span>
            <h3>{selected.name}</h3>
            <p className="roles__tagline">{selected.tagline}</p>
            <p className="roles__desc">{selected.description}</p>
            <blockquote className="roles__quote">「{selected.quote}」</blockquote>
            <div className="roles__plans">
              <span>推荐起点</span>
              {plans.map((plan) => (
                <span key={plan.id} className="roles__plan-chip">
                  <DomainIcon domain={plan.domainId} size={14} /> {plan.name}
                </span>
              ))}
            </div>
            <Link to={`/register?role=${selected.id}`} className="btn btn--lime roles__cta">
              以这个角色开始
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <div className="roles__visual" aria-hidden="true">
            <span className="roles__visual-ring roles__visual-ring--a" />
            <span className="roles__visual-ring roles__visual-ring--b" />
            <AuraEmblem
              archetypeId={selected.id}
              level={6}
              size={304}
              variant="dark"
              showLevel={false}
              className="aura--pulse"
            />
            <div className="roles__float roles__float--top">
              <span className="roles__float-dot" />
              Lv.6 · 探索者
            </div>
            <div className="roles__float roles__float--bottom">
              <span>五维属性</span>
              <strong>{["体魄", "智识", "专注", "创造", "心境"][ARCHETYPES.indexOf(selected)]}先行</strong>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function RitualDemo() {
  const [index, setIndex] = useState(0);
  const total = DEMO_STEPS.length;
  const finished = index >= total;
  const step = DEMO_STEPS[Math.min(index, total - 1)];
  const totalXp = DEMO_STEPS.reduce((sum, item) => sum + item.xp, 0);

  return (
    <div className="ritual-demo">
      <div className="ritual-demo__decor" aria-hidden="true">
        <span className="ritual-demo__ring ritual-demo__ring--a" />
        <span className="ritual-demo__ring ritual-demo__ring--b" />
      </div>
      <div className="ritual-float ritual-float--streak" aria-hidden="true">
        <span>
          <Flame size={17} fill="currentColor" />
        </span>
        <div>
          <small>连续打卡</small>
          <strong>12 天</strong>
        </div>
      </div>
      <div className="ritual-phone">
        <div className="ritual-phone__screen">
          <div className="ritual-phone__top">
            <span className="ritual-phone__brand">
              <LogoMark size={24} /> 今日仪式
            </span>
            <span className="ritual-phone__count">{finished ? "圆满" : `${index + 1} / ${total}`}</span>
          </div>
          <div className="ritual-phone__progress" aria-hidden="true">
            {DEMO_STEPS.map((_, i) => (
              <span key={i} className={i < index || finished ? "is-done" : i === index ? "is-current" : ""} />
            ))}
          </div>

          {!finished ? (
            <div className="ritual-card" key={index}>
              <span className="pill pill--accent ritual-card__plan" data-accent={step.accent}>
                <DomainIcon domain={step.domain} size={14} />
                {step.plan}
              </span>
              <div className="ritual-orb" data-accent={step.accent}>
                <span className="ritual-orb__halo" />
                <DomainIcon domain={step.domain} size={44} strokeWidth={1.5} />
              </div>
              <h4 className="ritual-card__title">{step.title}</h4>
              <p className="ritual-card__tip">{step.tip}</p>
              <div className="ritual-card__meta">
                <span>
                  <Clock size={15} /> {step.minutes} 分钟
                </span>
                <span className="ritual-card__xp">
                  <Zap size={15} fill="currentColor" /> +{step.xp} XP
                </span>
              </div>
              <button
                type="button"
                className="btn btn--primary btn--lg btn--block ritual-card__cta"
                onClick={() => setIndex((current) => current + 1)}
              >
                {index === total - 1 ? "完成，点亮今天" : "完成，下一项"}
                <ArrowRight size={18} aria-hidden="true" />
              </button>
              <span className="ritual-card__hint">点击即可体验 · 不会产生真实记录</span>
            </div>
          ) : (
            <div className="ritual-done" role="status" aria-live="polite">
              <div className="ritual-done__badge">
                <span className="ritual-done__rays" aria-hidden="true" />
                <Sparkles size={42} strokeWidth={1.5} />
              </div>
              <h4>今日圆满。</h4>
              <p>三个小行动，让今天有了清晰的刻度。</p>
              <div className="ritual-done__xp">+{totalXp} XP</div>
              <div className="ritual-done__chips">
                <span>
                  <Flame size={15} fill="currentColor" /> 连续 12 天
                </span>
                <span>
                  <Star size={15} /> 今日徽章 +1
                </span>
              </div>
              <button
                type="button"
                className="btn btn--secondary btn--block ritual-done__again"
                onClick={() => setIndex(0)}
              >
                再体验一次
              </button>
            </div>
          )}
        </div>
      </div>
      {!finished ? (
        <div className="ritual-float ritual-float--xp" key={index} aria-hidden="true">
          <Zap size={16} fill="currentColor" />
          <span>+{step.xp} XP</span>
        </div>
      ) : null}
    </div>
  );
}

function RitualSection() {
  return (
    <section className="ritual section on-dark" id="rhythm">
      <div className="section__inner ritual__inner">
        <div className="ritual__copy">
          <span className="eyebrow eyebrow--light">DAILY CHECK-IN</span>
          <h2 className="section-title">
            像追一集好剧一样，
            <br />
            期待今天的打卡。
          </h2>
          <p className="section-sub">
            把注意力交给当下这一件事。完成、收获、进入下一项——
            短短几分钟，让行动变得轻盈，又有回响。
          </p>
          <ul className="ritual__points">
            <li>
              <span className="ritual__point-icon">
                <CircleCheck size={19} />
              </span>
              <div>
                <strong>一次只专注一件事</strong>
                <p>没有长长的列表压迫你，眼前只有下一小步。</p>
              </div>
            </li>
            <li>
              <span className="ritual__point-icon">
                <Zap size={19} />
              </span>
              <div>
                <strong>即时回响，看得见进度</strong>
                <p>每次完成都有 XP、进度环和连续天数的确认。</p>
              </div>
            </li>
            <li>
              <span className="ritual__point-icon">
                <Sparkles size={19} />
              </span>
              <div>
                <strong>一个温柔的圆满时刻</strong>
                <p>完成全部待办，点亮只属于今天的「今日圆满」。</p>
              </div>
            </li>
          </ul>
          <Link to="/register" className="btn btn--lime btn--lg ritual__cta">
            开始我的第一次仪式
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <RitualDemo />
      </div>
    </section>
  );
}

function DevicesSection() {
  return (
    <section className="section devices" id="devices">
      <div className="section__inner devices__layout">
        <div className="devices__copy">
          <span className="eyebrow">EVERY SCREEN, SAME RHYTHM</span>
          <h2 className="section-title">从口袋到桌面，<br />节奏从不掉线。</h2>
          <p className="section-sub">
            在通勤地铁上拿起手机，或在书桌前打开电脑，Aike 都会以最舒服的布局等你回来。
            无需下载，打开浏览器就能开始。
          </p>
          <ul className="devices__features">
            <li>
              <Check size={15} strokeWidth={2.8} /> <span>自适应 320px 到超宽屏，怎么拿都顺手</span>
            </li>
            <li>
              <Check size={15} strokeWidth={2.8} /> <span>适配 iOS 安全区、触控手势与手机底部导航</span>
            </li>
            <li>
              <Check size={15} strokeWidth={2.8} /> <span>可安装到桌面或主屏幕，像应用一样打开</span>
            </li>
            <li>
              <Check size={15} strokeWidth={2.8} /> <span>尊重「减少动态效果」与键盘操作习惯</span>
            </li>
          </ul>
          <div className="devices__platforms">
            <span>Windows</span>
            <span>macOS</span>
            <span>iOS</span>
            <span>Android</span>
            <span>HarmonyOS</span>
            <span>更多设备</span>
          </div>
        </div>

        <div className="devices__visual" aria-hidden="true">
          <span className="devices__glow" />
          <div className="device-laptop">
            <div className="device-laptop__screen">
              <div className="dl-side">
                <LogoMark size={20} inverted />
                <div className="dl-side__dots">
                  <i className="is-active" />
                  <i />
                  <i />
                  <i />
                </div>
                <span className="dl-side__avatar" />
              </div>
              <div className="dl-main">
                <div className="dl-top">
                  <div>
                    <span className="dl-kicker" />
                    <strong>把今天，过成想要的样子。</strong>
                  </div>
                  <span className="dl-chip" />
                </div>
                <div className="dl-hero">
                  <div className="dl-ring">
                    <i />
                  </div>
                  <div className="dl-hero__lines">
                    <span />
                    <span />
                    <span className="dl-hero__btn" />
                  </div>
                </div>
                <div className="dl-cards">
                  <div>
                    <span className="dl-card__dot" />
                    <span className="dl-line" />
                    <span className="dl-line dl-line--short" />
                  </div>
                  <div>
                    <span className="dl-card__dot dl-card__dot--lime" />
                    <span className="dl-line" />
                    <span className="dl-line dl-line--short" />
                  </div>
                  <div>
                    <span className="dl-card__dot dl-card__dot--amber" />
                    <span className="dl-line" />
                    <span className="dl-line dl-line--short" />
                  </div>
                </div>
              </div>
            </div>
            <div className="device-laptop__base">
              <span />
            </div>
          </div>

          <div className="device-tablet">
            <div className="dt-top">
              <span className="dt-dot" />
              <span className="dt-bar" />
              <span className="dt-avatar" />
            </div>
            <div className="dt-hero">
              <span className="dt-ring" />
              <div>
                <i />
                <i />
                <i className="dt-btn" />
              </div>
            </div>
            <div className="dt-grid">
              <span />
              <span />
            </div>
          </div>

          <div className="device-phone">
            <div className="dp-notch" />
            <div className="dp-top">
              <LogoMark size={16} />
              <span className="dp-avatar" />
            </div>
            <div className="dp-hello">
              <span>今日仪式</span>
              <strong>下午好，知夏。</strong>
            </div>
            <div className="dp-hero">
              <span className="dp-ring" />
              <div>
                <i />
                <i />
              </div>
            </div>
            <div className="dp-list">
              <div>
                <span className="dp-check is-done" />
                <i />
                <small>+20</small>
              </div>
              <div>
                <span className="dp-check is-done" />
                <i />
                <small>+10</small>
              </div>
              <div>
                <span className="dp-check" />
                <i />
                <small>+10</small>
              </div>
            </div>
            <div className="dp-nav">
              <span className="is-active" />
              <span />
              <span />
              <span />
              <span />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FaqSection() {
  return (
    <section className="section faq" id="faq">
      <div className="section__inner faq__layout">
        <div className="faq__intro">
          <span className="eyebrow">GOOD TO KNOW</span>
          <h2 className="section-title">你可能还想知道。</h2>
          <p className="section-sub">
            在你决定开始之前，我们把几个最常被问到的问题，认真回答了一遍。
          </p>
          <div className="faq__demo-card">
            <span className="faq__demo-icon">
              <Sparkles size={20} />
            </span>
            <div>
              <strong>先体验演示，比读十段介绍更快。</strong>
              <p>我们准备了一个完整角色，直接进去看看它是怎么运作的。</p>
              <DemoButton className="btn btn--secondary btn--sm" label="进入演示空间" loadingLabel="正在准备演示…" withIcon />
            </div>
          </div>
        </div>
        <div className="faq__list">
          {FAQ_ITEMS.map((item, index) => (
            <details key={item.q} className="faq-item" open={index === 0}>
              <summary>
                <span className="faq-item__no">{String(index + 1).padStart(2, "0")}</span>
                <span className="faq-item__q">{item.q}</span>
                <span className="faq-item__toggle" aria-hidden="true">
                  <span />
                  <span />
                </span>
              </summary>
              <div className="faq-item__answer">
                <p>{item.a}</p>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="final-cta">
      <div className="final-cta__inner on-dark">
        <div className="final-cta__bg" aria-hidden="true">
          <span className="final-cta__sun" />
          <span className="final-cta__arc final-cta__arc--a" />
          <span className="final-cta__arc final-cta__arc--b" />
          <span className="final-cta__arc final-cta__arc--c" />
        </div>
        <span className="eyebrow eyebrow--light">YOUR NEXT CHAPTER</span>
        <h2>
          下一束光，
          <br />
          从今天开始。
        </h2>
        <p>选一个想靠近的角色，定一份做得到的计划。剩下的，交给每天一点点。</p>
        <div className="final-cta__actions">
          <Link to="/register" className="btn btn--lime btn--lg">
            免费开启我的成长
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
          <DemoButton className="btn btn--outline-light btn--lg" label="先看看演示空间" loadingLabel="正在准备演示…" />
        </div>
        <span className="final-cta__note">
          <ShieldCheck size={15} aria-hidden="true" /> 30 秒开启 · 无需绑定支付方式 · 手机与电脑自动同步
        </span>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <div className="footer__brand">
          <Logo />
          <p>把想成为的自己，过成日常。</p>
          <span>一套属于你的角色养成系统。</span>
        </div>
        <div className="footer__cols">
          <div>
            <h4>探索 Aike</h4>
            <a href="#why">为什么是 Aike</a>
            <a href="#system">成长系统</a>
            <a href="#roles">角色图谱</a>
            <a href="#rhythm">每日节奏</a>
          </div>
          <div>
            <h4>开始旅程</h4>
            <Link to="/register">创建账号</Link>
            <Link to="/login">登录</Link>
            <a href="#faq">常见问题</a>
          </div>
          <div>
            <h4>全端体验</h4>
            <a href="#devices">手机与平板</a>
            <a href="#devices">桌面设备</a>
            <a href="#devices">安装到主屏幕</a>
          </div>
        </div>
      </div>
      <div className="footer__bottom">
        <span>© 2026 Aike</span>
        <span className="footer__bottom-note">
          <Leaf size={13} aria-hidden="true" /> 为每一个认真生活的日常而设计
        </span>
        <span>Windows · macOS · iOS · Android · HarmonyOS</span>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div className="landing">
      <a href="#main" className="skip-link">跳到主要内容</a>
      <header className="site-nav">
        <div className="site-nav__inner">
          <Logo onClick={() => setMenuOpen(false)} />
          <nav className="site-nav__links" aria-label="官网导航">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
            <a href="#faq">常见问题</a>
          </nav>
          <div className="site-nav__actions">
            <Link to="/login" className="site-nav__login">
              登录
            </Link>
            <Link to="/register" className="btn btn--primary btn--sm site-nav__cta">
              免费开始
            </Link>
            <button
              type="button"
              className="icon-btn site-nav__menu-btn"
              aria-label={menuOpen ? "关闭菜单" : "打开菜单"}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
        <div id="mobile-menu" className={`mobile-menu ${menuOpen ? "is-open" : ""}`} aria-hidden={!menuOpen}>
          <nav aria-label="移动端导航">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)}>
                {link.label}
                <ArrowRight size={17} />
              </a>
            ))}
            <a href="#faq" onClick={() => setMenuOpen(false)}>
              常见问题
              <ArrowRight size={17} />
            </a>
          </nav>
          <div className="mobile-menu__actions">
            <Link to="/login" className="btn btn--secondary btn--lg btn--block" onClick={() => setMenuOpen(false)}>
              登录
            </Link>
            <Link to="/register" className="btn btn--primary btn--lg btn--block" onClick={() => setMenuOpen(false)}>
              免费开启我的成长
            </Link>
            <DemoButton className="btn btn--ghost btn--block" label="先体验演示空间" loadingLabel="正在准备演示…" />
          </div>
        </div>
      </header>

      <main id="main">
        <Hero />
        <ValueStrip />
        <WhySection />
        <SystemSection />
        <RolesSection />
        <RitualSection />
        <DevicesSection />
        <FaqSection />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
