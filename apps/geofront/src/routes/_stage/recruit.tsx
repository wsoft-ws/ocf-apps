import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { AppWindow } from "../../components/app-window";
import { DeptChip, Screen, ScreenBar } from "../../components/screen";
import { ensureUser, linkAttendee } from "../../lib/current-user";

/** 求人票のQR(https://ocf.wsnet.jp/recruit?id=クルーID)の着地点 */
export const Route = createFileRoute("/_stage/recruit")({
  validateSearch: (search: Record<string, unknown>): { id?: number } => {
    const id = Number(search.id);
    return Number.isInteger(id) && id > 0 ? { id } : {};
  },
  component: RecruitRoute,
});

function RecruitRoute() {
  const { id } = Route.useSearch();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!id) {
      void navigate({ to: "/blast" });
      return;
    }
    (async () => {
      try {
        const user = await ensureUser();
        await linkAttendee(id, user.id);
        void navigate({ to: "/blast/ticket" });
      } catch {
        setFailed(true);
      }
    })();
  }, [id, navigate]);

  if (!failed) return null;

  return (
    <Screen
      headHeight={290}
      overlap={64}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-title">Error</h1>
          <DeptChip />
        </>
      }
    >
      <AppWindow title="採用通知.app">
        <div className="stack intro">
          <span className="intro__title">クルー登録に失敗しました</span>
          <span className="intro__lead">
            期限切れ、またはすでに別のクルーとして登録済みの可能性があります。受付にお申し出ください。
          </span>
        </div>
        <button
          type="button"
          className="primary-button primary-button--end"
          onClick={() => void navigate({ to: "/blast" })}
        >
          このまま進む ▶
        </button>
      </AppWindow>
    </Screen>
  );
}
