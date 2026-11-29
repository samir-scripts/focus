// Test-only loopback feeds; use with a disposable Tauri app identifier and FOCUS_DATA_DIR.
import { createServer } from 'node:http';

const server = createServer((request, response) => {
  const local = `http://127.0.0.1:${server.address().port}`;
  console.log(request.method, request.url);
  if (request.url === '/article') {
    response.writeHead(200, { 'Content-Type': 'text/plain' }).end('Focus Reading keyboard activation fixture');
  } else if (request.url === '/rss') {
    response.writeHead(200, { 'Content-Type': 'application/rss+xml' }).end(`
<rss version="2.0"><channel><title>NASA</title><link>https://www.nasa.gov/</link><description>Local marks fixture</description>
<item><title>65 Years of Human Spaceflight at NASA Johnson</title><link>https://www.nasa.gov/history/</link><pubDate>Sun, 22 Nov 2026 10:00:00 GMT</pubDate></item>
<item><title>Observing the Solar System: A deliberately long headline to verify wrapping, source placement and focus at narrow widths and 200% zoom</title><link>https://science.nasa.gov/image-article/apod-2026-november-22-swirls-and-colors-on-jupiter-from-juno/</link><pubDate>Fri, 20 Nov 2026 10:00:00 GMT</pubDate></item>
</channel></rss>`);
  } else if (request.url === '/atom') {
    response.writeHead(200, { 'Content-Type': 'application/atom+xml' }).end(`
<feed xmlns="http://www.w3.org/2005/Atom"><title>Local Atom fixture</title><id>urn:focus:reading</id><link href="${local}/article"/><updated>2026-11-21T10:00:00Z</updated>
<entry><title>Local article: literal &lt;script&gt; stays text</title><id>urn:focus:article</id><link href="${local}/article"/><updated>2026-11-21T10:00:00Z</updated></entry></feed>`);
  } else response.writeHead(404).end();
});
server.listen(Number(process.argv[2] ?? 14917), '127.0.0.1', () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  console.log(JSON.stringify({ enabled: true, page: null, feeds: [{ url: `${base}/rss`, name: '' }, { url: `${base}/atom`, name: '' }] }));
});
