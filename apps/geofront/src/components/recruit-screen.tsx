import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { ensureUser, linkAttendee } from "../lib/current-user";
import { AppWindow } from "./app-window";
import { DeptChip, Screen, ScreenBar } from "./screen";

const routeApi = getRouteApi("/_stage/recruit");

/** 求人票のQRの着地点。現在のユーザーをクルーに紐付けてPod設定へ進み、失敗したらエラーを出す */
export function RecruitScreen() {
  const { id } = routeApi.useSearch();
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
        void navigate({ to: "/blast", replace: true });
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
          このまま進む ▶︎
        </button>
      </AppWindow>
    </Screen>
  );
}
