# Aionn Cash on Delivery Payment Handler

Handler name: `vn.id.tuantranpro.cod`

Cash on delivery requires no credential. The platform submits a selected
instrument with `handler_id: "cod"` and `type: "cash"` in
`payment.instruments` when completing checkout. The backend places and approves
the order using its existing COD flow.
