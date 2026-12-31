/* SETTINGS. This is the only file you need for everyday changes.
   Everybody who opens the website can read this file. Never write an email address,
   a password or a secret key in it. */
window.MV_CONFIG = {
  // Your WhatsApp number: 91 first, then the ten digits, nothing else
  whatsapp: '918750001785',

  // The final price in rupees. A visitor sees it only after choosing brand, model and body type.
  standardPrice: 1999,
  premiumPrice: 4999,
  premiumBrands: ['Audi', 'BMW', 'Mercedes-Benz', 'Volvo'],

  // Until what hour (India, 24-hour clock) a visitor can still choose this part of the same day
  today: { Morning: 11, Afternoon: 15, Evening: 18 },

  // Where bookings and callback requests are saved. It works as soon as "server" is switched on
  // (see the guide). Until then, and whenever it can't be reached, the visitor sends the same
  // request to you on WhatsApp with one more tap, so nothing gets lost.
  server: 'https://zbzzabvrgczvjwyjysas.supabase.co/functions/v1/website-request',
};
