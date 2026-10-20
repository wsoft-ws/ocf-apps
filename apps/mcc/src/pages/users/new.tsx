import { useState } from "react";
import { useNavigate } from "react-router";

import { useCreateUser } from "@/api/hooks";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function NewUserPage() {
  const [nickname, setNickname] = useState("");
  const [highScore, setHighScore] = useState("0");
  const navigate = useNavigate();

  const mutation = useCreateUser();

  return (
    <div className="max-w-md space-y-4">
      <h1 className="text-xl font-semibold">新規ユーザー</h1>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate(
            { nickname, high_score: highScore },
            { onSuccess: (user) => navigate(`/users/${user.id}`) },
          );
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
        <Button type="submit" disabled={mutation.isPending}>
          作成
        </Button>
      </form>
    </div>
  );
}
