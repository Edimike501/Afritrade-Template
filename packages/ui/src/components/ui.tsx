import React, { type ReactNode } from "react";
import { formatMoney } from "@afritrade/shared";
import { Card } from "./Card";
import { OrderStatusBadge, KybBadge } from "./Badge";

export function ErrorBox({ message }: { message: string | null }) {
  return message ? (
    <div
      className="rounded-sm border border-destructive/30 bg-destructive/10 p-3.5 text-xs font-medium text-destructive"
      role="alert"
    >
      {message}
    </div>
  ) : null;
}

export function Loading({ what = "" }: { what?: string }) {
  return (
    <p className="text-sm text-muted-foreground">
      Loading{what ? ` ${what}` : ""}…
    </p>
  );
}

export function Money({
  amount,
  currency,
}: {
  amount: string;
  currency: string;
}) {
  return <>{formatMoney(amount, currency)}</>;
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="font-display font-extrabold text-2xl text-foreground tabular-nums">
        {value}
      </div>
      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mt-1">
        {label}
      </div>
    </Card>
  );
}

export { OrderStatusBadge, KybBadge };
