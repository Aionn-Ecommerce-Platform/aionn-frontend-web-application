# Aionn VNPay Payment Handler

Handler name: `vn.id.tuantranpro.vnpay`

This payment handler lets a UCP platform or AI agent pay an Aionn checkout
through VNPay's hosted payment page. No payment credential is collected by the
platform or sent to Aionn.

## Discovery config

The business advertises the handler in `/.well-known/ucp` under
`ucp.payment_handlers["vn.id.tuantranpro.vnpay"]` with:

- `id`: `vnpay`
- `version`: pinned UCP version
- `spec`: this document
- `schema`: `https://tuantranpro.id.vn/ucp/schemas/vnpay.json`
- `available_instruments`: `[{ "type": "bank" }]`
- `config`: `{ "provider": "vnpay", "credential_type": "vnpay_redirect", "handler_id": "vnpay" }`

The companion JSON Schema (`schema`, `vnpay.json`) describes the handler
declaration: its `config` object under `properties.config` and the `instrument`
object a platform submits under `properties.instrument`.

## Completion

Submit the selected instrument in the checkout complete request:

```json
{
  "payment": {
    "instruments": [
      {
        "id": "instr_vnpay_1",
        "handler_id": "vnpay",
        "type": "bank",
        "selected": true
      }
    ]
  }
}
```

Aionn places the order with backend `paymentMethodId=vnpay` and initiates a
VNPay payment for the order. Because VNPay is a hosted redirect flow, Complete
Checkout returns `200 OK` with `status: "complete_in_progress"` and
`continue_url` set to the signed VNPay payment URL. `order` is not returned
until the payment is confirmed.

## Buyer handoff

The platform or agent presents `continue_url` to the buyer in a browser-capable
surface (new tab, embedded browser, or link/QR handoff for the buyer). The buyer
completes payment on VNPay's page (domestic ATM/QR, bank account, or
international card with OTP). VNPay then calls Aionn's return/IPN endpoints,
which confirm or fail the payment and update the order.

While the payment is pending, poll Get Checkout
(`GET /ucp/v1/checkout-sessions/{id}`):

- `PAID` moves the checkout to `completed` with `order.id` and `permalink_url`.
- `FAILED` / `CANCELED` moves the checkout to `canceled`; the backend
  `PaymentFailed` flow cancels the order and releases stock and vouchers.
- Unpaid sessions expire when the VNPay payment expires (15 minutes by default)
  plus a 5-minute safety grace; after that window the pending payment is marked
  timed out and the order is cancelled.

See the Stripe 3DS section for the same `complete_in_progress` + `continue_url`
pattern; VNPay does not emit a `dev.ucp.common.payment.three_ds_challenge`
Action because the hosted page handles the entire payment interaction.
