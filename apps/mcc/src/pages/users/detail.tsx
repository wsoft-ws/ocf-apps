import { useState } from "react";
import { useParams } from "react-router";

import { useUpdateUser, useUser } from "@/api/hooks";
import { type User } from "@/api/types";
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

  const updateMutation = useUpdateUser(user.id);

  return (
    <div className="max-w-md space-y-4">
      <h1 className="text-xl font-semibold">ユーザー#{user.id}</h1>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          updateMutation.mutate({ nickname, high_score: highScore });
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
        <Button type="submit" disabled={updateMutation.isPending}>
          更新
        </Button>
      </form>
    </div>
  );
}
