// ============================================================
// WEBSITE REQUEST (Supabase Edge Function, public)
//
// POST /functions/v1/website-request   a booking or a callback request
// GET  /functions/v1/website-request   is everything ready?
//
// Checks every field again (never trust a browser), refuses floods, saves the request
// in public.website_requests and, when the secrets NOTIFY_EMAIL and RESEND_API_KEY are
// set, emails it to the office.
//
// What the website does with the answer:
//   200 { ok, ref }   "Your check is booked", with this number
//   400 { error }     shows the error next to the form
//   anything else     offers to send the same request on WhatsApp
// ============================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

// Keep these the same as website/config.js. The price is worked out here, never taken from the browser.
const STANDARD_PRICE = 1999;
const PREMIUM_PRICE = 4999;
const PREMIUM_BRANDS = ['Audi', 'BMW', 'Mercedes-Benz', 'Volvo'];

const ALSO_WRITTEN: Record<string, string[]> = { 'Mercedes-Benz': ['mercede', 'merc', 'benz'] };
const CITIES = ['Delhi', 'Gurgaon', 'Faridabad', 'Noida', 'Greater Noida', 'Ghaziabad'];
const CAR_TYPES = ['Hatchback', 'Sedan', 'SUV'];
const TIMES = ['Morning', 'Afternoon', 'Evening'];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/** Text on one line, without control characters; null when nothing is left. Too long is cut. */
const text = (v: unknown, max: number) => {
  // deno-lint-ignore no-control-regex
  const s = typeof v === 'string' ? v.replace(/[\s\u0000-\u001F\u007F\u200B-\u200F\u2028-\u202E\u2066-\u2069\uFEFF]+/g, ' ').trim() : '';
  return [...s].slice(0, max).join('').trim() || null;
};
const pick = (list: string[], v: unknown) => list.find((x) => x === v) ?? null;

/** The ten digits of a mobile number, or nothing. Understands +91, 0091, a leading 0 and Hindi digits. */
const mobileOf = (v: unknown) => {
  const d = String(v ?? '')
    .replace(/[०-९]/g, (x) => String(x.charCodeAt(0) - 0x966))
    .replace(/\D/g, '')
    .replace(/^0+(?=91\d{10}$)/, '')
    .replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(d) ? d : '';
};

/** True when a word of the car's name starts like a premium brand: "Audi A4", "mercedes c200" */
const words = (s: string) => ' ' + s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const isPremium = (car: string) => PREMIUM_BRANDS.some((b) => [words(b).trim(), ...(ALSO_WRITTEN[b] ?? [])].some((w) => words(car).includes(' ' + w)));

// No 0/O or 1/I, so the number can be read out on the phone
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeRef = () => 'MV-' + [...crypto.getRandomValues(new Uint8Array(6))].map((b) => LETTERS[b % 32]).join('');

/** A day in India, counted from today, as YYYY-MM-DD */
const india = (days = 0) => new Date(Date.now() + 5.5 * 3600_000 + days * 86400_000).toISOString().slice(0, 10);
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

async function scramble(value: string, secret: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret + '|' + value));
  return [...new Uint8Array(bytes)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

type Row = Record<string, string | number | null>;

/** The row to save, or a message saying what is wrong */
function check(b: Record<string, unknown>): { row: Row } | { error: string } {
  if (b.kind !== 'booking' && b.kind !== 'callback') return { error: 'Unknown form.' };
  const mobile = mobileOf(b.mobile);
  if (!mobile) return { error: 'Write your 10-digit mobile number.' };
  const typed = text(b.name, 80);
  const name = typed && typed.length > 1 ? typed : null;
  const make = text(b.make, 60);
  const model = text(b.model, 60);
  const carType = pick(CAR_TYPES, b.car_type);
  const price = make && model ? (isPremium(`${make} ${model}`) ? PREMIUM_PRICE : STANDARD_PRICE) : null;

  if (b.kind === 'callback') {
    return { row: { kind: 'callback', mobile, name, make, model, car_type: carType, price, call_time: pick(TIMES, b.call_time) ?? 'As soon as possible' } };
  }
  const city = pick(CITIES, b.city);
  const day = String(b.preferred_date ?? '');
  if (!name) return { error: 'Write your name.' };
  if (!make || !model) return { error: 'Choose the car.' };
  if (!carType) return { error: 'Choose the body type.' };
  if (!city) return { error: 'Choose one of our cities.' };
  if (!isDay(day) || day < india() || day > india(366)) return { error: 'Choose the day of the check again.' };
  return { row: { kind: 'booking', mobile, name, make, model, car_type: carType, price, city, area: text(b.area, 160), preferred_date: day, preferred_time: pick(TIMES, b.preferred_time) } };
}

async function emailOffice(ref: string, r: Row) {
  const key = Deno.env.get('RESEND_API_KEY');
  const to = Deno.env.get('NOTIFY_EMAIL');
  if (!key || !to) return;
  const car = [r.make, r.model].filter(Boolean).join(' ');
  const number = `${String(r.mobile).slice(0, 5)} ${String(r.mobile).slice(5)}`;
  const day = r.preferred_date && new Date(`${r.preferred_date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const lines = [
    ['Mobile', `+91 ${number}`], ['Call', r.call_time], ['Name', r.name], ['Car', [car, r.car_type].filter(Boolean).join(', ')], ['Price', r.price && `Rs ${Number(r.price).toLocaleString('en-IN')}`],
    ['Place', [r.area, r.city].filter(Boolean).join(', ')], ['When', [day, r.preferred_time].filter(Boolean).join(', ')], ['Booking number', ref],
  ].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: Deno.env.get('MAIL_FROM') ?? 'Moto Verify website <onboarding@resend.dev>',
      to: [to],
      subject: r.kind === 'callback' ? `Call back ${number}: ${String(r.call_time).toLowerCase()}` : `New booking: ${car}, ${r.city}, ${day}`,
      text: `${lines.join('\n')}\n\nWhatsApp: https://wa.me/91${r.mobile}`,
    }),
    signal: AbortSignal.timeout(8000), // the customer is waiting for the answer
  });
  if (!res.ok) console.error('Email not sent', res.status, await res.text());
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const db = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false, autoRefreshToken: false } });

  if (req.method === 'GET') {
    const { error } = await db.from('website_requests').select('id').limit(1);
    return error ? reply(503, { ok: false, error: 'The table is not there yet.' }) : reply(200, { ok: true, email: !!(Deno.env.get('RESEND_API_KEY') && Deno.env.get('NOTIFY_EMAIL')) });
  }
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });

  const raw = await req.text();
  if (raw.length > 8000) return reply(413, { error: 'Too long.' });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
  } catch {
    return reply(422, { error: 'Not a form.' });
  }

  // A hidden field people never see; only form-filling robots write in it.
  // Should it ever be a person after all, the website offers WhatsApp.
  if (body.topic) return reply(422, { error: 'Not saved.' });

  const checked = check(body);
  if ('error' in checked) return reply(400, { error: checked.error });

  // Floods: 15 an hour from one connection (phones on one network can share it), 6 a day for one number
  const sender = await scramble((req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown', secret);
  const since = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();
  const [bySender, byNumber] = await Promise.all([
    db.from('website_requests').select('id', { count: 'exact', head: true }).eq('sender', sender).gte('created_at', since(1)),
    db.from('website_requests').select('id', { count: 'exact', head: true }).eq('mobile', checked.row.mobile).gte('created_at', since(24)),
  ]);
  if (bySender.error || byNumber.error) {
    console.error('Not saved', bySender.error?.message || byNumber.error?.message || 'the table can\'t be read');
    return reply(500, { error: 'Not saved.' });
  }
  if ((bySender.count ?? 0) >= 15 || (byNumber.count ?? 0) >= 6) return reply(429, { error: 'Too many requests.' });

  const ref = makeRef();
  const { error } = await db.from('website_requests').insert({ ...checked.row, ref, sender });
  if (error) {
    console.error('Not saved', error.message);
    return reply(500, { error: 'Not saved.' });
  }
  try {
    await emailOffice(ref, checked.row);
  } catch (e) {
    console.error('Email not sent', e); // the request itself is saved
  }
  return reply(200, { ok: true, ref });
});
