import assert from "node:assert/strict";
import test from "node:test";
import { RECEIPT_LOAD_FAILURE_SUMMARY } from "./receiptFailureCopy.js";

test("the website tells an app payer to return to the app", () => {
  assert.match(RECEIPT_LOAD_FAILURE_SUMMARY, /vuelve a ella para ver el pedido/);
});