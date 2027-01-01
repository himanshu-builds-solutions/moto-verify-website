/* SETTINGS. This is the only file you need for everyday changes.
   Everybody who opens the website can read this file. Never write an email address,
   a password or a secret key in it, and no prices: customers get their quote on WhatsApp. */
window.MV_CONFIG = {
  // Your WhatsApp number: 91 first, then the ten digits, nothing else
  whatsapp: '918750001785',

  // When a customer can expect the quote. It is shown after a request was sent.
  // Write only what you can really keep, for example: 'usually within 30 minutes, 9 am to 8 pm'
  // Empty ('') means: nothing is promised.
  answer: '',

  // Until what hour (India, 24-hour clock) a visitor can still choose this part of the same day
  today: { Morning: 11, Afternoon: 15, Evening: 18 },

  // Where requests are saved. It works as soon as "server" is switched on (see the guide).
  // Until then, and whenever it can't be reached, the visitor sends the same request to you
  // on WhatsApp with one more tap, so nothing gets lost.
  server: 'https://zbzzabvrgczvjwyjysas.supabase.co/functions/v1/website-request',
};
