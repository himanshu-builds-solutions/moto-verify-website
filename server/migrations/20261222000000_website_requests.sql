-- ============================================================
-- BOOKINGS AND CALLBACK REQUESTS FROM THE WEBSITE
--
-- One row per form sent from the Moto Verify website. The public can't
-- read or change this table: the "website-request" function checks each
-- form and saves it. Only the office login can read the rows and move
-- them along (NEW, CONTACTED, BOOKED, CLOSED).
-- ============================================================

create table public.website_requests (
  id uuid primary key default gen_random_uuid(),
  -- What the customer is told, e.g. MV-7F3K2Q
  ref text not null unique check (ref ~ '^MV-[A-Z2-9]{6}$'),
  kind text not null check (kind in ('booking', 'callback')),
  status text not null default 'NEW' check (status in ('NEW', 'CONTACTED', 'BOOKED', 'CLOSED')),
  note text,

  mobile text not null check (mobile ~ '^[6-9][0-9]{9}$'),
  -- A callback needs only the number
  name text check (length(trim(name)) between 2 and 80),
  call_time text check (call_time in ('As soon as possible', 'Morning', 'Afternoon', 'Evening')),
  message text check (length(message) <= 1000),

  make text check (length(make) <= 60),
  model text check (length(model) <= 60),
  car_type text check (car_type in ('Hatchback', 'Sedan', 'SUV')),
  -- In rupees, worked out by the server from the brand
  price integer check (price between 0 and 1000000),
  city text check (length(city) <= 60),
  area text check (length(area) <= 160),
  preferred_date date,
  preferred_time text check (preferred_time in ('Morning', 'Afternoon', 'Evening')),

  -- A scrambled form of the sender's address, only to stop floods of forms
  sender text,
  created_at timestamptz not null default now(),

  constraint website_requests_complete check (
    (kind = 'callback' and call_time is not null)
    or (kind = 'booking' and name is not null and make is not null and model is not null
        and car_type is not null and price is not null and city is not null and preferred_date is not null)
  )
);
create index website_requests_new_idx on public.website_requests (status, created_at desc);
create index website_requests_sender_idx on public.website_requests (sender, created_at desc);
create index website_requests_mobile_idx on public.website_requests (mobile, created_at desc);

alter table public.website_requests enable row level security;

create policy "website_requests: office reads" on public.website_requests
  for select to authenticated using (public.is_owner());
create policy "website_requests: office updates" on public.website_requests
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

revoke all on public.website_requests from anon, authenticated;
grant select on public.website_requests to authenticated;
grant update (status, note) on public.website_requests to authenticated;
grant select, insert on public.website_requests to service_role;
