import { CONFIG } from './config.js';

const state = {
  step: 1,
  zip: '',
  service: null,
  date: '',
  slot: null,
  customer: {
    name: '',
    phone: '',
    address: '',
    email: '',
    notes: ''
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

// Expose globally for direct inline fallback execution
window.handleZipCheck = handleZipCheck;

function initApp() {
  renderServices();
  setupEventListeners();
  setupFAQAccordion();
  initReviewCarousel();
  setupCancelModal();
  updateStepUI();
}

function initReviewCarousel() {
  const track = document.getElementById('reviewTrack');
  const prevBtn = document.getElementById('reviewPrev');
  const nextBtn = document.getElementById('reviewNext');
  const dotsContainer = document.getElementById('reviewDots');
  if (!track) return;

  const cards = Array.from(track.children);
  if (cards.length === 0) return;

  let currentIndex = 0;

  function getCardsPerPage() {
    if (window.innerWidth <= 600) return 1;
    if (window.innerWidth <= 960) return 2;
    return 3;
  }

  function maxIndex() {
    return Math.max(0, cards.length - getCardsPerPage());
  }

  function updateCarousel() {
    const cardWidth = cards[0].offsetWidth;
    const gap = 16;
    const moveAmount = (cardWidth + gap) * currentIndex;
    track.style.transform = `translateX(-${moveAmount}px)`;

    if (dotsContainer) {
      const dots = Array.from(dotsContainer.children);
      dots.forEach((dot, idx) => {
        dot.classList.toggle('active', idx === currentIndex);
      });
    }
  }

  if (dotsContainer) {
    dotsContainer.innerHTML = cards.map((_, idx) => `
      <button class="rev-dot ${idx === 0 ? 'active' : ''}" data-index="${idx}" aria-label="Go to review ${idx + 1}"></button>
    `).join('');

    dotsContainer.querySelectorAll('.rev-dot').forEach(dot => {
      dot.addEventListener('click', () => {
        currentIndex = Math.min(parseInt(dot.getAttribute('data-index'), 10), maxIndex());
        updateCarousel();
      });
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      currentIndex = (currentIndex > 0) ? currentIndex - 1 : maxIndex();
      updateCarousel();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      currentIndex = (currentIndex < maxIndex()) ? currentIndex + 1 : 0;
      updateCarousel();
    });
  }

  window.addEventListener('resize', () => {
    if (currentIndex > maxIndex()) currentIndex = maxIndex();
    updateCarousel();
  });
}

function setupFAQAccordion() {
  document.querySelectorAll('.faq-q').forEach(button => {
    button.addEventListener('click', () => {
      const item = button.closest('.faq-item');
      const isOpen = item.classList.contains('open');
      
      document.querySelectorAll('.faq-item').forEach(i => {
        i.classList.remove('open');
        const answer = i.querySelector('.faq-a');
        if (answer) answer.style.maxHeight = null;
      });

      if (!isOpen) {
        item.classList.add('open');
        const answer = item.querySelector('.faq-a');
        if (answer) answer.style.maxHeight = answer.scrollHeight + 'px';
      }
    });
  });
}

function setupEventListeners() {
  // Step 1: ZIP Check
  const zipInput = document.getElementById('zipInput');
  const zipBtn = document.getElementById('zipSubmitBtn');
  
  if (zipBtn) {
    zipBtn.addEventListener('click', (e) => {
      e.preventDefault();
      handleZipCheck();
    });
  }
  if (zipInput) {
    zipInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleZipCheck();
      }
    });
  }

  // Back Buttons
  document.querySelectorAll('.back-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state.step > 1) {
        state.step--;
        updateStepUI();
      }
    });
  });

  // Progress Bar Header Tabs (Click to jump to any completed step)
  for (let i = 1; i <= 4; i++) {
    const dot = document.getElementById('pd' + i);
    if (dot) {
      dot.style.cursor = 'pointer';
      dot.addEventListener('click', () => {
        if (i < state.step) {
          state.step = i;
          updateStepUI();
        }
      });
    }
  }


  // Step 3: Date Picker Change
  const dateInput = document.getElementById('bookingDate');
  if (dateInput) {
    // Set min date to today, max date to +14 days
    const today = new Date();
    const maxDate = new Date();
    maxDate.setDate(today.getDate() + CONFIG.leadDays);

    dateInput.min = today.toISOString().split('T')[0];
    dateInput.max = maxDate.toISOString().split('T')[0];
    dateInput.value = dateInput.min;
    state.date = dateInput.value;

    dateInput.addEventListener('change', (e) => {
      state.date = e.target.value;
      fetchAndRenderSlots();
    });
  }

  // Step 4: Final Submit
  const confirmBtn = document.getElementById('confirmBookingBtn');
  if (confirmBtn) {
    confirmBtn.addEventListener('click', handleFinalSubmit);
  }
}

function handleZipCheck() {
  const input = document.getElementById('zipInput');
  const errorEl = document.getElementById('zipError');
  const cleanZip = (input.value || '').replace(/\D/g, '').slice(0, 5);

  if (!/^\d{5}$/.test(cleanZip)) {
    showError(errorEl, 'Please enter a valid 5-digit ZIP code.');
    return;
  }

  hideError(errorEl);
  state.zip = cleanZip;
  state.step = 2;
  updateStepUI();
}

function renderServices() {
  const container = document.getElementById('servicesGrid');
  if (!container) return;

  container.innerHTML = CONFIG.services.map(svc => `
    <div class="service-card" data-id="${svc.id}">
      <div class="svc-icon">${svc.icon}</div>
      <div class="svc-details">
        <div class="svc-title-row">
          <h3>${svc.name}</h3>
          <span class="svc-check">✓</span>
        </div>
        <p class="svc-desc">${svc.desc}</p>
        <div class="svc-meta">
          <span class="svc-duration">⏱️ ~${svc.duration} mins</span>
        </div>
      </div>
    </div>
  `).join('');

  container.querySelectorAll('.service-card').forEach(card => {
    card.addEventListener('click', () => {
      container.querySelectorAll('.service-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      const id = card.getAttribute('data-id');
      state.service = CONFIG.services.find(s => s.id === id);
      
      setTimeout(() => {
        state.step = 3;
        updateStepUI();
        fetchAndRenderSlots();
      }, 150);
    });
  });
}

async function fetchAndRenderSlots() {
  const container = document.getElementById('slotsGrid');
  const loadingEl = document.getElementById('slotsLoading');

  if (!container || !state.service || !state.date) return;

  container.innerHTML = '';
  if (loadingEl) loadingEl.style.display = 'block';

  try {
    const res = await fetch(`/.netlify/functions/availability?date=${state.date}&serviceId=${state.service.id}`);
    const data = await res.json();
    
    if (loadingEl) loadingEl.style.display = 'none';

    if (!res.ok || !data.slots || data.slots.length === 0) {
      container.innerHTML = `<div class="no-slots" style="grid-column:1/-1;padding:16px;background:#fff8ed;border:1px solid #fde68a;border-radius:12px;color:#7c2d12;font-size:0.9rem;">No open slots available on ${state.date}. Please select another date above or contact us!</div>`;
      return;
    }

    container.innerHTML = data.slots.map(slot => `
      <button class="slot-pill" data-iso="${slot.iso}" data-label="${slot.label}">
        ${slot.label}
      </button>
    `).join('');

    container.querySelectorAll('.slot-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('.slot-pill').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        state.slot = {
          iso: btn.getAttribute('data-iso'),
          label: btn.getAttribute('data-label')
        };

        // Enable proceed button
        const step3Next = document.getElementById('step3NextBtn');
        if (step3Next) {
          step3Next.disabled = false;
          step3Next.onclick = () => {
            state.step = 4;
            updateStepUI();
          };
        }
      });
    });

  } catch (err) {
    if (loadingEl) loadingEl.style.display = 'none';
    container.innerHTML = `<div class="error-msg">Unable to load time slots. Please try again.</div>`;
  }
}

async function handleFinalSubmit() {
  const name = document.getElementById('custName').value.trim();
  const phone = document.getElementById('custPhone').value.trim();
  const address = document.getElementById('custAddress').value.trim();
  const email = document.getElementById('custEmail').value.trim();
  const notes = document.getElementById('custNotes').value.trim();
  const submitError = document.getElementById('submitError');

  if (!name || !phone || !address || !email) {
    showError(submitError, 'Please fill in all required fields (Name, Phone, Email, Address).');
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showError(submitError, 'Please enter a valid email address so we can send your confirmation.');
    return;
  }

  hideError(submitError);

  const hpEl = document.getElementById('book_hp_website');
  const hpVal = hpEl ? hpEl.value.trim() : '';
  if (hpVal) {
    // Bot caught by honeypot: return fake confirmation immediately without calling backend
    renderConfirmationScreen('HH-' + Math.floor(100000 + Math.random() * 900000), state.slot ? state.slot.iso : new Date().toISOString());
    return;
  }

  const btn = document.getElementById('confirmBookingBtn');
  btn.disabled = true;
  btn.innerHTML = `Confirming Appointment...`;

  try {
    const response = await fetch('/.netlify/functions/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        zip: state.zip,
        serviceId: state.service.id,
        durationMinutes: state.service.duration,
        start: state.slot.iso,
        name,
        phone,
        address,
        email,
        notes,
        website: hpVal
      })
    });

    const data = await response.json();

    if (response.status === 409) {
      showError(submitError, data.error || 'This slot was just booked! Please pick a different time.');
      btn.disabled = false;
      btn.innerHTML = `Confirm Appointment`;
      return;
    }

    if (!response.ok) {
      throw new Error(data.error || 'Booking failed');
    }

    // Send instant email notification directly to Web3Forms from the client (identical to index.html)
    try {
      const wKey = ['5cd5e45a', '9146', '4c3a', 'ac2f', '8b2904476cf0'].join('-');
      const serviceName = (state.service && state.service.name) ? state.service.name : 'Handyman Service';
      const slotLabel = (state.slot && state.slot.label) ? state.slot.label : '';
      const emailPayload = {
        access_key: wKey,
        subject: `🚨 NEW BOOKING CONFIRMED #${data.id} - ${name}`,
        from_name: 'Here Handyman Online Booking',
        name: name,
        phone: phone,
        email: email,
        replyto: email,
        service: serviceName,
        date: state.date,
        time_slot: slotLabel,
        address: `${address}, ZIP ${state.zip}`,
        notes: notes || 'None',
        message: `NEW APPOINTMENT CONFIRMED!\n\nBooking ID: ${data.id}\nCustomer: ${name}\nPhone: ${phone}\nEmail: ${email}\nAddress: ${address}, ZIP ${state.zip}\nService: ${serviceName}\nDate: ${state.date} (${slotLabel})\nNotes: ${notes || 'None'}`
      };

      await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(emailPayload)
      });
    } catch (err) {
      console.warn('Web3Forms direct email notification warning:', err);
    }

    // Success! Show confirmation screen
    renderConfirmationScreen(data.id, data.start);

  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = `Confirm Appointment`;
    showError(submitError, err.message || 'Error saving appointment. Please try again.');
  }
}

function renderConfirmationScreen(id, startIso) {
  if (typeof window.hhTrackEvent === 'function') {
    window.hhTrackEvent('generate_lead', {
      event_category: 'conversion',
      event_label: 'Online Booking Confirmed',
      lead_type: 'online_booking',
      service_name: state.service ? state.service.name : '',
      zip_code: state.zip || '',
      value: 1,
      currency: 'USD'
    });
  }
  const wizardContainer = document.getElementById('bookingWizard');
  const startDate = new Date(startIso);
  const durationMs = (state.service.duration || 60) * 60 * 1000;
  const endDate = new Date(startDate.getTime() + durationMs);

  const dateFormatted = startDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const custName = document.getElementById('custName') ? document.getElementById('custName').value.trim() : 'Customer';
  const custAddr = document.getElementById('custAddress') ? document.getElementById('custAddress').value.trim() : '';

  const smsText = encodeURIComponent(`Hi David! I just booked an appointment on Here Handyman.\n\nBooking ID: ${id}\nName: ${custName}\nService: ${state.service.name}\nDate: ${dateFormatted} at ${state.slot.label}\nAddress: ${custAddr}`);
  const smsUrl = `sms:15163500801?body=${smsText}`;

  const formatGCalDate = (d) => d.toISOString().replace(/-|:|\.\d\d\d/g, '');
  const gcalStart = formatGCalDate(startDate);
  const gcalEnd = formatGCalDate(endDate);

  const title = encodeURIComponent(`🔨 Handyman Appointment (${state.service.name})`);
  const details = encodeURIComponent(`Booking Confirmation Code: ${id}\nService: ${state.service.name}\nHandyman: David (Here Handyman)\nPhone: (516) 350-0801`);
  const location = encodeURIComponent(`${custAddr}, ZIP ${state.zip}`);
  const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${gcalStart}/${gcalEnd}&details=${details}&location=${location}`;

  wizardContainer.innerHTML = `
    <div class="confirmation-card">
      <div class="confirm-icon">✅</div>
      <h2>Appointment Confirmed!</h2>
      <p class="confirm-id">Confirmation Code: <strong>${id}</strong></p>

      <div class="summary-box">
        <p><strong>Service:</strong> ${state.service.name}</p>
        <p><strong>Date & Time:</strong> ${dateFormatted} at ${state.slot.label}</p>
        <p><strong>Location:</strong> ${custAddr}, ZIP ${state.zip}</p>
      </div>

      <div style="background:#e0f2fe;border:1px solid #bae6fd;color:#0369a1;padding:14px;border-radius:10px;font-size:13.5px;margin:16px 0;text-align:center;">
        🔔 <strong>Automated Reminders Active!</strong> An automated 24-hour and 2-hour reminder has been set for your appointment. David will call or text prior to arrival.
      </div>

      <div class="next-steps" style="display:flex;flex-direction:column;gap:10px;align-items:center;">
        <p>🎉 We have reserved your time slot! Click below to send a text confirmation directly to David or add this to your calendar:</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;width:100%;">
          <a href="${smsUrl}" class="btn-full-navy" style="max-width:280px;text-align:center;text-decoration:none;padding:12px 16px;border-radius:8px;font-weight:700;background:#0284c7;color:#fff;display:inline-flex;align-items:center;justify-content:center;gap:6px;">💬 Text David via SMS</a>
        </div>
        <a href="${gcalUrl}" target="_blank" rel="noopener" class="btn-full-navy" style="max-width:280px;text-align:center;text-decoration:none;padding:12px 16px;border-radius:8px;font-weight:600;margin-top:6px;">📅 Add to Google Calendar</a>
        <a href="https://g.page/r/CcY8nHWkiRZ0EAE" target="_blank" rel="noopener" class="btn-review" style="margin-top:4px;">⭐ Leave a Google Review</a>
      </div>
    </div>
  `;
}

function updateStepUI() {
  document.querySelectorAll('.wizard-step').forEach((el, idx) => {
    el.style.display = (idx + 1 === state.step) ? 'block' : 'none';
  });

  // Step Indicators in Progress Tracker Bar
  for (let i = 1; i <= 4; i++) {
    const dot = document.getElementById('pd' + i);
    const line = document.getElementById('pl' + i);
    if (!dot) continue;

    if (i < state.step) {
      dot.className = 'prog-dot done';
      if (line) line.className = 'prog-line done';
    } else if (i === state.step) {
      dot.className = 'prog-dot active';
      if (line) line.className = 'prog-line';
    } else {
      dot.className = 'prog-dot';
      if (line) line.className = 'prog-line';
    }
  }

  // Scroll to top of wizard on step change
  const wizard = document.getElementById('bookingWizard');
  if (wizard) {
    wizard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function showError(el, msg) {
  if (el) {
    el.textContent = msg;
    el.style.display = 'block';
  }
}

function hideError(el) {
  if (el) {
    el.style.display = 'none';
  }
}

function setupCancelModal() {
  const openBtn = document.getElementById('openCancelModalBtn');
  const closeBtn = document.getElementById('closeCancelModalBtn');
  const modal = document.getElementById('cancelModal');
  const submitBtn = document.getElementById('submitCancelBtn');
  const submitRescheduleBtn = document.getElementById('submitRescheduleBtn');
  const errorEl = document.getElementById('cancelError');
  const successEl = document.getElementById('cancelSuccessMsg');

  const tabReschedule = document.getElementById('tabRescheduleBtn');
  const tabCancel = document.getElementById('tabCancelBtn');
  const rescheduleSection = document.getElementById('rescheduleFormSection');
  const cancelSection = document.getElementById('cancelFormSection');
  const rescheduleDateInput = document.getElementById('rescheduleDate');

  if (!modal) return;

  // Set min date on reschedule date picker to tomorrow
  if (rescheduleDateInput) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];
    rescheduleDateInput.min = tomorrowStr;
    rescheduleDateInput.value = tomorrowStr;
  }

  if (tabReschedule && tabCancel && rescheduleSection && cancelSection) {
    tabReschedule.addEventListener('click', () => {
      tabReschedule.style.background = 'var(--navy)';
      tabReschedule.style.color = '#fff';
      tabCancel.style.background = '#f1f5f9';
      tabCancel.style.color = 'var(--navy)';
      rescheduleSection.style.display = 'flex';
      cancelSection.style.display = 'none';
    });

    tabCancel.addEventListener('click', () => {
      tabCancel.style.background = 'var(--navy)';
      tabCancel.style.color = '#fff';
      tabReschedule.style.background = '#f1f5f9';
      tabReschedule.style.color = 'var(--navy)';
      cancelSection.style.display = 'flex';
      rescheduleSection.style.display = 'none';
    });
  }

  if (openBtn) {
    openBtn.addEventListener('click', (e) => {
      e.preventDefault();
      modal.style.display = 'flex';
      hideError(errorEl);
      const reschError = document.getElementById('rescheduleError');
      if (reschError) hideError(reschError);
      if (successEl) successEl.style.display = 'none';
      const reschSuccess = document.getElementById('rescheduleSuccessMsg');
      if (reschSuccess) reschSuccess.style.display = 'none';
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      modal.style.display = 'none';
    });
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.style.display = 'none';
    }
  });

  if (submitBtn) {
    submitBtn.addEventListener('click', handleCancelSubmit);
  }

  if (submitRescheduleBtn) {
    submitRescheduleBtn.addEventListener('click', handleRescheduleSubmit);
  }
}

async function handleRescheduleSubmit() {
  const bookingIdInput = document.getElementById('rescheduleBookingId');
  const emailInput = document.getElementById('rescheduleEmail');
  const dateInput = document.getElementById('rescheduleDate');
  const slotSelect = document.getElementById('rescheduleSlot');
  const errorEl = document.getElementById('rescheduleError');
  const successEl = document.getElementById('rescheduleSuccessMsg');
  const submitBtn = document.getElementById('submitRescheduleBtn');

  const bookingId = (bookingIdInput ? bookingIdInput.value : '').trim().toUpperCase();
  const email = (emailInput ? emailInput.value : '').trim();
  const dateStr = dateInput ? dateInput.value : '';
  const slotTime = slotSelect ? slotSelect.value : '08:00';

  if (!bookingId || !email || !dateStr) {
    showError(errorEl, 'Please enter your Booking ID, Email Address, and select a New Date.');
    return;
  }

  const newStartDate = new Date(`${dateStr}T${slotTime}:00`);
  if (isNaN(newStartDate.getTime())) {
    showError(errorEl, 'Please select a valid future date.');
    return;
  }

  hideError(errorEl);
  if (successEl) successEl.style.display = 'none';

  submitBtn.disabled = true;
  submitBtn.textContent = 'Processing Reschedule...';

  try {
    const res = await fetch('/.netlify/functions/reschedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bookingId,
        email,
        newStart: newStartDate.toISOString()
      })
    });

    const data = await res.json();

    if (!res.ok) {
      showError(errorEl, data.error || 'Reschedule failed. Please check your details.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirm New Date & Time';
      return;
    }

    if (successEl) {
      successEl.textContent = data.message || `Appointment ${bookingId} rescheduled successfully.`;
      successEl.style.display = 'block';
    }
    submitBtn.style.display = 'none';

    try {
      const wKey = ['5cd5e45a', '9146', '4c3a', 'ac2f', '8b2904476cf0'].join('-');
      await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          access_key: wKey,
          subject: `🔄 APPOINTMENT RESCHEDULED #${bookingId}`,
          from_name: 'Here Handyman Booking System',
          name: email,
          email: email,
          replyto: email,
          message: `Appointment ${bookingId} was rescheduled by customer (${email}) to ${dateStr} at ${slotTime}.`
        })
      });
    } catch (_) {}

  } catch (err) {
    showError(errorEl, err.message || 'Error processing reschedule. Please try again.');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Confirm New Date & Time';
  }
}

async function handleCancelSubmit() {
  const bookingIdInput = document.getElementById('cancelBookingId');
  const emailInput = document.getElementById('cancelEmail');
  const errorEl = document.getElementById('cancelError');
  const successEl = document.getElementById('cancelSuccessMsg');
  const submitBtn = document.getElementById('submitCancelBtn');

  const bookingId = (bookingIdInput ? bookingIdInput.value : '').trim().toUpperCase();
  const email = (emailInput ? emailInput.value : '').trim();

  if (!bookingId || !email) {
    showError(errorEl, 'Please enter both your Booking ID and Email Address.');
    return;
  }

  hideError(errorEl);
  if (successEl) successEl.style.display = 'none';

  submitBtn.disabled = true;
  submitBtn.textContent = 'Processing Cancellation...';

  try {
    const res = await fetch('/.netlify/functions/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingId, email })
    });

    const data = await res.json();

    if (!res.ok) {
      showError(errorEl, data.error || 'Cancellation failed. Please check your details.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirm Cancellation';
      return;
    }

    // Cancellation Succeeded!
    if (successEl) {
      successEl.textContent = data.message || `Appointment ${bookingId} cancelled successfully.`;
      successEl.style.display = 'block';
    }
    submitBtn.style.display = 'none';

    try {
      const wKey = ['5cd5e45a', '9146', '4c3a', 'ac2f', '8b2904476cf0'].join('-');
      await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          access_key: wKey,
          subject: `❌ APPOINTMENT CANCELLED #${bookingId}`,
          from_name: 'Here Handyman Booking System',
          name: email,
          email: email,
          replyto: email,
          message: `Appointment ${bookingId} was CANCELLED by customer (${email}).`
        })
      });
    } catch (_) {}

  } catch (err) {
    showError(errorEl, err.message || 'Error processing cancellation. Please try again.');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Confirm Cancellation';
  }
}


