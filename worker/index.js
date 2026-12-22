// Receives the website's enquiry form at /api/contact and emails it to hello@six.aero.
// Nothing is stored. If the email cannot be sent, the page is told so and offers the visitor their own email app.

const TO = 'hello@six.aero';
const FROM = { email: 'enquiries@web.six.aero', name: 'Six Aero website' };
const FIELDS = {
  name: ['Name', 100], email: ['Email', 200], phone: ['Phone', 60], topic: ['About', 60],
  message: ['Message', 5000],
};
const MAX_BODY = 20000;

const reply = (status, body) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const oneLine = s => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/contact') return new Response('Not found', { status: 404 });
    if (request.method !== 'POST') return reply(405, { ok: false, error: 'method' });
    // Browsers always send Origin on a POST, so this keeps other sites from using the form.
    if (request.headers.get('Origin') !== url.origin) return reply(403, { ok: false, error: 'origin' });

    const { success } = await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
    if (!success) return reply(429, { ok: false, error: 'busy' });

    let data;
    try {
      const raw = await request.text();
      if (raw.length > MAX_BODY) return reply(413, { ok: false, error: 'size' });
      data = JSON.parse(raw);
    } catch {
      return reply(400, { ok: false, error: 'format' });
    }
    if (!data || typeof data !== 'object') return reply(400, { ok: false, error: 'format' });

    const values = {};
    for (const [key, [, max]] of Object.entries(FIELDS)) {
      const value = typeof data[key] === 'string' ? data[key].trim() : '';
      if (value.length > max) return reply(400, { ok: false, error: key });
      values[key] = key === 'message' ? value : oneLine(value);
    }
    if (!values.name) return reply(400, { ok: false, error: 'name' });
    if (!/^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(values.email)) return reply(400, { ok: false, error: 'email' });
    if (!values.message) return reply(400, { ok: false, error: 'message' });

    // Suspected robots (hidden field filled, or sent within 2 seconds) are still delivered, but marked.
    const suspect = Boolean(data.website) || !(data.elapsed > 2000);
    const lines = Object.entries(FIELDS).filter(([key]) => values[key])
      .map(([key, [label]]) => (key === 'message' ? `\n${label}:\n${values[key]}` : `${label}: ${values[key]}`));

    try {
      await env.EMAIL.send({
        from: FROM,
        to: TO,
        replyTo: { email: values.email, name: values.name },
        subject: `${suspect ? '[Possible spam] ' : ''}Website enquiry: ${values.name}`,
        text: `${lines.join('\n')}\n\n--\nSent from the form on six.aero. Replying goes to the sender.`,
      });
    } catch (error) {
      console.error('Enquiry email failed', error?.code ?? '', error?.message ?? error);
      return reply(502, { ok: false, error: 'email' });
    }
    return reply(200, { ok: true });
  },
};
