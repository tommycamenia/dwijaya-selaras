const form = document.querySelector('#rfq');
const status = document.querySelector('#status');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true; status.textContent = 'Mengirim…';
  try {
    const payload = { ...Object.fromEntries(new FormData(form)), kind: 'parts', topic: 'material-handling' };
    const response = await fetch('/api/sales/requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    if (!response.ok) throw new Error('send failed');
    const result = await response.json();
    status.textContent = `Permintaan diterima. Nomor referensi: ${result.id}`;
    form.reset();
  } catch { status.textContent = 'Permintaan belum terkirim. Silakan coba lagi atau hubungi kami melalui telepon atau email.'; }
  finally { button.disabled = false; }
});
