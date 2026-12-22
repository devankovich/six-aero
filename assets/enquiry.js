// Menu button and enquiry form for the contact page.
//
// The form's data-endpoint decides how it sends:
//   "/api/contact"  posts to worker/index.js, which emails hello@six.aero
//   ""              no server: the visitor sends the prepared message from their own email app
{
  const MAIL = 'hello@six.aero';
  const LABELS = {
    name: 'Name', email: 'Email', phone: 'Phone', topic: 'About',
    message: 'Message',
  };

  document.documentElement.classList.add('js');
  const menu = document.querySelector('.menu');
  menu?.addEventListener('click', () => {
    const open = document.querySelector('header nav').classList.toggle('open');
    menu.setAttribute('aria-expanded', open);
  });

  const form = document.querySelector('form[data-endpoint]');
  if (form) {
    const endpoint = form.dataset.endpoint;
    const submit = form.querySelector('[type=submit]');
    const result = document.querySelector('.result');
    const started = Date.now();

    const values = () => {
      const all = Object.fromEntries(new FormData(form));
      for (const key in all) all[key] = all[key].trim();
      return all;
    };
    const text = () => {
      const v = values();
      const lines = Object.keys(LABELS).filter(k => v[k]).map(k => `${LABELS[k]}: ${v[k]}`);
      return `${form.dataset.opening}\n\n${lines.join('\n')}`;
    };
    // Every email link carries whatever has been typed so far.
    const links = () => {
      const body = encodeURIComponent(text());
      const subject = encodeURIComponent(form.dataset.subject);
      document.querySelectorAll('[data-send=email]').forEach(a => { a.href = `mailto:${MAIL}?subject=${subject}&body=${body}`; });
    };
    form.addEventListener('input', links);
    links();

    if (!endpoint) {
      submit.classList.add('hide');
      form.querySelector('[data-send=email]').classList.remove('hide');
    }
    // Links that leave the form must not skip its required fields.
    form.addEventListener('click', e => {
      if (e.target.closest('[data-send]') && !form.reportValidity()) e.preventDefault();
    });

    const show = state => {
      result.classList.remove('hide');
      result.classList.toggle('bad', state === 'bad');
      result.querySelectorAll('[data-state]').forEach(el => el.classList.toggle('hide', el.dataset.state !== state));
      result.focus();
    };

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!endpoint) return;
      const label = submit.textContent;
      submit.disabled = true;
      submit.textContent = 'Sending…';
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...values(), elapsed: Date.now() - started }),
          signal: AbortSignal.timeout(20000),
        });
        const answer = await res.json();
        if (!res.ok || !answer.ok) throw new Error(`HTTP ${res.status}`);
        form.reset();
        links();
        form.classList.add('hide');
        show('good');
      } catch {
        show('bad');
      } finally {
        submit.disabled = false;
        submit.textContent = label;
      }
    });
  }
}
