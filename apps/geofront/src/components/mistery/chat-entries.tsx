import { PEOPLE, type Person } from "../../data/mistery";

/** 着任のお知らせ。勤務予定とチャットの先頭に出す(勤務予定では少し大きい) */
export function ArrivalNotice({ large = false }: { large?: boolean }) {
  return (
    <div className="arrival" data-large={large}>
      <div className="arrival__head">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" />
        </svg>
        <span className="arrival__label">着任のお知らせ</span>
        <span className="arrival__site">SITE-24</span>
      </div>
      <div className="arrival__body">
        <span className="arrival__base">OCF地球基地 SITE-24 "SAGITTARIUS"</span>
        <span className="arrival__title">在庫管理部へようこそ。</span>
        <span className="arrival__text">先週、3Fのコレクション保管室から、円盤のコレクションばかりが消える事件があった。</span>
      </div>
      <div className="arrival__foot">
        <Avatar person="iwata" size={34} />
        <span className="arrival__from">部長からあなたに、最初の仕事が届いている。</span>
      </div>
    </div>
  );
}

function Avatar({ person, size = 36 }: { person: Person; size?: 34 | 36 }) {
  const p = PEOPLE[person];
  return (
    <span className="avatar" data-size={size} style={{ background: p.bg, color: p.fg }} aria-hidden="true">
      {p.initial}
    </span>
  );
}

/** 同僚の発言 */
export function Message({ person, text }: { person: Person; text: string }) {
  const p = PEOPLE[person];
  return (
    <>
      <Avatar person={person} />
      <div className="message__main">
        <span className="message__who">
          <span className="message__name">{p.name}</span>
          <span className="message__role">{p.role}</span>
        </span>
        <p className="message__text">{text}</p>
      </div>
    </>
  );
}
