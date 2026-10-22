import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { ensureUser, linkAttendee } from "../lib/current-user";

/** 求人票のQR(https://ocf.wsnet.jp/recruit?id=クルーID)の着地点 */
export const Route = createFileRoute("/recruit")({
  validateSearch: (search: Record<string, unknown>): { id?: number } => {
    const id = Number(search.id);
    return Number.isInteger(id) && id > 0 ? { id } : {};
  },
  component: RecruitRoute,
});

function RecruitRoute() {
  const { id } = Route.useSearch();
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      if (id) {
        // ponytail: 未登録・期限切れ・割当済み等でリンクに失敗しても、採用通知自体は見せる
        await ensureUser()
          .then((user) => linkAttendee(id, user.id))
          .catch(() => {});
      }
      void navigate({ to: "/blast/welcome" });
    })();
  }, [id, navigate]);

  return null;
}
