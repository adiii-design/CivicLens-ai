/**
 * CivicLens AI - Shared UI Utilities, Navigation & Logout
 */
(function (global) {
  'use strict';

  function getToastContainer() {
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }
    return container;
  }

  function showToast(message, type) {
    const container = getToastContainer();
    const toast = document.createElement('div');
    toast.className = `toast ${type ? 'toast--' + type : ''}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 4500);
  }

  function showPhaseNotice(featureName) {
    showToast(
      `${featureName} is scheduled for a future phase.`,
      'warning'
    );
  }

  function initLandingNavbar() {
    const navbar = document.getElementById('mainNavbar');
    const toggle = document.getElementById('navToggle');
    if (!navbar || !toggle) return;

    toggle.addEventListener('click', () => {
      const isOpen = navbar.classList.toggle('mobile-open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });

    navbar.querySelectorAll('.nav-link').forEach((link) => {
      link.addEventListener('click', () => {
        navbar.classList.remove('mobile-open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  function initPhaseActionButtons() {
    document.querySelectorAll('[data-phase-notice]').forEach((el) => {
      el.addEventListener('click', (event) => {
        event.preventDefault();
        const feature = el.getAttribute('data-phase-notice') || 'This feature';
        showPhaseNotice(feature);
      });
    });
  }

  function initLogoutButtons() {
    document.querySelectorAll('[data-logout]').forEach((btn) => {
      btn.addEventListener('click', async (event) => {
        event.preventDefault();
        if (global.CivicAPI && global.CivicAPI.logoutUser) {
          try {
            await global.CivicAPI.logoutUser();
          } catch (_) {
            // Proceed to login even if cookie already expired
          }
        }
        window.location.href = 'login.html';
      });
    });
  }

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
    }
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  function initModals() {
    document.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const backdrop = btn.closest('.modal-backdrop');
        if (backdrop) {
          backdrop.classList.remove('open');
          backdrop.setAttribute('aria-hidden', 'true');
        }
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (event) => {
        if (event.target === backdrop) {
          backdrop.classList.remove('open');
          backdrop.setAttribute('aria-hidden', 'true');
        }
      });
    });
  }

  async function initLandingStats() {
    const totalEl = document.getElementById('landingTotalReports');
    const resolvedEl = document.getElementById('landingResolvedReports');
    const activeEl = document.getElementById('landingActiveReports');
    const rateEl = document.getElementById('landingResolutionRate');
    const subtitleEl = document.getElementById('landingStatsSubtitle');

    if (!totalEl || !global.CivicAPI || !global.CivicAPI.getPublicStats) return;

    try {
      const res = await global.CivicAPI.getPublicStats();
      const d = (res && res.data) || {};
      const total = d.total || 0;
      const resolved = d.resolved || 0;
      const active = d.active || 0;
      const rate = total > 0 ? Math.round((resolved / total) * 100) : 0;

      totalEl.textContent = total;
      if (resolvedEl) resolvedEl.textContent = resolved;
      if (activeEl) activeEl.textContent = active;
      if (rateEl) rateEl.textContent = `${rate}%`;

      if (subtitleEl && res.connected === false) {
        subtitleEl.textContent = 'Database currently offline — live metrics will appear once connected.';
      }
    } catch (_) {
      if (subtitleEl) {
        subtitleEl.textContent = 'Unable to reach backend server for live metrics.';
      }
    }
  }

  function initProfileModal() {
    const triggers = document.querySelectorAll('[data-open-profile]');
    if (!triggers.length) return;

    function ensureProfileModal() {
      let backdrop = document.getElementById('userProfileModal');
      if (backdrop) return backdrop;

      backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.id = 'userProfileModal';
      backdrop.setAttribute('aria-hidden', 'true');
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.innerHTML = `
        <div class="modal">
          <div class="modal-header">
            <h3 class="modal-title">My CivicLens Profile</h3>
            <button type="button" class="modal-close" data-profile-close aria-label="Close profile modal">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div class="modal-body" id="userProfileModalBody">
            <p style="font-size:0.9rem;color:var(--color-text-muted);">Loading your profile...</p>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline btn-sm" data-profile-close>Close</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      backdrop.querySelectorAll('[data-profile-close]').forEach((btn) => {
        btn.addEventListener('click', () => closeModal('userProfileModal'));
      });
      backdrop.addEventListener('click', (event) => {
        if (event.target === backdrop) closeModal('userProfileModal');
      });

      return backdrop;
    }

    async function loadAndRenderProfile() {
      ensureProfileModal();
      const body = document.getElementById('userProfileModalBody');
      openModal('userProfileModal');

      if (!global.CivicAPI || !global.CivicAPI.getCurrentUser) {
        if (body) body.innerHTML = '<p style="color:var(--color-danger);">API client unavailable.</p>';
        return;
      }

      if (body) {
        body.innerHTML = '<p style="font-size:0.9rem;color:var(--color-text-muted);">Loading your profile from MongoDB...</p>';
      }

      try {
        const res = await global.CivicAPI.getCurrentUser();
        const user = res.data && res.data.user;
        if (!user) throw new Error('Profile data unavailable.');

        const createdText = user.createdAt
          ? new Date(user.createdAt).toLocaleDateString('en-IN', {
              year: 'numeric',
              month: 'short',
              day: '2-digit',
            })
          : '—';

        body.innerHTML = `
          <div class="detail-list" style="margin-bottom:16px;">
            <div class="detail-row">
              <span class="detail-key">Email Address</span>
              <span class="detail-val">${user.email}</span>
            </div>
            <div class="detail-row">
              <span class="detail-key">Role</span>
              <span class="detail-val" style="text-transform:capitalize;">${user.role || 'citizen'}</span>
            </div>
            <div class="detail-row">
              <span class="detail-key">Account Created</span>
              <span class="detail-val">${createdText}</span>
            </div>
            <div class="detail-row">
              <span class="detail-key">Total Complaints Submitted</span>
              <span class="detail-val"><strong>${user.totalComplaints ?? 0}</strong></span>
            </div>
          </div>
          <form id="profileUpdateForm" novalidate style="border-top:1px solid var(--color-border);padding-top:14px;">
            <div class="form-group">
              <label for="profileNameInput" class="form-label">Full Name</label>
              <input type="text" id="profileNameInput" class="form-control" value="${user.name || ''}" minlength="2" maxlength="100" required />
            </div>
            <div class="form-group">
              <label for="profilePhoneInput" class="form-label">Phone Number</label>
              <input type="tel" id="profilePhoneInput" class="form-control" value="${user.phone || ''}" required />
            </div>
            <button type="submit" class="btn btn-primary btn-sm" id="saveProfileBtn">Save Profile Changes</button>
          </form>
        `;

        const form = document.getElementById('profileUpdateForm');
        const nameInput = document.getElementById('profileNameInput');
        const phoneInput = document.getElementById('profilePhoneInput');
        const saveBtn = document.getElementById('saveProfileBtn');

        if (form) {
          form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const cleanName = nameInput.value.trim();
            const cleanPhone = phoneInput.value.trim();

            if (cleanName.length < 2 || cleanName.length > 100) {
              showToast('Full name must be between 2 and 100 characters.', 'warning');
              return;
            }
            if (!/^[+]?[\d\s()-]{8,16}$/.test(cleanPhone)) {
              showToast('Please enter a valid phone number.', 'warning');
              return;
            }

            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';

            try {
              const updateRes = await global.CivicAPI.updateProfile({
                name: cleanName,
                phone: cleanPhone,
              });
              const updated = updateRes.data && updateRes.data.user;
              if (updated) {
                const nameEl = document.getElementById('currentUserName');
                const welcomeEl = document.getElementById('welcomeUserName');
                const avatarEl = document.getElementById('currentUserAvatar');
                if (nameEl) nameEl.textContent = updated.name;
                if (welcomeEl) welcomeEl.textContent = `Welcome back, ${updated.name.split(' ')[0]}`;
                if (avatarEl) {
                  avatarEl.textContent = updated.name
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                }
              }
              showToast('Profile updated successfully.', 'success');
            } catch (error) {
              showToast(error.message || 'Failed to update profile.', 'danger');
            } finally {
              saveBtn.disabled = false;
              saveBtn.textContent = 'Save Profile Changes';
            }
          });
        }
      } catch (error) {
        if (error.status === 401) {
          closeModal('userProfileModal');
          window.location.href = 'login.html';
          return;
        }
        if (body) {
          body.innerHTML = `<p style="color:var(--color-danger);font-size:0.9rem;">${error.message || 'Unable to load profile.'}</p>`;
        }
      }
    }

    triggers.forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        loadAndRenderProfile();
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initLandingNavbar();
    initPhaseActionButtons();
    initLogoutButtons();
    initModals();
    initProfileModal();
    initLandingStats();
  });

  global.CivicUI = {
    showToast,
    showPhaseNotice,
    openModal,
    closeModal,
  };
})(window);
