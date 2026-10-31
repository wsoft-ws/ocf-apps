import { Link, Navigate } from "@tanstack/react-router";
import { useState } from "react";

import {
  clearStats,
  isSolved,
  launch,
  nextEndingStep,
  useMisteryProgress,
  useProgressReady,
  type Progress,
} from "../../lib/mistery-progress";
import { useMyTeam } from "../../lib/team";
import { useStage } from "../flow/stage-context";
import { ArrowIcon } from "../screen";
import { Message } from "./chat-entries";
import { NoteDrawing } from "./item-icons";
import { MisteryScreen } from "./mistery-screen";

/** 真相のあと、検疫室.app(チャットタブの中)で進むエンディング6ステップ */
export function EndingScreen() {
  const progress = useMisteryProgress();
  const ready = useProgressReady();
  const step = progress.endingStep;

  if (ready && !(isSolved(progress) && progress.noteAdded)) return <Navigate to="/mistery" replace />;

  return (
    <MisteryScreen heading="検疫室" title="検疫室.app" tab="chat" flush footer={<EndingFooter progress={progress} />}>
      {/* ステップが進んだら先頭から読めるよう、スクロール位置を作り直す */}
      <div key={step} className="mistery-body ending">
        <Link to="/mistery" className="pill-back pill-back--small">
          ‹ チャット
        </Link>
        {step === 0 && <QuarantineFootage />}
        {step === 1 && <Note decoded={progress.decoded} />}
        {step === 2 && <RecordStock />}
        {step === 3 && <LoanForm approved={progress.approved} />}
        {step === 4 && <InsertRecord />}
        {step === 5 && <LaunchAlarm stats={clearStats(progress)} />}
      </div>
    </MisteryScreen>
  );
}

const NEXT_LABEL = (p: Progress) =>
  ["書き置きを読む", p.decoded ? "在庫を開く" : "解読する", "貸出申請", p.approved ? "隕石へ届ける" : "申請する"][p.endingStep];

function EndingFooter({ progress }: { progress: Progress }) {
  const { travel, travelButtonRef } = useStage();

  if (progress.endingStep <= 3) {
    return (
      <button type="button" className="mistery-button mistery-button--wide" onClick={nextEndingStep}>
        {NEXT_LABEL(progress)}
      </button>
    );
  }
  if (progress.endingStep === 4) return <span className="ending__wait">帰還方位を入れて「発進準備」を押そう</span>;
  return (
    <button ref={travelButtonRef} type="button" className="to-shooting" onClick={() => travel()}>
      シューティングへ
      <ArrowIcon direction="up" />
    </button>
  );
}

function QuarantineFootage() {
  return (
    <>
      <span className="ending__title">検疫室の映像が更新されました</span>
      <svg viewBox="0 0 320 170" className="fill-width record-art" role="img" aria-label="検疫室の隕石">
        <rect width="320" height="170" fill="#2E2A2B" />
        <rect y="128" width="320" height="42" fill="#433E40" />
        <rect x="60" y="34" width="150" height="104" rx="6" fill="none" stroke="#6A6264" strokeWidth="3" />
        <path d="M80 120 C70 90 92 52 132 50 C172 46 196 76 190 104 C186 124 160 132 130 130 C104 130 86 128 80 120 Z" fill="#6A6264" />
        <path d="M118 66 l18 4 l-4 12 l-16 -2 z" fill="#B9A99C" stroke="#E9DCCF" strokeWidth="1.5" strokeDasharray="2 2" />
        <rect x="146" y="88" width="26" height="6" rx="3" fill="#1E1B1C" />
        <g transform="rotate(-8 252 112)">
          <rect x="228" y="96" width="46" height="34" fill="#FBF8F4" />
          <path d="M234 106 h10 m6 0 h16 M234 114 h20 m4 0 h8 M234 122 h12" stroke="#3E3836" strokeWidth="2" />
        </g>
        <text x="10" y="18" fontSize="11" fill="#F2C89B" fontFamily="Outfit, sans-serif">
          CAM 1F-S101  UPDATED
        </text>
      </svg>
      <p className="ending__text">
        隕石の割れ目に、金属くずで継ぎ当てした跡。その下に、円盤を差し込むための空っぽの口がある。
        <br />
        横に、さっきまでなかった書き置きが置いてある。
      </p>
      <span className="ending__badge">遺留品に「書き置き」の写真が追加されました</span>
    </>
  );
}

function Note({ decoded }: { decoded: boolean }) {
  return (
    <>
      <span className="ending__title">書き置き</span>
      <div className="ending__note">
        <NoteDrawing />
      </div>
      {decoded && (
        <div className="ending__decoded">
          <span className="ending__decoded-label">解読結果</span>
          <span className="ending__decoded-text">
            円盤 借りる 言うべきだった。
            <br />
            もう 取らない。
            <br />
            帰りたい
          </span>
        </div>
      )}
    </>
  );
}

function RecordStock() {
  return (
    <>
      <span className="ending__kicker">在庫</span>
      <div className="stock-card">
        <svg viewBox="0 0 120 120" width="96" height="96" aria-hidden="true">
          <rect x="6" y="6" width="108" height="108" rx="6" fill="#3E3836" />
          <circle cx="60" cy="60" r="44" fill="#D9A85E" />
          <circle cx="60" cy="60" r="34" fill="none" stroke="#C18F4A" strokeWidth="2" />
          <circle cx="60" cy="60" r="24" fill="none" stroke="#C18F4A" strokeWidth="2" />
          <circle cx="60" cy="60" r="6" fill="#3E3836" />
        </svg>
        <span className="stock-card__main">
          <span className="stock-card__name">ゴールデンレコード（複製）</span>
          <span className="stock-card__place">保管場所 S413 大型ポート</span>
          <span className="stock-card__status">展示中</span>
        </span>
      </div>
      <p className="ending__text">旅人が言えなかった「借ります」を、在庫管理部の手続きで代わりに出そう。</p>
    </>
  );
}

function LoanForm({ approved }: { approved: boolean }) {
  const teamState = useMyTeam("mistery");
  const applicant = teamState.status === "ready" ? `在庫管理部 新人（${teamState.team.label}）` : "在庫管理部 新人";
  const rows = [
    ["在庫", "ゴールデンレコード（複製）"],
    ["保管場所", "S413 大型ポート"],
    ["貸出先", "回収隕石の乗員"],
    ["目的", "帰還のため"],
    ["申請者", applicant],
  ];

  return (
    <>
      <div className="ending__title-row">
        <span className="ending__title">貸出申請</span>
        <span className="ending__filled">すべて入力済み</span>
      </div>
      <div className="loan-form">
        {rows.map(([k, v]) => (
          <div key={k} className="loan-form__row">
            <span className="loan-form__key">{k}</span>
            <span className="loan-form__value">{v}</span>
          </div>
        ))}
      </div>
      {approved && (
        <div className="approval">
          <span className="approval__stamp">
            承認<span className="approval__name">岩田</span>
          </span>
          <span className="stack">
            <span className="approval__title">貸出が承認されました</span>
            <span className="approval__sub">ゴールデンレコード（複製）→ 回収隕石の乗員</span>
          </span>
        </div>
      )}
    </>
  );
}

function InsertRecord() {
  const [bearing, setBearing] = useState("");
  const [wrong, setWrong] = useState(false);

  return (
    <>
      <span className="ending__title">レコードを隕石へ</span>
      <svg viewBox="0 0 320 130" className="fill-width record-art" role="img" aria-label="レコードが隕石の口に差し込まれる">
        <rect width="320" height="130" fill="#2E2A2B" />
        <path d="M150 108 C140 76 162 36 202 34 C242 30 266 60 260 90 C256 110 230 118 200 116 C174 116 156 114 150 108 Z" fill="#6A6264" />
        <rect x="196" y="76" width="40" height="8" rx="4" fill="#1E1B1C" />
        <g className="insert-disc">
          <circle cx="64" cy="80" r="28" fill="#D9A85E" />
          <circle cx="64" cy="80" r="18" fill="#C18F4A" />
          <circle cx="64" cy="80" r="4" fill="#3E3836" />
        </g>
        <circle cx="216" cy="80" r="40" fill="none" stroke="#F2C89B" strokeWidth="2" className="insert-glow" />
      </svg>
      <form
        className="bearing"
        onSubmit={(e) => {
          e.preventDefault();
          setWrong(!launch(bearing));
        }}
      >
        <span className="bearing__label">帰還方位を入力</span>
        <div className="dock__row">
          <input
            aria-label="帰還方位"
            className="dock__input bearing__input"
            value={bearing}
            onChange={(e) => {
              setBearing(e.target.value);
              setWrong(false);
            }}
            placeholder="__"
            inputMode="numeric"
          />
          <button type="submit" className="mistery-button dock__send bearing__send">
            発進準備
          </button>
        </div>
        <span role="status" className="dock__feedback">
          {wrong ? "ちがうみたい。もう一度読んでみよう" : ""}
        </span>
      </form>
    </>
  );
}

function LaunchAlarm({ stats }: { stats: string }) {
  return (
    <>
      <span className="ending__title">発進準備</span>
      <div className="launch-panel">
        <span className="launch-panel__row">
          <span>帰還方位</span>
          <span className="launch-panel__value">14</span>
        </span>
        <span className="launch-panel__bar">
          <span className="launch-panel__charge" />
        </span>
        <span className="launch-panel__status">航行装置 起動中… 72%で停止</span>
      </div>
      <div role="alert" className="alarm">
        <span className="alarm__title">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3 L22 20 H2 Z" />
            <path d="M12 10v4M12 17v0.5" strokeLinecap="round" />
          </svg>
          警報
        </span>
        <span className="alarm__text">発進経路上にデブリ多数。このままでは発進できません</span>
      </div>
      <div className="message ending__boss">
        <Message person="iwata" text="デブリ掃除はOCFの本業だよ。新人さん、行ける？" />
      </div>
      <span className="ending__stats">業務完了 · {stats}</span>
    </>
  );
}
