import { HINTS } from "../../data/mistery";
import { questionOf, toggleHint, useMisteryProgress } from "../../lib/mistery-progress";

export function HintButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="hint-button" onClick={onClick}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
      </svg>
      ヒント
    </button>
  );
}

/** 回答ドックの「ヒント」から開くシート。いまの段階のヒント1・2を開ける */
export function HintSheet({ onClose }: { onClose: () => void }) {
  const progress = useMisteryProgress();
  const { stage } = progress;
  const hints = HINTS[stage] ?? [];

  return (
    <div className="sheet-layer">
      <button type="button" aria-label="ヒントを閉じる" className="sheet-layer__backdrop" onClick={onClose} />
      <div role="dialog" aria-label="ヒント" className="sheet sheet--scroll">
        <div className="sheet__head">
          <span className="stack">
            <span className="sheet__title">ヒント</span>
            <span className="sheet__sub">ヒント2まで見れば、必ず解けます</span>
          </span>
          <button type="button" className="sheet__close" onClick={onClose}>
            閉じる
          </button>
        </div>
        <div className="sheet__body">
          <span className="hints__question">{questionOf(stage, progress.day)}</span>
          {hints.map(([label, ...texts], i) => (
            <div key={label} className="hints__card">
              <span className="hints__label">{label}</span>
              <div className="hints__buttons">
                {texts.map((_, n) => {
                  const key = `${stage}-${i}-${n + 1}`;
                  const shown = !!progress.hintsShown[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      className="hints__toggle"
                      aria-pressed={shown}
                      onClick={() => toggleHint(key)}
                    >
                      {shown ? `ヒント${n + 1} を隠す` : `ヒント${n + 1}`}
                    </button>
                  );
                })}
              </div>
              {texts.map((text, n) =>
                progress.hintsShown[`${stage}-${i}-${n + 1}`] ? (
                  <span key={n} className="hints__text">
                    {text}
                  </span>
                ) : null,
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
