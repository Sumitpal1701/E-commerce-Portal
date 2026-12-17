## E-commerce portal

The customer storefront supports product browsing, a persistent shopping cart,
cash-on-delivery checkout, and order tracking. Admin accounts can view customer
accounts, manage order fulfilment, and see order and delivered-revenue metrics
on the dashboard. Admins can also add products from the dashboard's **Add
product** section. Revenue is counted only after an order is marked delivered.

Run `npm run start:dev` from `backend/` and `npm run dev` from `frontend/`.
The storefront uses `http://127.0.0.1:5000/api/v1` by default; set
`NEXT_PUBLIC_API_URL` in `frontend/.env.local` to override it.

```bash
# In backend/
npm run start:dev

# In frontend/
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) after the development server
starts. Create a customer account to shop; promote an account to admin with
`backend/scripts/setup-store.mjs` to access store management pages.
