// ============================================================
// WEBSITE REQUEST (Supabase Edge Function, public)
//
// POST /functions/v1/website-request   a request for a quote, or for a callback
// GET  /functions/v1/website-request   is everything ready?
//
// Checks every field again (never trust a browser), refuses floods, saves the request
// in public.website_requests and, when the secrets NOTIFY_EMAIL and RESEND_API_KEY are
// set, emails it to the office. That email holds a link that opens WhatsApp with the
// quote already written: the office looks at the price and presses send.
//
// No price stands on the website or in this public file. For the written quote the office
// can keep its usual prices in the secrets PRICE_STANDARD, PRICE_PREMIUM and PRICE_USED.
//
// What the website does with the answer:
//   200 { ok, ref }   "We have your request", with this number
//   400 { error }     shows the error next to the form
//   anything else     offers to send the same request on WhatsApp
// ============================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const PREMIUM_BRANDS = ['Audi', 'BMW', 'Mercedes-Benz', 'Volvo'];
const ALSO_WRITTEN: Record<string, string[]> = { 'Mercedes-Benz': ['mercede', 'merc', 'benz'] };
const CITIES = ['Delhi', 'Gurgaon', 'Faridabad', 'Noida', 'Greater Noida', 'Ghaziabad'];
const CAR_TYPES = ['Hatchback', 'Sedan', 'SUV'];
const TIMES = ['Morning', 'Afternoon', 'Evening'];
const ARRIVES = ['This week', 'Next week', 'Later', "I don't know"];

// Floods. Whoever is refused here is offered WhatsApp by the website, so no customer is lost
const PER_SENDER_AN_HOUR = 15; // phones on one network can share an address
const PER_NUMBER_A_DAY = 6;
const ALL_AN_HOUR = 60;
const EMAILS_AN_HOUR = 30; // the rest is only saved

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
/** A whole number between two others, or null */
const whole = (v: unknown, from: number, to: number) => (typeof v === 'number' && Number.isInteger(v) && v >= from && v <= to ? v : null);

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
/** Where a request comes from. The first header is written by the network in front of this server, so a sender can't make it up. */
const addressOf = (h: Headers) => h.get('cf-connecting-ip')?.trim() || (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';

type Row = Record<string, string | number | boolean | null>;

/** The row to save, or a message saying what is wrong */
function check(b: Record<string, unknown>): { row: Row } | { error: string } {
  if (b.kind !== 'booking' && b.kind !== 'callback') return { error: 'Unknown form.' };
  const service = b.service === 'used' ? 'used' : 'new';
  const mobile = mobileOf(b.mobile);
  if (!mobile) return { error: 'Write your 10-digit mobile number.' };
  const typed = text(b.name, 80);
  const name = typed && typed.length > 1 ? typed : null;
  const make = text(b.make, 60);
  const model = text(b.model, 60);
  const carType = pick(CAR_TYPES, b.car_type);

  if (b.kind === 'callback') {
    return { row: { kind: 'callback', service, mobile, name, make, model, car_type: carType, call_time: pick(TIMES, b.call_time) ?? 'As soon as possible' } };
  }
  const city = pick(CITIES, b.city);
  const day = String(b.preferred_date ?? '');
  const arrives = service === 'new' && b.car_there === false ? pick(ARRIVES, b.arrives) : null;
  if (!name) return { error: 'Write your name.' };
  if (!make || !model) return { error: 'Choose the car.' };
  if (!carType) return { error: 'Choose the body type.' };
  if (!city) return { error: 'Choose one of our cities.' };
  const row: Row = { kind: 'booking', service, mobile, name, make, model, car_type: carType, city, area: text(b.area, 160) };

  if (service === 'new') {
    if (typeof b.car_there !== 'boolean') return { error: 'Tell us if the car is at the showroom already.' };
    row.car_there = b.car_there;
    if (!b.car_there) {
      if (!arrives) return { error: 'Choose when the car should arrive.' };
      return { row: { ...row, arrives } };
    }
  } else {
    const year = whole(b.year, 1950, Number(india().slice(0, 4)) + 1);
    if (!year) return { error: 'Choose the year of the car.' };
    if (typeof b.sell_help !== 'boolean') return { error: 'Choose how you want to sell the car.' };
    if (b.sell_help && b.may_show !== true) return { error: 'To help you, we have to show your car to buyers. Please say yes to that, or sell it yourself.' };
    Object.assign(row, { year, km: whole(b.km, 1, 999_999), sell_help: b.sell_help, may_show: b.sell_help });
  }
  if (!isDay(day) || day < india() || day > india(366)) return { error: 'Choose the day of the check again.' };
  return { row: { ...row, preferred_date: day, preferred_time: pick(TIMES, b.preferred_time) ?? 'Morning' } };
}

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
/** "Sunday 3 January" */
const dayOf = (r: Row) => {
  if (!r.preferred_date) return '';
  const part = (o: Intl.DateTimeFormatOptions) => new Date(`${r.preferred_date}T00:00:00Z`).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' });
  return `${part({ weekday: 'long' })} ${part({ day: 'numeric' })} ${part({ month: 'long' })}`;
};

/** The quote, ready to be sent on WhatsApp. Without a usual price there is a line to write it on. */
function quoteText(ref: string, r: Row) {
  const car = `${r.make} ${r.model}`;
  const usual = Number(Deno.env.get(r.service === 'used' ? 'PRICE_USED' : isPremium(car) ? 'PRICE_PREMIUM' : 'PRICE_STANDARD') || 0);
  const first = String(r.name).split(' ')[0];
  return [
    `Hello ${first}, this is Moto Verify. Thank you for your request ${ref}.`,
    '',
    `${r.service === 'used' ? `Inspection and report for your ${car} (${r.year})` : `PDI for your new ${car}`} in ${r.city}: ${usual > 0 ? rupees(usual) : '₹ ____'}`,
    'You pay after the check, by UPI or cash. Then you get the full report.',
    '',
    r.preferred_date ? `Does ${dayOf(r)}, in the ${String(r.preferred_time).toLowerCase()}, suit you?` : 'Please write to us here when the car has reached the showroom. Then we agree on the day.',
    ...(r.sell_help ? ['', 'You asked for help with selling. When can we call you about it?'] : []),
  ].join('\n');
}

const html = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function emailOffice(ref: string, r: Row) {
  const key = Deno.env.get('RESEND_API_KEY');
  const to = Deno.env.get('NOTIFY_EMAIL');
  if (!key || !to) return;
  const booking = r.kind === 'booking', used = r.service === 'used';
  const car = [r.make, r.model].filter(Boolean).join(' ');
  const number = `${String(r.mobile).slice(0, 5)} ${String(r.mobile).slice(5)}`;
  const facts = ([
    ['Service', booking ? (used ? 'Used car, report for selling' : 'Brand-new car, PDI') : 'Please call back'],
    ['Call', r.call_time],
    ['Name', r.name],
    [booking ? 'WhatsApp' : 'Mobile', `+91 ${number}`],
    ['Car', [car, r.car_type].filter(Boolean).join(', ')],
    ['Year', r.year],
    ['Driven', r.km && `${Number(r.km).toLocaleString('en-IN')} km`],
    ['Place', [r.area, r.city].filter(Boolean).join(', ')],
    ['When', r.car_there === false ? `The car is not at the showroom yet. Expected: ${String(r.arrives).toLowerCase().replace('i don', 'I don')}` : [dayOf(r), r.preferred_time].filter(Boolean).join(', ')],
    ['Selling', booking && used && (r.sell_help ? 'Wants our help. We may show the car, the report and its photos to buyers' : 'Sells it alone. We must not show the report to anybody')],
    ['Request number', ref],
  ] as [string, unknown][]).filter(([, v]) => v);
  const link = `https://wa.me/91${r.mobile}${booking ? `?text=${encodeURIComponent(quoteText(ref, r))}` : ''}`;
  const label = booking ? 'Open WhatsApp with the quote' : 'Open WhatsApp';
  const hint = booking ? 'The quote is already written. Check the price before you press send.' : '';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: Deno.env.get('MAIL_FROM') ?? 'Moto Verify website <onboarding@resend.dev>',
      to: [to],
      subject: booking ? `Quote, please: ${used ? 'used' : 'new'} ${car}, ${r.city}, ${r.car_there === false ? 'not there yet' : dayOf(r)}` : `Call back ${number}: ${String(r.call_time).toLowerCase()}`,
      text: `${facts.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${label}:\n${link}\n${hint}`.trim(),
      html: `<div style="font:16px/1.5 Arial,sans-serif;color:#0F172A"><table cellpadding="0" cellspacing="0">${facts.map(([k, v]) => `<tr><td style="padding:4px 18px 4px 0;color:#54627A;vertical-align:top">${html(k)}</td><td style="padding:4px 0;font-weight:bold">${html(v)}</td></tr>`).join('')}</table>`
        + `<p style="margin:24px 0 10px"><a href="${html(link)}" style="display:inline-block;padding:14px 22px;border-radius:12px;background:#0F7A41;color:#fff;font-weight:bold;text-decoration:none">${html(label)}</a></p><p style="margin:0;color:#54627A">${html(hint)}</p></div>`,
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
    const { error } = await db.from('website_requests').select('id, service').limit(1);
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

  const sender = await scramble(addressOf(req.headers), secret);
  const count = (hours: number) => db.from('website_requests').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - hours * 3600_000).toISOString());
  const [bySender, byNumber, all] = await Promise.all([count(1).eq('sender', sender), count(24).eq('mobile', checked.row.mobile as string), count(1)]);
  const bad = bySender.error ?? byNumber.error ?? all.error;
  if (bad) {
    console.error('Not saved', bad.message || 'the table can\'t be read');
    return reply(500, { error: 'Not saved.' });
  }
  const now = all.count ?? 0;
  if ((bySender.count ?? 0) >= PER_SENDER_AN_HOUR || (byNumber.count ?? 0) >= PER_NUMBER_A_DAY || now >= ALL_AN_HOUR) return reply(429, { error: 'Too many requests.' });

  const ref = makeRef();
  const { error } = await db.from('website_requests').insert({ ...checked.row, ref, sender });
  if (error) {
    console.error('Not saved', error.message);
    return reply(500, { error: 'Not saved.' });
  }
  try {
    if (now < EMAILS_AN_HOUR) await emailOffice(ref, checked.row);
  } catch (e) {
    console.error('Email not sent', e); // the request itself is saved
  }
  return reply(200, { ok: true, ref });
});
