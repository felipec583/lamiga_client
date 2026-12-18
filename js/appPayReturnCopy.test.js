import assert from "node:assert/strict";
import test from "node:test";
import {
  APP_STRIPE_CANCEL_SUMMARY,
  APP_STRIPE_RETURN_SUMMARY,
  isAppStripeReturn,
} from "./appPayReturnCopy.js";

test("from=app is detected", () => {
  assert.equal(isAppStripeReturn(new URLSearchParams("from=app&order_id=1")), true);
  assert.equal(isAppStripeReturn(new URLSearchParams("order_id=1")), false);
});

test("summary tells the user to return to the app", () => {
  assert.match(APP_STRIPE_RETURN_SUMMARY, /app/i);
  assert.match(APP_STRIPE_RETURN_SUMMARY, /Consultar mi último pedido/i);
});

test("cancel summary mentions the app", () => {
  assert.match(APP_STRIPE_CANCEL_SUMMARY, /app/i);
});