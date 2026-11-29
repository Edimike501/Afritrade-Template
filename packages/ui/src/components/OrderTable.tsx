import React from "react";
import Link from "next/link";
import { OrderStatus } from "@afritrade/shared";
import { Money } from "./ui";
import { OrderStatusBadge } from "./Badge";

export interface OrderItemSummary {
  id?: string;
  productId?: string;
  productName: string;
  quantity: number;
  unitPrice?: string;
}

export interface OrderTableItem {
  id: string;
  status: OrderStatus;
  currencyCode: string;
  totalAmount: string;
  createdAt: string;
  buyer?: { id: string; fullName: string; email: string };
  items: OrderItemSummary[];
  shipment?: {
    status?: OrderStatus;
    logisticsPartner?: { id: string; name: string } | null;
  } | null;
}

/** Shared by buyer, supplier and admin order lists — one source of truth for order presentation. */
export function OrderTable({
  orders,
  showBuyer = false,
  orderLinkPrefix = "/orders",
}: {
  orders: OrderTableItem[];
  showBuyer?: boolean;
  orderLinkPrefix?: string;
}) {
  if (orders.length === 0) {
    return <p className="text-sm text-muted-foreground">No orders yet.</p>;
  }

  return (
    <div className="w-full overflow-x-auto rounded-md border border-border bg-card shadow-sm">
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/40">
            <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Order
            </th>
            {showBuyer && (
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Buyer
              </th>
            )}
            <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Items
            </th>
            <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total
            </th>
            <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Status
            </th>
            <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Logistics
            </th>
            <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Placed
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {orders.map((o) => (
            <tr
              key={o.id}
              className="transition-colors duration-100 hover:bg-muted/30"
            >
              <td className="px-4 py-3 font-mono text-xs font-semibold">
                <Link
                  href={`${orderLinkPrefix}/${o.id}`}
                  className="text-primary hover:underline"
                >
                  #{o.id.slice(0, 8)}
                </Link>
              </td>
              {showBuyer && (
                <td className="px-4 py-3 text-foreground max-w-[200px] truncate">
                  {o.buyer?.fullName ?? "—"}
                </td>
              )}
              <td className="px-4 py-3 text-foreground max-w-[260px] break-words">
                {o.items
                  .map((i) => `${i.quantity}× ${i.productName}`)
                  .join(", ")}
              </td>
              <td className="px-4 py-3 font-semibold text-foreground tabular-nums">
                <Money amount={o.totalAmount} currency={o.currencyCode} />
              </td>
              <td className="px-4 py-3">
                <OrderStatusBadge status={o.status} />
              </td>
              <td className="px-4 py-3 text-foreground">
                {o.shipment?.logisticsPartner?.name ?? (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-muted-foreground tabular-nums">
                {new Date(o.createdAt).toLocaleDateString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
