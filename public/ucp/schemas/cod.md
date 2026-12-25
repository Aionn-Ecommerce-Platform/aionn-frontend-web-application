# Aionn Cash on Delivery Payment Handler

Handler name: `vn.id.tuantranpro.cod`

The companion JSON Schema (`schema`, `cod.json`) describes the handler
declaration: its `config` object under `properties.config` and the `instrument`
object a platform submits under `properties.instrument`.

Cash on delivery requires no credential. The platform submits a selected
instrument with `handler_id: "cod"` and `type: "cash"` in
`payment.instruments` when completing checkout. The backend places and approves
the order using its existing COD flow.
