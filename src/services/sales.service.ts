import { createClient } from "@/lib/supabase/server";

export type CheckoutItem = {
  product_id: string;
  quantity: number;
};

export type CheckoutPayload = {
  items: CheckoutItem[];
  orderType: "dine_in" | "takeaway";
  paymentMethod: "cash" | "qris" | "transfer";
  amountReceived?: number;
  discountAmount?: number;
  customerName?: string;
};

export async function checkoutSale(payload: CheckoutPayload) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("checkout_sale", {
    p_items: payload.items,
    p_order_type: payload.orderType,
    p_payment_method: payload.paymentMethod,
    p_amount_received: payload.amountReceived ?? null,
    p_discount_amount: payload.discountAmount ?? 0,
    p_customer_name: payload.customerName ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

export async function cancelSale(
  saleId: string,
  reason: string
) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("cancel_sale", {
    p_sale_id: saleId,
    p_reason: reason,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}