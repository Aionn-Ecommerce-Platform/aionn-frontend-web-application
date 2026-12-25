# Aionn Stripe Saved Card Payment Handler

Handler name: `vn.id.tuantranpro.stripe_tokenizer`

This payment handler lets a UCP platform or AI agent pay an Aionn checkout with a
card the buyer has already saved in their Aionn account. The buyer adds cards
through the storefront (Stripe SetupIntent); the platform never sends raw card
details or Stripe PaymentMethod tokens to Aionn.

## Discovery config

The business advertises the handler in `/.well-known/ucp` under
`ucp.payment_handlers["vn.id.tuantranpro.stripe_tokenizer"]` with:

- `id`: `stripe_tokenizer`
- `version`: pinned UCP version
- `spec`: this document
- `schema`: `https://tuantranpro.id.vn/ucp/schemas/stripe-tokenizer.json`
- `available_instruments`: `[{ "type": "card" }]`
- `config`: `{ "provider": "stripe", "environment": "...", "credential_type": "saved_payment_method", "handler_id": "stripe_tokenizer" }`

The companion JSON Schema (`schema`, `stripe-tokenizer.json`) describes the
handler declaration: its `config` object under `properties.config` and the
`instrument` object a platform submits under `properties.instrument`.

## Instrument acquisition

The buyer adds and manages their cards on the storefront account page. UCP
clients obtain the saved payment method identifier through the MCP tool
`list_payment_methods`, which returns each card's `id`, `brand`, `last4`, and
`status`. The `id` is the saved payment method identifier used only as a tool
argument and is never echoed as a payment credential in responses.

## Completion

Submit the selected instrument in the checkout complete request:

```json
{
  "payment": {
    "instruments": [
      {
        "id": "instr_1",
        "handler_id": "stripe_tokenizer",
        "type": "card",
        "selected": true,
        "credential": {
          "type": "saved_payment_method",
          "id": "<saved payment method id>"
        }
      }
    ]
  }
}
```

Aionn's backend verifies that the saved card belongs to the authenticated buyer
and is verified before confirming a Stripe PaymentIntent. The credential is
forwarded once to the payment service and is never echoed in responses, errors,
logs, or persisted checkout session state. Cards that require 3D Secure return
`complete_in_progress` with a `continue_url`; cards without 3DS complete
immediately.
