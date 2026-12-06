/**
 * CivicLens AI - Authentication Page Controller (Phase 2)
 */
(function () {
  'use strict';

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const PHONE_REGEX = /^[+]?[\d\s()-]{8,16}$/;

  function setFieldError(input, errorEl, message) {
    if (!input || !errorEl) return;
    if (message) {
      input.classList.add('is-invalid');
      errorEl.textContent = message;
      errorEl.classList.add('visible');
    } else {
      input.classList.remove('is-invalid');
      errorEl.textContent = '';
      errorEl.classList.remove('visible');
    }
  }

  function initPasswordToggles() {
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-toggle-password');
        const input = document.getElementById(targetId);
        if (!input) return;

        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';
        btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
        btn.setAttribute('aria-pressed', String(isPassword));
      });
    });
  }

  function evaluatePasswordStrength(password) {
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
  }

  function initPasswordStrengthMeter() {
    const passwordInput = document.getElementById('registerPassword');
    const meter = document.getElementById('passwordStrengthMeter');
    if (!passwordInput || !meter) return;

    const bars = meter.querySelectorAll('.strength-bar');
    const label = meter.querySelector('.strength-text');
    const levels = [
      { text: 'Enter at least 8 characters', color: '#E2E8F0' },
      { text: 'Weak password', color: '#DC2626' },
      { text: 'Fair password', color: '#D97706' },
      { text: 'Good password', color: '#3157D5' },
      { text: 'Strong password', color: '#16A36A' },
    ];

    passwordInput.addEventListener('input', () => {
      const value = passwordInput.value;
      const score = value ? evaluatePasswordStrength(value) : 0;
      const level = levels[score];

      bars.forEach((bar, index) => {
        bar.style.backgroundColor = index < score ? level.color : '#E2E8F0';
      });
      if (label) {
        label.textContent = level.text;
        label.style.color = score > 0 ? level.color : '#5A6782';
      }
    });
  }

  function initLoginForm() {
    const form = document.getElementById('loginForm');
    if (!form) return;

    const emailInput = document.getElementById('loginEmail');
    const passwordInput = document.getElementById('loginPassword');
    const emailError = document.getElementById('loginEmailError');
    const passwordError = document.getElementById('loginPasswordError');
    const submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      let isValid = true;

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      if (!email || !EMAIL_REGEX.test(email)) {
        setFieldError(emailInput, emailError, 'Please enter a valid email address.');
        isValid = false;
      } else {
        setFieldError(emailInput, emailError, '');
      }

      if (!password) {
        setFieldError(passwordInput, passwordError, 'Please enter your password.');
        isValid = false;
      } else {
        setFieldError(passwordInput, passwordError, '');
      }

      if (!isValid || !window.CivicAPI) return;

      const originalLabel = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in...';

      try {
        const res = await window.CivicAPI.loginUser({ email, password });
        const user = res.data && res.data.user;
        if (res.data && res.data.token && window.CivicAPI.setSessionToken) {
          window.CivicAPI.setSessionToken(res.data.token);
        }

        if (window.CivicUI) {
          window.CivicUI.showToast('Signed in successfully. Redirecting...', 'success');
        }

        setTimeout(() => {
          if (user && user.role === 'admin') {
            window.location.href = 'admin.html';
          } else {
            window.location.href = 'dashboard.html';
          }
        }, 350);
      } catch (error) {
        if (window.CivicUI) {
          window.CivicUI.showToast(error.message || 'Sign in failed.', 'danger');
        }
        setFieldError(passwordInput, passwordError, error.message || 'Invalid credentials.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel;
      }
    });
  }

  function initRegisterForm() {
    const form = document.getElementById('registerForm');
    if (!form) return;

    const nameInput = document.getElementById('registerName');
    const emailInput = document.getElementById('registerEmail');
    const phoneInput = document.getElementById('registerPhone');
    const passwordInput = document.getElementById('registerPassword');
    const confirmInput = document.getElementById('registerConfirmPassword');
    const termsInput = document.getElementById('registerTerms');
    const submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      let isValid = true;

      if (!nameInput.value.trim() || nameInput.value.trim().length < 2) {
        setFieldError(nameInput, document.getElementById('registerNameError'), 'Enter your full name.');
        isValid = false;
      } else {
        setFieldError(nameInput, document.getElementById('registerNameError'), '');
      }

      if (!EMAIL_REGEX.test(emailInput.value.trim())) {
        setFieldError(emailInput, document.getElementById('registerEmailError'), 'Enter a valid email address.');
        isValid = false;
      } else {
        setFieldError(emailInput, document.getElementById('registerEmailError'), '');
      }

      if (!PHONE_REGEX.test(phoneInput.value.trim())) {
        setFieldError(phoneInput, document.getElementById('registerPhoneError'), 'Enter a valid phone number.');
        isValid = false;
      } else {
        setFieldError(phoneInput, document.getElementById('registerPhoneError'), '');
      }

      const pwd = passwordInput.value;
      if (pwd.length < 8 || !/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/\d/.test(pwd)) {
        setFieldError(
          passwordInput,
          document.getElementById('registerPasswordError'),
          'Use at least 8 characters with uppercase, lowercase, and a number.'
        );
        isValid = false;
      } else {
        setFieldError(passwordInput, document.getElementById('registerPasswordError'), '');
      }

      if (confirmInput.value !== pwd || !confirmInput.value) {
        setFieldError(
          confirmInput,
          document.getElementById('registerConfirmError'),
          'Passwords do not match.'
        );
        isValid = false;
      } else {
        setFieldError(confirmInput, document.getElementById('registerConfirmError'), '');
      }

      const termsError = document.getElementById('registerTermsError');
      if (!termsInput.checked) {
        if (termsError) {
          termsError.textContent = 'You must accept the terms and conditions.';
          termsError.classList.add('visible');
        }
        isValid = false;
      } else if (termsError) {
        termsError.textContent = '';
        termsError.classList.remove('visible');
      }

      if (!isValid || !window.CivicAPI) return;

      const originalLabel = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating account...';

      try {
        const res = await window.CivicAPI.registerUser({
          name: nameInput.value.trim(),
          email: emailInput.value.trim(),
          phone: phoneInput.value.trim(),
          password: pwd,
          confirmPassword: confirmInput.value,
        });

        if (res.data && res.data.token && window.CivicAPI.setSessionToken) {
          window.CivicAPI.setSessionToken(res.data.token);
        }

        if (window.CivicUI) {
          window.CivicUI.showToast('Account created! Redirecting to your dashboard...', 'success');
        }

        setTimeout(() => {
          window.location.href = 'dashboard.html';
        }, 450);
      } catch (error) {
        if (error.message && error.message.toLowerCase().includes('email')) {
          setFieldError(emailInput, document.getElementById('registerEmailError'), error.message);
        }
        if (window.CivicUI) {
          window.CivicUI.showToast(error.message || 'Registration failed.', 'danger');
        }
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initPasswordToggles();
    initPasswordStrengthMeter();
    initLoginForm();
    initRegisterForm();
  });
})();
