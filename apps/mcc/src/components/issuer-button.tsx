import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getStoredIssuer, setStoredIssuer } from "@/lib/issuer";

export function IssuerButton() {
  const [issuer, setIssuer] = useState(getStoredIssuer);
  const [open, setOpen] = useState(issuer === "");
  const [draft, setDraft] = useState(issuer);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(issuer);
        setOpen(next);
      }}
    >
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {issuer || "発行者未設定"}
      </Button>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setStoredIssuer(draft);
            setIssuer(draft);
            setOpen(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>発行者を設定</DialogTitle>
          </DialogHeader>
          <Field className="mt-4">
            <FieldLabel htmlFor="issuer-setting">発行者</FieldLabel>
            <Input
              id="issuer-setting"
              autoFocus
              required
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="submit">保存</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
