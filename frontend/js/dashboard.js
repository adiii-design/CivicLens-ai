/**
 * CivicLens AI - Citizen & Admin Dashboard Controller (Phase 2)
 */
(function () {
  'use strict';

  let currentPage = 1;
  let currentUser = null;

  function getStatusBadgeClass(status) {
    if (status === 'Resolved') return 'badge-resolved';
    if (status === 'In Progress' || status === 'Assigned') return 'badge-progress';
    return 'badge-pending';
  }

  function getPriorityBadgeClass(priority) {
    if (priority === 'Critical') return 'badge-critical';
    if (priority === 'High') return 'badge-high';
    if (priority === 'Medium') return 'badge-medium';
    return 'badge-low';
  }

  function formatDateTime(dateStr) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function renderTimelineHtml(history) {
    if (!Array.isArray(history) || history.length === 0) {
      return '<p style="font-size:0.84rem;color:var(--color-text-muted);">No activity history recorded yet.</p>';
    }

    return `
      <div class="timeline">
        ${history
          .map((entry) => {
            const dotClass =
              entry.status === 'Resolved'
                ? 'timeline-dot--resolved'
                : entry.status === 'Pending'
                ? 'timeline-dot--pending'
                : '';
            const actor =
              entry.changedBy && entry.changedBy.name
                ? `${entry.changedBy.name} (${entry.changedBy.role || 'user'})`
                : '';
            return `
              <div class="timeline-item">
                <span class="timeline-dot ${dotClass}"></span>
                <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <strong style="font-size:0.86rem;color:var(--color-primary);">${entry.status}${entry.actionType === 'priority_change' && entry.priority ? ` • Priority: ${entry.priority}` : ''}</strong>
                  <span style="font-size:0.78rem;color:var(--color-text-muted);">${formatDateTime(entry.changedAt)}</span>
                </div>
                ${entry.note ? `<div style="font-size:0.82rem;color:var(--color-text-muted);margin-top:2px;">${entry.note}</div>` : ''}
                ${actor ? `<div style="font-size:0.76rem;color:var(--color-text-muted);">Updated by: ${actor}</div>` : ''}
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }

  function getInitials(name) {
    if (!name) return 'CL';
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }

  function initSidebar() {
    const sidebar = document.getElementById('appSidebar');
    const toggleBtn = document.getElementById('sidebarToggle');
    const backdrop = document.getElementById('sidebarBackdrop');

    if (!sidebar || !toggleBtn) return;

    const closeSidebar = () => {
      sidebar.classList.remove('open');
      if (backdrop) backdrop.classList.remove('open');
    };

    toggleBtn.addEventListener('click', () => {
      const isOpen = sidebar.classList.toggle('open');
      if (backdrop) backdrop.classList.toggle('open', isOpen);
    });

    if (backdrop) {
      backdrop.addEventListener('click', closeSidebar);
    }

    sidebar.querySelectorAll('[data-status-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sidebar.querySelectorAll('.sidebar-link').forEach((item) => item.classList.remove('active'));
        btn.classList.add('active');

        const statusFilter = document.getElementById('statusFilter');
        const targetStatus = btn.getAttribute('data-status-view');
        if (statusFilter) {
          statusFilter.value = targetStatus === 'All' ? 'all' : targetStatus;
          currentPage = 1;
          statusFilter.dispatchEvent(new Event('change'));
        }
        closeSidebar();
      });
    });
  }

  function updateKPIStats(stats) {
    const totalEl = document.getElementById('kpiTotal');
    const pendingEl = document.getElementById('kpiPending');
    const progressEl = document.getElementById('kpiProgress');
    const resolvedEl = document.getElementById('kpiResolved');

    if (!totalEl || !stats) return;

    totalEl.textContent = stats.total ?? 0;
    if (pendingEl) pendingEl.textContent = stats.pending ?? 0;
    if (progressEl) progressEl.textContent = stats.inProgress ?? 0;
    if (resolvedEl) resolvedEl.textContent = stats.resolved ?? 0;
  }

  async function openComplaintDetail(id, isAdminMode, onRefresh) {
    const modalBody = document.getElementById('complaintModalBody');
    if (!modalBody || !window.CivicUI || !window.CivicAPI) return;

    modalBody.innerHTML = '<p style="color:var(--color-text-muted);">Loading complaint details...</p>';
    window.CivicUI.openModal('complaintDetailModal');

    try {
      const res = await window.CivicAPI.getComplaintById(id);
      const c = res.data.complaint;
      const imageSrc = window.CivicAPI.resolveUploadUrl(c.imageUrl);
      const locationText = c.location ? c.location.address : '—';
      const coordsText =
        c.location &&
        typeof c.location.latitude === 'number' &&
        typeof c.location.longitude === 'number'
          ? `${c.location.latitude.toFixed(4)}, ${c.location.longitude.toFixed(4)}`
          : null;

      const statusOptions = ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved']
        .map(
          (st) =>
            `<option value="${st}" ${c.status === st ? 'selected' : ''}>${st}</option>`
        )
        .join('');

      const priorityOptions = ['Low', 'Medium', 'High', 'Critical']
        .map(
          (pr) =>
            `<option value="${pr}" ${c.priority === pr ? 'selected' : ''}>${pr}</option>`
        )
        .join('');

      const aiMetaBlock = c.aiCategory
        ? `
          <div class="detail-row">
            <span class="detail-key">AI Suggestion</span>
            <span class="detail-val">${c.aiCategory} (${c.aiConfidence !== null && c.aiConfidence !== undefined ? Math.round(c.aiConfidence * 100) + '%' : 'N/A'})</span>
          </div>
        `
        : '';

      const aiSummaryBlock = c.aiSummary
        ? `<div style="font-size:0.82rem;color:#CBD5E1;background:#0F172A;padding:8px 12px;border-radius:var(--radius-sm);border:1px solid #1E293B;"><strong>AI Summary:</strong> ${c.aiSummary}</div>`
        : '';

      const assignedBlock = c.assignedTo
        ? `<div class="detail-row"><span class="detail-key">Assigned To</span><span class="detail-val">${c.assignedTo}</span></div>`
        : '';

      const remarksBlock = c.adminRemarks
        ? `<div style="font-size:0.82rem;color:#CBD5E1;background:#0F172A;padding:8px 12px;border-radius:var(--radius-sm);border:1px solid #1E293B;"><strong>Admin Remarks:</strong> ${c.adminRemarks}</div>`
        : '';

      const priorityReasonBlock = isAdminMode
        ? `<div style="font-size:0.82rem;color:#CBD5E1;background:#0F172A;padding:10px 12px;border-radius:var(--radius-sm);border:1px solid #1E293B;">
            <div><strong>AI/System Recommended:</strong> ${c.recommendedPriority || c.priority} (${c.priorityConfidence || 'Medium'} certainty)</div>
            <div><strong>Official Priority:</strong> ${c.priority} ${c.priorityOverriddenByAdmin ? '(Admin Override)' : '(System)'}</div>
            ${c.priorityReason ? `<div style="margin-top:4px;color:#94A3B8;"><strong>Explanation:</strong> ${c.priorityReason}</div>` : ''}
          </div>`
        : '';

      const adminControls = isAdminMode
        ? `
        <div style="margin-top:14px;padding-top:14px;border-top:1px solid #1E293B;">
          <label class="form-label" for="adminAssignInput">Assign Complaint</label>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
            <input type="text" id="adminAssignInput" class="form-control" style="flex:1;min-width:160px;" value="${c.assignedTo || ''}" placeholder="Department or officer name..." />
            <button type="button" class="btn btn-outline btn-sm" id="assignComplaintBtn">Assign</button>
          </div>
          <label class="form-label" for="adminStatusSelect">Update Status</label>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <select id="adminStatusSelect" class="form-control" style="flex:1;min-width:160px;">
              ${statusOptions}
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="saveStatusBtn">
              Update Status
            </button>
          </div>
          <input type="text" id="adminStatusNote" class="form-control" placeholder="Administrative remarks / status note..." style="margin-bottom:12px;" />
          <label class="form-label" for="adminPrioritySelect">Review / Change Priority</label>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
            <select id="adminPrioritySelect" class="form-control" style="flex:1;min-width:160px;">
              ${priorityOptions}
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="savePriorityBtn">
              Update Priority
            </button>
          </div>
          <input type="text" id="adminPriorityNote" class="form-control" placeholder="Explanation for priority change..." />
        </div>
      `
        : '';

      modalBody.innerHTML = `
        <div class="detail-list">
          ${
            imageSrc
              ? `<img src="${imageSrc}" alt="Complaint evidence" style="width:100%;max-height:220px;object-fit:cover;border-radius:var(--radius-md);border:1px solid var(--color-border);" />`
              : ''
          }
          <div class="detail-row">
            <span class="detail-key">Complaint ID</span>
            <span class="detail-val">${c.complaintId}</span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Issue Title</span>
            <span class="detail-val">${c.title}</span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Category</span>
            <span class="detail-val">${c.category}</span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Location</span>
            <span class="detail-val">${locationText}${coordsText ? ` (${coordsText})` : ''}</span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Submitted</span>
            <span class="detail-val">${formatDate(c.createdAt)}</span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Priority</span>
            <span class="detail-val"><span class="badge ${getPriorityBadgeClass(c.priority)}">${c.priority}</span></span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Status</span>
            <span class="detail-val"><span class="badge ${getStatusBadgeClass(c.status)}">${c.status}</span></span>
          </div>
          ${assignedBlock}
          ${aiMetaBlock}
          ${aiSummaryBlock}
          ${remarksBlock}
          ${priorityReasonBlock}
          <div>
            <p class="detail-key" style="margin-bottom:4px;">Description</p>
            <p style="font-size:0.92rem;color:var(--color-text);">${c.description}</p>
          </div>
          <div>
            <p class="detail-key" style="margin-bottom:4px;">Complaint Tracking Timeline</p>
            ${renderTimelineHtml(c.statusHistory)}
          </div>
          ${adminControls}
        </div>
      `;

      if (isAdminMode) {
        const saveBtn = document.getElementById('saveStatusBtn');
        const statusSelect = document.getElementById('adminStatusSelect');
        const noteInput = document.getElementById('adminStatusNote');
        const assignBtn = document.getElementById('assignComplaintBtn');
        const assignInput = document.getElementById('adminAssignInput');
        const savePriorityBtn = document.getElementById('savePriorityBtn');
        const prioritySelect = document.getElementById('adminPrioritySelect');
        const priorityNoteInput = document.getElementById('adminPriorityNote');

        if (assignBtn && assignInput) {
          assignBtn.addEventListener('click', async () => {
            if (!assignInput.value.trim()) {
              window.CivicUI.showToast('Please enter an assignee or department.', 'warning');
              return;
            }
            assignBtn.disabled = true;
            assignBtn.textContent = 'Assigning...';
            try {
              await window.CivicAPI.assignComplaint(
                c.complaintId,
                assignInput.value.trim(),
                noteInput ? noteInput.value.trim() : ''
              );
              window.CivicUI.showToast('Complaint assigned.', 'success');
              window.CivicUI.closeModal('complaintDetailModal');
              if (onRefresh) onRefresh();
              if (window.CivicAnalytics) window.CivicAnalytics.loadAdminAnalytics();
            } catch (err) {
              window.CivicUI.showToast(err.message || 'Assignment failed.', 'danger');
            } finally {
              assignBtn.disabled = false;
              assignBtn.textContent = 'Assign';
            }
          });
        }

        if (saveBtn && statusSelect) {
          saveBtn.addEventListener('click', async () => {
            saveBtn.disabled = true;
            saveBtn.textContent = 'Updating...';
            try {
              await window.CivicAPI.updateComplaintStatus(
                c.complaintId,
                statusSelect.value,
                noteInput ? noteInput.value.trim() : ''
              );
              window.CivicUI.showToast('Complaint status updated.', 'success');
              window.CivicUI.closeModal('complaintDetailModal');
              if (onRefresh) onRefresh();
              if (window.CivicAnalytics) window.CivicAnalytics.loadAdminAnalytics();
            } catch (err) {
              window.CivicUI.showToast(err.message || 'Status update failed.', 'danger');
            } finally {
              saveBtn.disabled = false;
              saveBtn.textContent = 'Update Status';
            }
          });
        }

        if (savePriorityBtn && prioritySelect) {
          savePriorityBtn.addEventListener('click', async () => {
            savePriorityBtn.disabled = true;
            savePriorityBtn.textContent = 'Saving...';
            try {
              await window.CivicAPI.updateComplaintPriority(
                c.complaintId,
                prioritySelect.value,
                priorityNoteInput ? priorityNoteInput.value.trim() : ''
              );
              window.CivicUI.showToast('Complaint priority updated.', 'success');
              window.CivicUI.closeModal('complaintDetailModal');
              if (onRefresh) onRefresh();
              if (window.CivicAnalytics) window.CivicAnalytics.loadAdminAnalytics();
            } catch (err) {
              window.CivicUI.showToast(err.message || 'Priority update failed.', 'danger');
            } finally {
              savePriorityBtn.disabled = false;
              savePriorityBtn.textContent = 'Update Priority';
            }
          });
        }
      }
    } catch (error) {
      modalBody.innerHTML = `<p style="color:var(--color-danger);">${error.message}</p>`;
    }
  }

  function renderComplaintRows(tbody, records, includeLocation, isAdminMode, onRefresh) {
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!records.length) {
      const colSpan = includeLocation ? 8 : 7;
      tbody.innerHTML = `
        <tr>
          <td colspan="${colSpan}" class="empty-state">
            No complaints found matching the selected filters.
          </td>
        </tr>
      `;
      return;
    }

    records.forEach((item) => {
      const address = item.location && item.location.address ? item.location.address : '—';
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="table-id">${item.complaintId}</td>
        <td>
          <div style="font-weight:600;color:var(--color-primary);">${item.title}</div>
          ${includeLocation ? '' : `<div style="font-size:0.8rem;color:var(--color-text-muted);">${address}</div>`}
        </td>
        <td>${item.category}</td>
        ${includeLocation ? `<td>${address}</td>` : ''}
        <td>${formatDate(item.createdAt)}</td>
        <td><span class="badge ${getPriorityBadgeClass(item.priority)}">${item.priority}</span></td>
        <td><span class="badge ${getStatusBadgeClass(item.status)}">${item.status}</span></td>
        <td>
          <button type="button" class="btn btn-outline btn-sm" data-view-id="${item.complaintId}">
            ${isAdminMode ? 'Manage' : 'View Details'}
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });

    tbody.querySelectorAll('[data-view-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-view-id');
        openComplaintDetail(id, isAdminMode, onRefresh);
      });
    });
  }

  function renderPagination(pagination, onPageChange) {
    const container = document.getElementById('paginationControls');
    if (!container || !pagination) return;

    container.innerHTML = `
      <span style="font-size:0.85rem;color:var(--color-text-muted);">
        Page ${pagination.page} of ${pagination.totalPages} (${pagination.total} total)
      </span>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-outline btn-sm" id="prevPageBtn" ${pagination.page <= 1 ? 'disabled' : ''}>Previous</button>
        <button type="button" class="btn btn-outline btn-sm" id="nextPageBtn" ${pagination.page >= pagination.totalPages ? 'disabled' : ''}>Next</button>
      </div>
    `;

    const prevBtn = document.getElementById('prevPageBtn');
    const nextBtn = document.getElementById('nextPageBtn');
    if (prevBtn) prevBtn.addEventListener('click', () => onPageChange(pagination.page - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => onPageChange(pagination.page + 1));
  }

  async function initDataView() {
    const tbody = document.getElementById('complaintsTableBody');
    if (!tbody || !window.CivicAPI) return;

    const isAdminMode = document.body.getAttribute('data-page-role') === 'admin';
    const includeLocation = tbody.getAttribute('data-include-location') === 'true';
    const limitAttr = parseInt(tbody.getAttribute('data-limit') || '10', 10);

    try {
      const meRes = await window.CivicAPI.getCurrentUser();
      currentUser = meRes.data && meRes.data.user;

      if (isAdminMode && (!currentUser || currentUser.role !== 'admin')) {
        window.location.href = 'dashboard.html';
        return;
      }

      const nameEl = document.getElementById('currentUserName');
      const avatarEl = document.getElementById('currentUserAvatar');
      const welcomeEl = document.getElementById('welcomeUserName');
      if (currentUser) {
        if (nameEl) nameEl.textContent = currentUser.name;
        if (avatarEl) avatarEl.textContent = getInitials(currentUser.name);
        if (welcomeEl) welcomeEl.textContent = `Welcome back, ${currentUser.name}`;
        if (currentUser.role === 'admin') {
          document.querySelectorAll('[data-admin-only]').forEach((el) => {
            el.style.display = '';
          });
        }
      }
    } catch (error) {
      if (error.status === 401) {
        window.location.href = 'login.html';
        return;
      }
      if (window.CivicUI) {
        window.CivicUI.showToast('Unable to connect to backend server.', 'danger');
      }
      return;
    }

    const searchInput = document.getElementById('complaintSearch');
    const categoryFilter = document.getElementById('categoryFilter');
    const statusFilter = document.getElementById('statusFilter');
    const priorityFilter = document.getElementById('priorityFilter');
    const prioritySortSelect = document.getElementById('prioritySortSelect');

    const loadComplaints = async () => {
      const params = {
        page: currentPage,
        limit: limitAttr,
        search: searchInput ? searchInput.value.trim() : '',
        category: categoryFilter ? categoryFilter.value : 'all',
        status: statusFilter ? statusFilter.value : 'all',
        priority: priorityFilter ? priorityFilter.value : 'all',
        sortBy: prioritySortSelect ? prioritySortSelect.value : 'newest',
        startDate: document.getElementById('analyticsStartDate')?.value || '',
        endDate: document.getElementById('analyticsEndDate')?.value || '',
      };

      try {
        const res = isAdminMode
          ? await window.CivicAPI.getAdminComplaints(params)
          : await window.CivicAPI.getMyComplaints(params);

        const { complaints, stats, pagination } = res.data;
        updateKPIStats(stats);
        renderComplaintRows(tbody, complaints, includeLocation, isAdminMode, loadComplaints);
        renderPagination(pagination, (newPage) => {
          currentPage = newPage;
          loadComplaints();
        });
      } catch (error) {
        if (window.CivicUI) {
          window.CivicUI.showToast(error.message || 'Failed to load complaints.', 'danger');
        }
      }
    };

    if (searchInput) {
      let timer = null;
      searchInput.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          currentPage = 1;
          loadComplaints();
        }, 250);
      });
    }
    if (categoryFilter) {
      categoryFilter.addEventListener('change', () => {
        currentPage = 1;
        loadComplaints();
      });
    }
    if (statusFilter) {
      statusFilter.addEventListener('change', () => {
        currentPage = 1;
        loadComplaints();
      });
    }
    if (priorityFilter) {
      priorityFilter.addEventListener('change', () => {
        currentPage = 1;
        loadComplaints();
      });
    }
    if (prioritySortSelect) {
      prioritySortSelect.addEventListener('change', () => {
        currentPage = 1;
        loadComplaints();
      });
    }

    loadComplaints();
    if (!isAdminMode && document.getElementById('notificationsList')) {
      loadCitizenNotifications();
    }
    if (isAdminMode && document.getElementById('duplicateReviewList')) {
      loadAdminDuplicateReviews();
    }
  }

  async function loadAdminDuplicateReviews() {
    const container = document.getElementById('duplicateReviewList');
    const filterEl = document.getElementById('duplicateReviewFilter');
    const refreshBtn = document.getElementById('refreshDuplicatesBtn');
    if (!container || !window.CivicAPI) return;

    const fetchAndRender = async () => {
      const reviewStatus = filterEl ? filterEl.value : 'flagged';
      container.innerHTML = '<p style="font-size:0.88rem;color:#94A3B8;">Loading duplicate suggestions...</p>';
      try {
        const res = await window.CivicAPI.getAdminDuplicates(reviewStatus);
        const list = (res.data && res.data.duplicates) || [];
        if (!list.length) {
          container.innerHTML = '<p style="font-size:0.88rem;color:#94A3B8;">No duplicate suggestions in this view.</p>';
          return;
        }

        container.innerHTML = list
          .map((item) => {
            const topMatch = item.relatedComplaints && item.relatedComplaints[0];
            const primary = topMatch && topMatch.complaint;
            const primaryId = primary ? primary.complaintId : topMatch ? topMatch.complaintId : '';
            const scorePct = topMatch ? Math.round((topMatch.similarityScore || 0) * 100) : 0;
            const reasons = topMatch && Array.isArray(topMatch.reasons) ? topMatch.reasons.join(' • ') : '';

            return `
              <div style="border:1px solid #1E293B;border-radius:var(--radius-md);padding:16px;margin-bottom:14px;background:#0F172A;">
                <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
                  <div>
                    <strong style="color:#818CF8;">${item.complaintId}</strong> &mdash;
                    <span style="font-weight:600;color:#F8FAFC;">${item.title}</span>
                  </div>
                  <span class="badge ${item.duplicateReviewStatus === 'confirmed_duplicate' ? 'badge-resolved' : item.duplicateReviewStatus === 'rejected_match' ? 'badge-low' : 'badge-medium'}">
                    ${item.duplicateReviewStatus}${topMatch ? ` (${scorePct}% match)` : ''}
                  </span>
                </div>
                ${
                  primary
                    ? `
                  <div class="grid-2" style="gap:12px;margin-bottom:12px;">
                    <div style="padding:10px;border:1px solid #1E293B;border-radius:var(--radius-sm);background:#111827;">
                      <div style="font-size:0.75rem;color:#94A3B8;margin-bottom:4px;">NEW REPORT</div>
                      <div style="font-size:0.86rem;font-weight:600;">${item.complaintId} (${item.category})</div>
                      <div style="font-size:0.8rem;color:#CBD5E1;">${(item.description || '').slice(0, 120)}</div>
                      <div style="font-size:0.76rem;color:#94A3B8;margin-top:4px;">Location: ${item.location ? item.location.address : '—'}</div>
                    </div>
                    <div style="padding:10px;border:1px solid #1E293B;border-radius:var(--radius-sm);background:#111827;">
                      <div style="font-size:0.75rem;color:#94A3B8;margin-bottom:4px;">POTENTIAL PRIMARY REPORT</div>
                      <div style="font-size:0.86rem;font-weight:600;">${primary.complaintId} (${primary.category})</div>
                      <div style="font-size:0.8rem;color:#CBD5E1;">${(primary.description || '').slice(0, 120)}</div>
                      <div style="font-size:0.76rem;color:#94A3B8;margin-top:4px;">Location: ${primary.location ? primary.location.address : '—'} &bull; Status: ${primary.status}</div>
                    </div>
                  </div>
                  <p style="font-size:0.8rem;color:#94A3B8;margin-bottom:10px;"><strong>Match Reasons:</strong> ${reasons || 'Weighted similarity match'}</p>
                `
                    : ''
                }
                ${
                  item.duplicateReviewStatus === 'flagged' && primaryId
                    ? `
                  <div style="display:flex;gap:10px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary btn-sm" data-confirm-dup="${item.complaintId}" data-primary-id="${primaryId}">
                      Confirm Duplicate of ${primaryId}
                    </button>
                    <button type="button" class="btn btn-outline btn-sm" data-reject-dup="${item.complaintId}">
                      Reject Match
                    </button>
                    <a href="map.html" class="btn btn-outline btn-sm">View on Map</a>
                  </div>
                `
                    : ''
                }
              </div>
            `;
          })
          .join('');

        container.querySelectorAll('[data-confirm-dup]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-confirm-dup');
            const primaryId = btn.getAttribute('data-primary-id');
            btn.disabled = true;
            try {
              await window.CivicAPI.confirmDuplicate(id, primaryId, `Linked to ${primaryId}`);
              window.CivicUI.showToast(`${id} linked as duplicate of ${primaryId}.`, 'success');
              fetchAndRender();
            } catch (err) {
              window.CivicUI.showToast(err.message || 'Confirm failed.', 'danger');
              btn.disabled = false;
            }
          });
        });

        container.querySelectorAll('[data-reject-dup]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-reject-dup');
            btn.disabled = true;
            try {
              await window.CivicAPI.rejectDuplicate(id, 'Reviewed and marked distinct by admin');
              window.CivicUI.showToast(`Match rejected for ${id}.`, 'success');
              fetchAndRender();
            } catch (err) {
              window.CivicUI.showToast(err.message || 'Reject failed.', 'danger');
              btn.disabled = false;
            }
          });
        });
      } catch (err) {
        container.innerHTML = `<p style="font-size:0.88rem;color:var(--color-danger);">${err.message}</p>`;
      }
    };

    if (filterEl) filterEl.onchange = fetchAndRender;
    if (refreshBtn) refreshBtn.onclick = fetchAndRender;
    fetchAndRender();
  }

  async function loadCitizenNotifications() {
    const listEl = document.getElementById('notificationsList');
    const badgeEl = document.getElementById('unreadNotifBadge');
    const markAllBtn = document.getElementById('markAllReadBtn');
    if (!listEl || !window.CivicAPI) return;

    try {
      const res = await window.CivicAPI.getMyNotifications();
      const { notifications, unreadCount } = res.data || { notifications: [], unreadCount: 0 };
      if (badgeEl) badgeEl.textContent = `${unreadCount} unread`;

      if (!notifications.length) {
        listEl.innerHTML = '<p style="font-size:0.88rem;color:#94A3B8;">No status notifications yet.</p>';
        return;
      }

      listEl.innerHTML = notifications
        .map(
          (n) => `
          <div class="detail-row" style="flex-direction:column;align-items:flex-start;gap:4px;opacity:${n.isRead ? '0.68' : '1'};">
            <div style="display:flex;justify-content:space-between;width:100%;gap:8px;">
              <strong style="font-size:0.88rem;color:#F8FAFC;">${n.title}</strong>
              <span style="font-size:0.76rem;color:#94A3B8;">${formatDateTime(n.createdAt)}</span>
            </div>
            <div style="font-size:0.84rem;color:#CBD5E1;">${n.message}</div>
          </div>
        `
        )
        .join('');

      if (markAllBtn) {
        markAllBtn.onclick = async () => {
          await window.CivicAPI.markAllNotificationsRead();
          loadCitizenNotifications();
        };
      }
    } catch (_) {
      listEl.innerHTML = '<p style="font-size:0.88rem;color:#94A3B8;">Unable to load notifications.</p>';
    }
  }

  function initTrackReportForm() {
    const form = document.getElementById('trackReportForm');
    const input = document.getElementById('trackComplaintIdInput');
    const btn = document.getElementById('trackReportBtn');
    const loadingBox = document.getElementById('trackLoadingBox');
    const resultBox = document.getElementById('trackResultBox');
    if (!form || !input || !resultBox || !window.CivicAPI) return;

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const trackingId = input.value.trim();

      if (!trackingId) {
        resultBox.innerHTML =
          '<div class="phase-notice" style="border-color:var(--color-warning);background:var(--color-warning-soft);color:var(--color-primary);">Please enter a valid complaint tracking ID (e.g., CL-2026-0001).</div>';
        return;
      }

      if (loadingBox) loadingBox.style.display = 'block';
      resultBox.innerHTML = '';
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Tracking...';
      }

      try {
        const res = await window.CivicAPI.getComplaintById(trackingId);
        const c = res.data && res.data.complaint;
        if (!c) {
          throw new Error('Complaint record was not returned by the server.');
        }

        const lastUpdated =
          c.updatedAt ||
          (Array.isArray(c.statusHistory) && c.statusHistory.length
            ? c.statusHistory[c.statusHistory.length - 1].changedAt
            : c.createdAt);

        resultBox.innerHTML = `
          <div style="border:1px solid var(--color-border);border-radius:var(--radius-md);padding:16px;background:var(--color-surface-elevated, rgba(15,23,42,0.45));">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
              <div>
                <span style="font-size:0.78rem;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:0.04em;">Tracking ID</span>
                <div style="font-size:1.05rem;font-weight:700;color:var(--color-text);">${c.complaintId}</div>
              </div>
              <span class="badge ${getStatusBadgeClass(c.status)}">${c.status}</span>
            </div>
            <div class="detail-list">
              <div class="detail-row">
                <span class="detail-key">Title</span>
                <span class="detail-val">${c.title}</span>
              </div>
              <div class="detail-row">
                <span class="detail-key">Category</span>
                <span class="detail-val">${c.category}</span>
              </div>
              <div class="detail-row">
                <span class="detail-key">Submitted Date</span>
                <span class="detail-val">${formatDateTime(c.createdAt)}</span>
              </div>
              <div class="detail-row">
                <span class="detail-key">Current Status</span>
                <span class="detail-val"><span class="badge ${getStatusBadgeClass(c.status)}">${c.status}</span></span>
              </div>
              <div class="detail-row">
                <span class="detail-key">Last Updated</span>
                <span class="detail-val">${formatDateTime(lastUpdated)}</span>
              </div>
              <div class="detail-row">
                <span class="detail-key">Location</span>
                <span class="detail-val">${(c.location && c.location.address) || 'Not provided'}</span>
              </div>
            </div>
            <div style="margin-top:12px;display:flex;justify-content:flex-end;">
              <button type="button" class="btn btn-outline btn-sm" id="trackViewFullDetailsBtn">View Full Timeline</button>
            </div>
          </div>
        `;

        const fullBtn = document.getElementById('trackViewFullDetailsBtn');
        if (fullBtn) {
          fullBtn.addEventListener('click', () => openComplaintModal(c.complaintId, false));
        }
      } catch (error) {
        const isNotFound = error.status === 404;
        const msg = isNotFound
          ? `No complaint found matching tracking ID "${trackingId}".`
          : error.message || 'Unable to track complaint right now.';
        resultBox.innerHTML = `<div class="phase-notice" style="border-color:var(--color-danger);background:var(--color-danger-soft);color:var(--color-primary);">${msg}</div>`;
      } finally {
        if (loadingBox) loadingBox.style.display = 'none';
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Track Report';
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initSidebar();
    initDataView();
    initTrackReportForm();
  });
})();
