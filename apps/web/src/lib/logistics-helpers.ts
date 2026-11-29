import { AssignmentStatus, OrderStatus } from "@afritrade/shared";
import type { LogisticsShipmentDto } from "@afritrade/hooks";

export function getShipmentAssignmentState(
  shipment: LogisticsShipmentDto,
): "PENDING" | "ACCEPTED" | "DECLINED" {
  const latest = shipment.assignments?.[0];
  if (latest) {
    if (
      latest.status === AssignmentStatus.ACTIVE ||
      latest.status === "PENDING"
    ) {
      return "PENDING";
    }
    if (latest.status === AssignmentStatus.ACCEPTED) {
      return "ACCEPTED";
    }
    if (
      latest.status === AssignmentStatus.DECLINED ||
      latest.status === AssignmentStatus.REPLACED
    ) {
      return "DECLINED";
    }
  }
  if (shipment.status === OrderStatus.LOGISTICS_ASSIGNED) {
    return "PENDING";
  }
  return "ACCEPTED";
}

export function getShipmentCorridorCodes(shipment: LogisticsShipmentDto): {
  origin: string;
  destination: string;
} {
  const origin =
    shipment.order?.seller?.country?.isoCode ||
    shipment.order?.seller?.country?.name ||
    "ORIG";
  const destination =
    shipment.order?.requirement?.destinationCountry?.isoCode ||
    shipment.order?.buyer?.country?.isoCode ||
    shipment.order?.requirement?.destinationCountry?.name ||
    shipment.order?.buyer?.country?.name ||
    "DEST";
  return { origin, destination };
}

export function getShipmentCargoSummary(shipment: LogisticsShipmentDto): string {
  const items = shipment.order?.items ?? [];
  if (items.length > 0) {
    return items
      .map(
        (item) =>
          `${item.quantity.toLocaleString()} × ${item.product?.name || "Commodity Lot"}`,
      )
      .join(", ");
  }
  const req = shipment.order?.requirement;
  if (req?.title) {
    const qty = req.quantity ? `${req.quantity.toLocaleString()} ` : "";
    const unit = req.unit?.label || req.unit?.code || "units";
    return `${req.title} (${qty}${unit})`;
  }
  return `Wholesale Trade Order #${shipment.orderId.slice(0, 8).toUpperCase()}`;
}
