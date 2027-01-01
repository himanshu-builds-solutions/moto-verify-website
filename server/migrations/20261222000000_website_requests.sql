-- ============================================================
-- REQUESTS FROM THE WEBSITE: QUOTES AND CALLBACKS
--
-- One row per form sent from the Moto Verify website, for both
-- services: a brand-new car (PDI at the showroom) and a used car
-- (report for selling). The public can't read or change this table:
-- the "website-request" function checks each form and saves it. Only
-- the office login can read the rows and move them along:
-- NEW, QUOTED, CONFIRMED, DONE, CLOSED.
-- ============================================================

create table public.website_requests (
  id uuid primary key default gen_random_uuid(),
  -- What the customer is told, e.g. MV-7F3K2Q
  ref text not null unique check (ref ~ '^MV-[A-Z2-9]{6}$'),
  kind text not null check (kind in ('booking', 'callback')),
  service text not null check (service in ('new', 'used')),

  -- Filled in by the office. No price stands on the website, the quote goes out on WhatsApp
  status text not null default 'NEW' check (status in ('NEW', 'QUOTED', 'CONFIRMED', 'DONE', 'CLOSED')),
  quote integer check (quote between 0 and 1000000),
  note text,

  mobile text not null check (mobile ~ '^[6-9][0-9]{9}$'),
  -- A callback needs only the number
  name text check (length(trim(name)) between 2 and 80),
  call_time text check (call_time in ('As soon as possible', 'Morning', 'Afternoon', 'Evening')),

  make text check (length(make) <= 60),
  model text check (length(model) <= 60),
  car_type text check (car_type in ('Hatchback', 'Sedan', 'SUV')),
  city text check (length(city) <= 60),
  -- The showroom of a new car, or the place where a used car stands
  area text check (length(area) <= 160),
  preferred_date date,
  preferred_time text check (preferred_time in ('Morning', 'Afternoon', 'Evening')),

  -- Only a new car: has it reached the showroom? If not, when should it arrive?
  car_there boolean,
  arrives text check (arrives in ('This week', 'Next week', 'Later', 'I don''t know')),

  -- Only a used car. may_show: the customer said yes to showing the car, the report and its photos to buyers
  year integer check (year between 1950 and 2100),
  km integer check (km between 0 and 999999),
  sell_help boolean,
  may_show boolean,

  -- A scrambled form of the sender's address, only to stop floods of forms
  sender text,
  created_at timestamptz not null default now(),

  constraint website_requests_complete check (
    (kind = 'callback' and call_time is not null)
    or (kind = 'booking' and name is not null and make is not null and model is not null and car_type is not null and city is not null
        and ((service = 'new' and car_there is not null and (preferred_date is not null or (not car_there and arrives is not null)))
          or (service = 'used' and year is not null and preferred_date is not null and sell_help is not null and may_show is not null)))
  ),
  -- Help with selling means that buyers get to see the car. Without that yes, nothing may be shown
  constraint website_requests_may_show check (not coalesce(sell_help, false) or may_show)
);
create index website_requests_new_idx on public.website_requests (status, created_at desc);
create index website_requests_time_idx on public.website_requests (created_at desc);
create index website_requests_sender_idx on public.website_requests (sender, created_at desc);
create index website_requests_mobile_idx on public.website_requests (mobile, created_at desc);

alter table public.website_requests enable row level security;

create policy "website_requests: office reads" on public.website_requests
  for select to authenticated using (public.is_owner());
create policy "website_requests: office updates" on public.website_requests
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

revoke all on public.website_requests from anon, authenticated;
grant select on public.website_requests to authenticated;
grant update (status, quote, note) on public.website_requests to authenticated;
grant select, insert on public.website_requests to service_role;
