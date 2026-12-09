-- One active booking per attendee, event, and ticket tier.
-- Cancelled reservations may be booked again.
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_active_unique
  ON public.bookings(user_id, event_id, ticket_type_id)
  WHERE status <> 'cancelled';
