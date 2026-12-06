/**
 * CivicLens AI - Report Issue Form, AI Analysis, Priority & Similarity (Phase 3)
 */
(function () {
  'use strict';

  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function ensureAuthenticated() {
    if (!window.CivicAPI) return null;
    try {
      const res = await window.CivicAPI.getCurrentUser();
      return res.data && res.data.user;
    } catch (error) {
      if (error.status === 401) {
        window.location.href = 'login.html';
      }
      return null;
    }
  }

  async function initReportPage() {
    const form = document.getElementById('reportIssueForm');
    if (!form) return;

    await ensureAuthenticated();

    const titleInput = document.getElementById('issueTitle');
    const categoryInput = document.getElementById('issueCategory');
    const locationInput = document.getElementById('issueLocation');
    const latInput = document.getElementById('issueLatitude');
    const lngInput = document.getElementById('issueLongitude');
    const descriptionInput = document.getElementById('issueDescription');
    const fileInput = document.getElementById('issuePhoto');
    const dropzone = document.getElementById('uploadDropzone');
    const previewBox = document.getElementById('imagePreviewBox');
    const previewImg = document.getElementById('imagePreviewImg');
    const fileNameEl = document.getElementById('imageFileName');
    const fileSizeEl = document.getElementById('imageFileSize');
    const removeBtn = document.getElementById('removeImageBtn');
    const sampleLocationBtn = document.getElementById('sampleLocationBtn');
    const submitBtn = document.getElementById('submitReportBtn');
    const confirmationBox = document.getElementById('submissionConfirmation');
    const generatedIdEl = document.getElementById('generatedComplaintId');

    // Phase 3 AI elements
    const analyzeAiBtn = document.getElementById('analyzeAiBtn');
    const aiLoadingBox = document.getElementById('aiLoadingBox');
    const aiUnavailableBanner = document.getElementById('aiUnavailableBanner');
    const aiResultCard = document.getElementById('aiResultCard');
    const aiModeBadge = document.getElementById('aiModeBadge');
    const aiDetectedCategory = document.getElementById('aiDetectedCategory');
    const aiConfidenceText = document.getElementById('aiConfidenceText');
    const aiUncertaintyNote = document.getElementById('aiUncertaintyNote');
    const confirmAiBtn = document.getElementById('confirmAiCategoryBtn');
    const changeAiBtn = document.getElementById('changeAiCategoryBtn');

    // Text AI analysis elements
    const analyzeTextBtn = document.getElementById('analyzeTextBtn');
    const aiTextResultBox = document.getElementById('aiTextResultBox');
    const aiTextSummary = document.getElementById('aiTextSummary');
    const aiTextSuggestedCat = document.getElementById('aiTextSuggestedCat');

    // Priority & Similarity elements
    const priorityBadge = document.getElementById('suggestedPriorityBadge');
    const priorityReasonEl = document.getElementById('suggestedPriorityReason');
    const similarCard = document.getElementById('similarIssuesCard');
    const similarList = document.getElementById('similarIssuesList');

    let selectedFile = null;
    let aiState = {
      aiCategory: '',
      aiConfidence: '',
      aiPredictionStatus: 'not_run',
      aiSummary: '',
      categoryConfirmedByUser: true,
      aiModelVersion: '',
    };

    function resetAiUi() {
      aiState = {
        aiCategory: '',
        aiConfidence: '',
        aiPredictionStatus: 'not_run',
        categoryConfirmedByUser: true,
        aiModelVersion: '',
      };
      if (aiLoadingBox) aiLoadingBox.style.display = 'none';
      if (aiUnavailableBanner) aiUnavailableBanner.style.display = 'none';
      if (aiResultCard) aiResultCard.style.display = 'none';
      if (aiUncertaintyNote) aiUncertaintyNote.style.display = 'none';
    }

    function showError(id, message) {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = message || '';
      el.classList.toggle('visible', Boolean(message));
    }

    function clearImage() {
      selectedFile = null;
      if (fileInput) fileInput.value = '';
      if (previewImg) previewImg.src = '';
      if (previewBox) previewBox.classList.remove('visible');
      resetAiUi();
    }

    function handleFile(file) {
      if (!file) return;

      if (!ALLOWED_TYPES.includes(file.type)) {
        showError('photoError', 'Unsupported file type. Please upload JPG, PNG, or WebP.');
        clearImage();
        return;
      }

      if (file.size > MAX_SIZE_BYTES) {
        showError('photoError', 'File exceeds 5 MB limit. Please choose a smaller image.');
        clearImage();
        return;
      }

      showError('photoError', '');
      selectedFile = file;
      resetAiUi();

      const reader = new FileReader();
      reader.onload = (event) => {
        if (previewImg) previewImg.src = event.target.result;
        if (fileNameEl) fileNameEl.textContent = file.name;
        if (fileSizeEl) fileSizeEl.textContent = formatBytes(file.size);
        if (previewBox) previewBox.classList.add('visible');
      };
      reader.readAsDataURL(file);
    }

    let checkTimer = null;
    function schedulePriorityAndSimilarityCheck() {
      clearTimeout(checkTimer);
      checkTimer = setTimeout(async () => {
        const category = categoryInput ? categoryInput.value : '';
        if (!category || !window.CivicAPI) return;

        try {
          const res = await window.CivicAPI.checkSimilarComplaints({
            title: titleInput ? titleInput.value.trim() : '',
            category,
            address: locationInput ? locationInput.value.trim() : '',
            latitude: latInput ? latInput.value.trim() : '',
            longitude: lngInput ? lngInput.value.trim() : '',
            description: descriptionInput ? descriptionInput.value.trim() : '',
          });

          const { similarComplaints, prioritySuggestion } = res.data || {};
          if (prioritySuggestion && priorityBadge && priorityReasonEl) {
            priorityBadge.textContent = `${prioritySuggestion.suggestedPriority} (${prioritySuggestion.confidenceLevel || 'Medium'} certainty)`;
            priorityBadge.className = 'badge ' + (
              prioritySuggestion.suggestedPriority === 'Critical'
                ? 'badge-critical'
                : prioritySuggestion.suggestedPriority === 'High'
                ? 'badge-high'
                : prioritySuggestion.suggestedPriority === 'Medium'
                ? 'badge-medium'
                : 'badge-low'
            );
            priorityReasonEl.textContent = prioritySuggestion.reasonSummary;
          }

          if (similarCard && similarList) {
            if (Array.isArray(similarComplaints) && similarComplaints.length > 0) {
              similarList.innerHTML = similarComplaints
                .map(
                  (item) => `
                  <div class="detail-row" style="flex-direction:column;align-items:flex-start;gap:6px;padding:12px;border:1px solid #334155;border-radius:var(--radius-md);background:#0F172A;">
                    <div style="display:flex;justify-content:space-between;width:100%;gap:8px;align-items:center;">
                      <strong style="color:#818CF8;font-size:0.86rem;">${item.complaintId}</strong>
                      <span class="badge ${item.matchLevel === 'High similarity' ? 'badge-high' : 'badge-medium'}">
                        ${item.matchLevel} (${Math.round((item.similarityScore || 0) * 100)}%)
                      </span>
                    </div>
                    <div style="font-size:0.9rem;font-weight:600;color:#F8FAFC;">${item.title}</div>
                    <div style="font-size:0.8rem;color:#CBD5E1;">${(item.description || '').slice(0, 110)}${(item.description || '').length > 110 ? '...' : ''}</div>
                    <div style="font-size:0.78rem;color:#94A3B8;">
                      <strong>Location:</strong> ${item.address || '—'} &bull; <strong>Status:</strong> ${item.status} &bull; <strong>Supports:</strong> <span data-support-count="${item.complaintId}">${item.supportCount || 0}</span>
                    </div>
                    <div style="font-size:0.76rem;color:#94A3B8;">${item.matchReason}</div>
                    <div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;">
                      <button type="button" class="btn btn-primary btn-sm" data-support-id="${item.complaintId}">
                        Support Existing Complaint
                      </button>
                    </div>
                  </div>
                `
                )
                .join('');

              similarList.querySelectorAll('[data-support-id]').forEach((btn) => {
                btn.addEventListener('click', async () => {
                  const targetId = btn.getAttribute('data-support-id');
                  btn.disabled = true;
                  btn.textContent = 'Supporting...';
                  try {
                    const supRes = await window.CivicAPI.supportComplaint(targetId);
                    const countEl = similarList.querySelector(`[data-support-count="${targetId}"]`);
                    if (countEl && supRes.data) {
                      countEl.textContent = supRes.data.supportCount;
                    }
                    btn.textContent = 'Supported';
                    if (window.CivicUI) {
                      window.CivicUI.showToast(supRes.message || 'Complaint supported!', 'success');
                    }
                  } catch (err) {
                    btn.disabled = false;
                    btn.textContent = 'Support Existing Complaint';
                    if (window.CivicUI) {
                      window.CivicUI.showToast(err.message || 'Could not support complaint.', 'warning');
                    }
                  }
                });
              });

              similarCard.style.display = 'block';
            } else {
              similarCard.style.display = 'none';
            }
          }
        } catch (_) {
          // Non-blocking advisory check
        }
      }, 350);
    }

    if (analyzeTextBtn) {
      analyzeTextBtn.addEventListener('click', async () => {
        const desc = descriptionInput ? descriptionInput.value.trim() : '';
        if (desc.length < 10) {
          showError('descriptionError', 'Enter at least 10 characters to analyse description.');
          return;
        }
        analyzeTextBtn.disabled = true;
        analyzeTextBtn.textContent = 'Analysing...';
        try {
          const res = await window.CivicAPI.analyzeComplaintText(
            titleInput ? titleInput.value.trim() : '',
            desc
          );
          const data = res.data;
          if (data && data.available && data.analysis) {
            aiState.aiSummary = data.analysis.summary || '';
            if (aiTextSummary) aiTextSummary.textContent = aiState.aiSummary || 'No summary generated.';
            if (aiTextSuggestedCat) aiTextSuggestedCat.textContent = data.analysis.suggestedCategory || 'Other';
            if (aiTextResultBox) aiTextResultBox.style.display = 'block';
            if (categoryInput && !categoryInput.value && data.analysis.suggestedCategory) {
              categoryInput.value = data.analysis.suggestedCategory;
              schedulePriorityAndSimilarityCheck();
            }
          } else if (window.CivicUI) {
            window.CivicUI.showToast((data && data.message) || 'AI text analysis unavailable.', 'warning');
          }
        } catch (err) {
          if (window.CivicUI) window.CivicUI.showToast(err.message || 'Text analysis failed.', 'warning');
        } finally {
          analyzeTextBtn.disabled = false;
          analyzeTextBtn.textContent = 'Analyse Description with AI';
        }
      });
    }

    if (analyzeAiBtn) {
      analyzeAiBtn.addEventListener('click', async () => {
        if (!selectedFile || !window.CivicAPI) {
          showError('photoError', 'Please upload a photograph first.');
          return;
        }

        resetAiUi();
        if (aiLoadingBox) aiLoadingBox.style.display = 'block';
        analyzeAiBtn.disabled = true;

        try {
          const fd = new FormData();
          fd.append('image', selectedFile);
          const res = await window.CivicAPI.analyzeComplaintImage(fd);
          const data = res.data;

          if (!data || !data.available) {
            aiState.aiPredictionStatus = 'unavailable';
            if (aiUnavailableBanner) {
              aiUnavailableBanner.textContent =
                (data && data.message) ||
                'AI detection is temporarily unavailable. Please select the category manually.';
              aiUnavailableBanner.style.display = 'block';
            }
            return;
          }

          const pred = data.prediction;
          aiState = {
            aiCategory: pred.category,
            aiConfidence: String(pred.confidence),
            aiPredictionStatus: data.aiPredictionStatus || 'completed',
            categoryConfirmedByUser: true,
            aiModelVersion: pred.modelVersion || '',
          };

          if (aiDetectedCategory) aiDetectedCategory.textContent = pred.category;
          if (aiConfidenceText) {
            aiConfidenceText.textContent = `${Math.round(pred.confidence * 100)}%`;
          }
          if (aiModeBadge) {
            aiModeBadge.textContent = pred.trainedModelLoaded
              ? 'Trained Model'
              : 'Demo Heuristic Mode';
          }
          if (aiUncertaintyNote) {
            aiUncertaintyNote.style.display =
              pred.isUncertain || !pred.trainedModelLoaded ? 'block' : 'none';
          }
          if (aiResultCard) aiResultCard.style.display = 'block';
        } catch (error) {
          aiState.aiPredictionStatus = 'unavailable';
          if (aiUnavailableBanner) aiUnavailableBanner.style.display = 'block';
          if (window.CivicUI) {
            window.CivicUI.showToast(error.message || 'AI analysis failed.', 'warning');
          }
        } finally {
          if (aiLoadingBox) aiLoadingBox.style.display = 'none';
          analyzeAiBtn.disabled = false;
        }
      });
    }

    if (confirmAiBtn && categoryInput) {
      confirmAiBtn.addEventListener('click', () => {
        if (aiState.aiCategory) {
          categoryInput.value = aiState.aiCategory;
          aiState.categoryConfirmedByUser = true;
          showError('categoryError', '');
          schedulePriorityAndSimilarityCheck();
          if (window.CivicUI) {
            window.CivicUI.showToast(`Category "${aiState.aiCategory}" confirmed.`, 'success');
          }
        }
      });
    }

    if (changeAiBtn && categoryInput) {
      changeAiBtn.addEventListener('click', () => {
        aiState.categoryConfirmedByUser = false;
        categoryInput.focus();
      });
    }

    if (categoryInput) {
      categoryInput.addEventListener('change', () => {
        if (aiState.aiCategory && categoryInput.value !== aiState.aiCategory) {
          aiState.categoryConfirmedByUser = false;
        }
        schedulePriorityAndSimilarityCheck();
      });
    }
    if (locationInput) locationInput.addEventListener('input', schedulePriorityAndSimilarityCheck);
    if (descriptionInput) descriptionInput.addEventListener('input', schedulePriorityAndSimilarityCheck);

    if (dropzone && fileInput) {
      dropzone.addEventListener('click', () => fileInput.click());
      dropzone.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          fileInput.click();
        }
      });
      dropzone.addEventListener('dragover', (event) => {
        event.preventDefault();
        dropzone.classList.add('dragover');
      });
      dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('dragover');
      });
      dropzone.addEventListener('drop', (event) => {
        event.preventDefault();
        dropzone.classList.remove('dragover');
        if (event.dataTransfer.files && event.dataTransfer.files[0]) {
          handleFile(event.dataTransfer.files[0]);
        }
      });
      fileInput.addEventListener('change', () => {
        if (fileInput.files && fileInput.files[0]) {
          handleFile(fileInput.files[0]);
        }
      });
    }

    if (removeBtn) removeBtn.addEventListener('click', clearImage);

    if (sampleLocationBtn && locationInput) {
      sampleLocationBtn.addEventListener('click', () => {
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (latInput) latInput.value = pos.coords.latitude.toFixed(6);
              if (lngInput) lngInput.value = pos.coords.longitude.toFixed(6);
              if (!locationInput.value.trim()) {
                locationInput.value = `GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`;
              }
              showError('locationError', '');
              schedulePriorityAndSimilarityCheck();
            },
            () => {
              locationInput.value = 'MG Road, Sector 14';
              if (latInput) latInput.value = '28.6139';
              if (lngInput) lngInput.value = '77.2090';
              showError('locationError', '');
              schedulePriorityAndSimilarityCheck();
            }
          );
        } else {
          locationInput.value = 'MG Road, Sector 14';
          if (latInput) latInput.value = '28.6139';
          if (lngInput) lngInput.value = '77.2090';
          schedulePriorityAndSimilarityCheck();
        }
      });
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      let isValid = true;

      if (!titleInput.value.trim() || titleInput.value.trim().length < 5) {
        showError('titleError', 'Please enter a descriptive issue title (at least 5 characters).');
        isValid = false;
      } else {
        showError('titleError', '');
      }

      if (!categoryInput.value) {
        showError('categoryError', 'Please select an issue category.');
        isValid = false;
      } else {
        showError('categoryError', '');
      }

      if (!locationInput.value.trim() || locationInput.value.trim().length < 3) {
        showError('locationError', 'Please enter the street address or landmark.');
        isValid = false;
      } else {
        showError('locationError', '');
      }

      if (!descriptionInput.value.trim() || descriptionInput.value.trim().length < 15) {
        showError('descriptionError', 'Please provide at least 15 characters describing the issue.');
        isValid = false;
      } else {
        showError('descriptionError', '');
      }

      if (!isValid || !window.CivicAPI) return;

      const formData = new FormData();
      formData.append('title', titleInput.value.trim());
      formData.append('category', categoryInput.value);
      formData.append('address', locationInput.value.trim());
      if (latInput && latInput.value.trim()) formData.append('latitude', latInput.value.trim());
      if (lngInput && lngInput.value.trim()) formData.append('longitude', lngInput.value.trim());
      formData.append('description', descriptionInput.value.trim());
      if (selectedFile) formData.append('image', selectedFile);

      // Include AI metadata if analyzed
      if (aiState.aiCategory) formData.append('aiCategory', aiState.aiCategory);
      if (aiState.aiConfidence !== '') formData.append('aiConfidence', aiState.aiConfidence);
      if (aiState.aiSummary) formData.append('aiSummary', aiState.aiSummary);
      formData.append('aiPredictionStatus', aiState.aiPredictionStatus);
      formData.append('categoryConfirmedByUser', String(aiState.categoryConfirmedByUser));
      if (aiState.aiModelVersion) formData.append('aiModelVersion', aiState.aiModelVersion);

      const originalLabel = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting Report...';

      try {
        const res = await window.CivicAPI.submitComplaint(formData);
        const created = res.data;

        if (confirmationBox && generatedIdEl && created) {
          generatedIdEl.textContent = created.complaintId;
          confirmationBox.style.display = 'block';
        }

        if (window.CivicUI) {
          window.CivicUI.showToast(
            `Complaint ${created.complaintId} submitted successfully!`,
            'success'
          );
        }

        form.reset();
        clearImage();
        if (similarCard) similarCard.style.display = 'none';
      } catch (error) {
        if (error.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        if (window.CivicUI) {
          window.CivicUI.showToast(error.message || 'Failed to submit complaint.', 'danger');
        }
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', initReportPage);
})();
