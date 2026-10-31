import { createFileRoute, redirect } from "@tanstack/react-router";

import { RecordScreen } from "../../../../components/mistery/record-screen";
import { RECORDS, type RecordKey } from "../../../../data/mistery";

const isRecordKey = (key: string): key is RecordKey => key in RECORDS;

export const Route = createFileRoute("/_stage/mistery/records/$record")({
  loader: ({ params }) => {
    // ない記録は一覧に戻す
    if (!isRecordKey(params.record)) throw redirect({ to: "/mistery/records" });
    return params.record;
  },
  component: RecordScreen,
});
