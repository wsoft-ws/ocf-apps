import { createFileRoute } from "@tanstack/react-router";

import { RecruitScreen } from "../../components/recruit-screen";

/** 求人票のQR(https://ocf.wsoft.ws/recruit?id=クルーID)の着地点 */
export const Route = createFileRoute("/_stage/recruit")({
  validateSearch: (search: Record<string, unknown>): { id?: number } => {
    const id = Number(search.id);
    return Number.isInteger(id) && id > 0 ? { id } : {};
  },
  component: RecruitScreen,
});
