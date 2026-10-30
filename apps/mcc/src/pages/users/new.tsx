import { useState } from "react";
import { useNavigate } from "react-router";

import { useCreateUser } from "@/api/hooks";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function NewUserPage() {
  const [name, setName] = useState("");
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
            { name },
            { onSuccess: (user) => navigate(`/users/${user.id}`) },
          );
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
        <Button type="submit" disabled={mutation.isPending}>
          作成
        </Button>
      </form>
    </div>
  );
}
