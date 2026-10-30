import { type Attendee, type Reservation } from "@/api/types";

const padID = (id: number, length: number) => String(id).padStart(length, "0");

function formatDateTime(iso: string) {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");

  return {
    date: `${date.getFullYear()}\\-${pad(date.getMonth() + 1)}\\-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

const RECRUIT_BASE_URL =
  import.meta.env.VITE_SENTRY_ENVIRONMENT === "stg"
    ? "https://ocf-stg.wsoft.ws"
    : "https://ocf.wsoft.ws";

export function recruitmentNoticeText(
  reservation: Reservation,
  attendee: Attendee,
) {
  const teamID = padID(reservation.id, 4);
  const crewID = padID(attendee.id, 6);
  const visitAt = formatDateTime(reservation.visit_at);
  const issuedAt = formatDateTime(reservation.created_at);

  return `{align:center}
^^^ORBITAL CLEANUP FORCE
"軌道掃海隊 / 臨時採用通知"
---
{width:auto}
\` EMERGENCY RECRUITMENT \`
^SPACE DEBRIS 
^ RESPONSE MISSION

{width:9 *; border:line}
配属 | TEAM ${teamID}
所属 | OCFS\\-16 \\"BROOM\\"
雇用 | TEMPORARY CREW
-
{width:9 *; border:line}
出勤日 | >${visitAt.date}
時刻 | >${visitAt.time}
場所 | >S407
{width:auto; border:none}
---
\` MISSION STATUS \`
^^"BLAST THE SKY"

ケスラー連鎖衝突への
緊急対応任務です。

指定時刻までに
OCF受付へ出勤してください。
"10分以上の遅刻は、"
"採用取消となります。"
---
^^POD ASSIGNMENT
AUTHORIZED EQUIPMENT ACCESS

{code:${RECRUIT_BASE_URL}/recruit?id=${attendee.id}; option:qrcode,6,M}

^^${crewID}
_POD AUTHORIZATION ID_

このQRコードから
Pod装備設定を行ってください。

---
VOID IF DUPLICATED
PROPERTY OF O.C.F.
"OCF RECRUITMENT DEPT."
=
^^OCF RECRUITMENT COPY

{width:9 *; border:line}
POD |
TEAM | ${teamID}
NO  | ${crewID}
ASSIGN | OCFS\\-16 \\"BROOM\\"
CAUSE | TEMPORARY CREW
-
{width:9 *; border:line}
ISSUE | 
DATE | >${issuedAt.date}
TIME | >${issuedAt.time}
ISSUER | ${reservation.issuer}
-
{width:9 *; border:line}
ATTEND | 
DATE | >${visitAt.date}
TIME | >${visitAt.time}
{width:auto; border:none}
---
^^POD AUTHORIZATION ID
^^^^${crewID}

=`;
}
