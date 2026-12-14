const form = document.getElementById('contact-form');
const statusEl = document.getElementById('form-status');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = {
    name: form.name.value,
    email: form.email.value,
    phone: form.phone.value,
    subject: form.subject.value,
    message: form.message.value
  };

  statusEl.textContent = 'Sending...';
  try {
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (response.ok && data.ok) {
      statusEl.textContent = data.message;
      form.reset();
    } else {
      statusEl.textContent = data.error || 'Something went wrong.';
    }
  } catch (err) {
    statusEl.textContent = 'Network error. Please try again.';
  }
});
