-- POS credit bills: the bill and the goods go out now, the payment comes later.
-- The sale keeps payment_method = 'credit' for its whole life. Each collection
-- is stored in sale_payments and also booked as income on its own day, so the
-- money only enters cash / bank when it is actually received.

-- 1) 'credit' payment method for bills paid later.
DO $$
BEGIN
