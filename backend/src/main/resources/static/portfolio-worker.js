'use strict';

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // Only handle opening the app. Authenticated API traffic stays on the network.
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      url.origin !== self.location.origin || url.pathname !== '/') return;

  event.respondWith(fetch(request, {cache: 'no-store'}).catch(() => new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Portfolio unavailable</title><main><h1>Portfolio is unavailable</h1>' +
    '<p>Connect to the private network or VPN, then try again.</p>' +
    '<a href="/">Try again</a></main></html>',
    {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}}
  )));
});
