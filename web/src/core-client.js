// Cửa duy nhất từ giao diện web/ gọi vào lõi Prolog đã đóng gói (dist/core.js).
import { createKitchen } from "./core.js";

let kitchenPromise = null;

export function getKitchen() {
  if (!kitchenPromise) {
    kitchenPromise = createKitchen();
  }
  return kitchenPromise;
}
