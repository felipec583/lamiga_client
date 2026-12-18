export const APP_STRIPE_RETURN_SUMMARY =
  "Pago registrado en Stripe. Cierra esta ventana, vuelve a la app La Miga y toca «Consultar mi último pedido» en el carrito para ver tu pedido.";

export const APP_STRIPE_CANCEL_SUMMARY =
  "Pago cancelado. Cierra esta ventana y vuelve a la app La Miga para revisar tu carrito.";

export function isAppStripeReturn(searchParams) {
  return searchParams.get("from") === "app";
}