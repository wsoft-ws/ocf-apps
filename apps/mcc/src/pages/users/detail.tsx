import { useState } from "react";
import { useParams } from "react-router";

import { useUpdateUser, useUser } from "@/api/hooks";
import { type User, WARHEAD_NAMES } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

export function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const userId = Number(id);

  const { data, isPending, isError, error } = useUser(userId);

  if (isPending) return <Skeleton className="h-40 w-full max-w-md" />;
  if (isError) return <p className="text-destructive">{error.message}</p>;

  return <UserDetailForm key={data.id} user={data} />;
}

function UserDetailForm({ user }: { user: User }) {
  const [nickname, setNickname] = useState(user.nickname);
  const [highScore, setHighScore] = useState(user.high_score);
  const [ranked, setRanked] = useState(user.ranked);
  const [warhead, setWarhead] = useState(user.warhead);

  const updateMutation = useUpdateUser(user.id);

  return (
    <div className="max-w-md space-y-4">
      <h1 className="text-xl font-semibold">ユーザー#{user.id}</h1>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          updateMutation.mutate({ nickname, high_score: highScore, ranked, warhead });
        }}
      >
        <Field>
          <FieldLabel htmlFor="nickname">ニックネーム</FieldLabel>
          <Input
            id="nickname"
            type="text"
            required
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="high-score">ハイスコア</FieldLabel>
          <Input
            id="high-score"
            type="number"
            inputMode="numeric"
            required
            value={highScore}
            onChange={(e) => setHighScore(e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="warhead">特殊弾頭</FieldLabel>
          <select
            id="warhead"
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={warhead}
            onChange={(e) => setWarhead(Number(e.target.value))}
          >
            {WARHEAD_NAMES.map((name, index) => (
              <option key={index} value={index}>
                {name}
              </option>
            ))}
          </select>
        </Field>
        <Field>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={ranked}
              onChange={(e) => setRanked(e.target.checked)}
            />
            ランキングに掲載する
          </label>
        </Field>
        <Button type="submit" disabled={updateMutation.isPending}>
          更新
        </Button>
      </form>
    </div>
  );
}
