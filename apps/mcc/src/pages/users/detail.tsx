import { useState } from "react";
import { useParams } from "react-router";

import { useCollection, useSetCollection, useUpdateUser, useUser } from "@/api/hooks";
import { DEBRIS_KINDS, DEBRIS_NAMES, type User, WARHEAD_NAMES } from "@/api/types";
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
  const [name, setName] = useState(user.name);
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
          // high_scoreは編集したときだけ送る。mantleは送られた値でそのまま上書きするので、
          // 画面を開いた時点の値を毎回送ると、開いている間に終わったゲームのスコアを
          // (名前やranked等を直しただけで)古い値に巻き戻してしまう。
          updateMutation.mutate({
            name,
            ...(highScore !== user.high_score ? { high_score: highScore } : {}),
            ranked,
            warhead,
          });
        }}
      >
        <Field>
          <FieldLabel htmlFor="name">ニックネーム</FieldLabel>
          <Input
            id="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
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

      <UserCollectionSection userId={user.id} />
    </div>
  );
}

function UserCollectionSection({ userId }: { userId: number }) {
  const { data, isPending, isError, error } = useCollection(userId);

  if (isPending) return <Skeleton className="h-40 w-full" />;
  if (isError) return <p className="text-destructive">{error.message}</p>;

  return <UserCollectionForm key={data.found.map((f) => f.debris).join(",")} userId={userId} found={data.found} />;
}

function UserCollectionForm({
  userId,
  found,
}: {
  userId: number;
  found: { debris: string; found_at: string }[];
}) {
  const [checked, setChecked] = useState(() => new Set(found.map((f) => f.debris)));
  const setCollectionMutation = useSetCollection(userId);

  function toggle(debris: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(debris)) next.delete(debris);
      else next.add(debris);
      return next;
    });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setCollectionMutation.mutate([...checked]);
      }}
    >
      <h2 className="text-sm font-semibold">コレクション({checked.size} / {DEBRIS_KINDS.length})</h2>
      <div className="grid grid-cols-2 gap-2">
        {DEBRIS_KINDS.map((debris) => (
          <label key={debris} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={checked.has(debris)} onChange={() => toggle(debris)} />
            {DEBRIS_NAMES[debris]}
          </label>
        ))}
      </div>
      <Button type="submit" disabled={setCollectionMutation.isPending}>
        コレクションを更新
      </Button>
    </form>
  );
}
