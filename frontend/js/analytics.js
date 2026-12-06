/**
 * CivicLens AI - Admin Analytics Charts Controller (Phase 4, Chart.js)
 */
(function () {
  'use strict';

  const chartInstances = {};

  function renderOrUpdateChart(canvasId, config) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;

    if (chartInstances[canvasId]) {
      chartInstances[canvasId].destroy();
    }
    chartInstances[canvasId] = new Chart(canvas.getContext('2d'), config);
  }

  async function loadAdminAnalytics() {
    if (!window.CivicAPI) return;

    const startDate = document.getElementById('analyticsStartDate')?.value || '';
    const endDate = document.getElementById('analyticsEndDate')?.value || '';
    const category = document.getElementById('categoryFilter')?.value || 'all';
    const status = document.getElementById('statusFilter')?.value || 'all';
    const statusBanner = document.getElementById('analyticsStatusBanner');

    const params = { startDate, endDate, category, status };

    if (statusBanner) {
      statusBanner.style.display = 'block';
      statusBanner.textContent = 'Refreshing analytics from MongoDB...';
    }

    if (typeof Chart !== 'undefined') {
      Chart.defaults.color = '#CBD5E1';
      Chart.defaults.borderColor = 'rgba(148, 163, 184, 0.14)';
    }

    try {
      const [overviewRes, catRes, statusRes, monthlyRes, priorityRes, locRes, hotspotRes, insightsRes] =
        await Promise.all([
          window.CivicAPI.getAnalyticsOverview(params),
          window.CivicAPI.getCategoryAnalytics(params),
          window.CivicAPI.getStatusAnalytics(params),
          window.CivicAPI.getMonthlyAnalytics(params),
          window.CivicAPI.getPriorityAnalytics(params),
          window.CivicAPI.getLocationAnalytics(params),
          window.CivicAPI.getHotspots(params),
          window.CivicAPI.getInsightsOverview(params),
        ]);

      const ov = overviewRes.data || {};
      const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };

      setText('kpiTotal', ov.total ?? 0);
      setText('kpiPending', ov.pending ?? 0);
      setText('kpiProgress', ov.inProgress ?? 0);
      setText('kpiActive', ov.active ?? 0);
      setText('kpiResolved', ov.resolved ?? 0);
      setText('kpiResolutionPct', `${ov.resolutionPercentage ?? 0}%`);
      setText('kpiToday', ov.submittedToday ?? 0);
      setText('kpiTopCategory', ov.topCategory || 'None');

      // A. Status Distribution
      const statusItems = (statusRes.data && statusRes.data.items) || [];
      renderOrUpdateChart('chartStatusDist', {
        type: 'doughnut',
        data: {
          labels: statusItems.map((i) => i.status),
          datasets: [
            {
              data: statusItems.map((i) => i.count),
              backgroundColor: ['#F59E0B', '#A855F7', '#3B82F6', '#6366F1', '#10B981'],
              borderWidth: 2,
              borderColor: '#111827',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } },
        },
      });

      // B. Issue Category Distribution
      const catItems = (catRes.data && catRes.data.items) || [];
      renderOrUpdateChart('chartCategoryDist', {
        type: 'bar',
        data: {
          labels: catItems.map((i) => i.category),
          datasets: [
            {
              label: 'Complaints',
              data: catItems.map((i) => i.count),
              backgroundColor: '#3157D5',
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });



      // C. Monthly Trends
      const monthlyItems = (monthlyRes.data && monthlyRes.data.items) || [];
      renderOrUpdateChart('chartMonthlyTrends', {
        type: 'line',
        data: {
          labels: monthlyItems.length ? monthlyItems.map((i) => i.month) : ['No Data'],
          datasets: [
            {
              label: 'Complaints Received',
              data: monthlyItems.length ? monthlyItems.map((i) => i.count) : [0],
              borderColor: '#35C6D9',
              backgroundColor: 'rgba(53, 198, 217, 0.16)',
              fill: true,
              tension: 0.3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });

      // D. Resolution Performance
      const unresolvedCount = (ov.pending || 0) + (ov.inProgress || 0);
      renderOrUpdateChart('chartResolutionPerf', {
        type: 'doughnut',
        data: {
          labels: ['Resolved', 'Unresolved (Pending + In Progress)'],
          datasets: [
            {
              data: [ov.resolved || 0, unresolvedCount],
              backgroundColor: ['#16A36A', '#E2E8F0'],
              borderWidth: 2,
              borderColor: '#FFFFFF',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } },
        },
      });

      // E. Priority Distribution (Low, Medium, High, Critical)
      const priorityData = priorityRes.data || {};
      const priorityItems = priorityData.items || [];
      renderOrUpdateChart('chartPriorityDist', {
        type: 'bar',
        data: {
          labels: priorityItems.map((i) => i.priority),
          datasets: [
            {
              label: 'Reports',
              data: priorityItems.map((i) => i.count),
              backgroundColor: ['#64748B', '#F59E0B', '#EF4444', '#EC4899'],
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });




      // E2. Priority Alerts Banner
      const alertsBanner = document.getElementById('priorityAlertsBanner');
      const alerts = priorityData.alerts || {};
      if (alertsBanner) {
        if ((alerts.unresolvedCritical || 0) > 0 || (alerts.unresolvedHigh || 0) > 0) {
          alertsBanner.style.display = 'block';
          alertsBanner.innerHTML = `<strong>Priority Attention Required:</strong> ${alerts.unresolvedCritical || 0} unresolved <strong>Critical</strong> and ${alerts.unresolvedHigh || 0} unresolved <strong>High</strong> priority complaint(s) require review.`;
        } else {
          alertsBanner.style.display = 'none';
        }
      }

      // E3. Priority by Category (stacked)
      const byCategory = priorityData.byCategory || [];
      renderOrUpdateChart('chartPriorityByCategory', {
        type: 'bar',
        data: {
          labels: byCategory.map((c) => c.category.slice(0, 14)),
          datasets: [
            { label: 'Critical', data: byCategory.map((c) => c.Critical || 0), backgroundColor: '#EC4899' },
            { label: 'High', data: byCategory.map((c) => c.High || 0), backgroundColor: '#EF4444' },
            { label: 'Medium', data: byCategory.map((c) => c.Medium || 0), backgroundColor: '#F59E0B' },
            { label: 'Low', data: byCategory.map((c) => c.Low || 0), backgroundColor: '#64748B' },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } },
        },
      });

      // E4. Resolution by Priority
      const resByPr = priorityData.resolutionByPriority || [];
      renderOrUpdateChart('chartResolutionByPriority', {
        type: 'bar',
        data: {
          labels: resByPr.map((r) => r.priority),
          datasets: [
            { label: 'Resolved', data: resByPr.map((r) => r.resolved || 0), backgroundColor: '#10B981', borderRadius: 4 },
            { label: 'Unresolved', data: resByPr.map((r) => r.unresolved || 0), backgroundColor: '#475569', borderRadius: 4 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });

      // F. Issue Distribution by Location
      const locItems = (locRes.data && locRes.data.items) || [];
      renderOrUpdateChart('chartLocationDist', {
        type: 'bar',
        data: {
          labels: locItems.length ? locItems.map((i) => i.location.slice(0, 22)) : ['No Data'],
          datasets: [
            {
              label: 'Reports',
              data: locItems.length ? locItems.map((i) => i.count) : [0],
              backgroundColor: '#8B5CF6',
              borderRadius: 6,
            },
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });

      // G. Hotspot Analytics KPIs & Area Chart
      const hsData = hotspotRes.data || {};
      const hsSummary = hsData.summary || {};
      setText('kpiHotspotsTotal', hsSummary.totalHotspots ?? 0);
      setText('kpiHotspotsHigh', hsSummary.highCount ?? 0);
      setText('kpiHotspotsCritical', hsSummary.criticalCount ?? 0);
      setText('kpiHotspotsIncreasing', hsSummary.increasingCount ?? 0);

      const areaDist = hsData.areaDistribution || [];
      renderOrUpdateChart('chartHotspotAreas', {
        type: 'bar',
        data: {
          labels: areaDist.length ? areaDist.map((a) => a.areaName.slice(0, 24)) : ['No Mapped Hotspots'],
          datasets: [
            {
              label: 'Clustered Complaints',
              data: areaDist.length ? areaDist.map((a) => a.count) : [0],
              backgroundColor: areaDist.length
                ? areaDist.map((a) =>
                    a.level === 'Critical activity'
                      ? '#EF4444'
                      : a.level === 'High activity'
                      ? '#F59E0B'
                      : '#6366F1'
                  )
                : ['#334155'],
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });

      // H. Phase 6: Predictive Insights, Forecasts & Recommendations
      const ins = insightsRes.data || {};
      const overallFc = ins.overallForecast || {};
      const methodBadge = document.getElementById('forecastMethodBadge');
      const limitNote = document.getElementById('forecastLimitationNote');
      if (methodBadge && overallFc.method) {
        methodBadge.textContent = overallFc.method;
      }
      if (limitNote && overallFc.note) {
        limitNote.textContent = `${overallFc.note} All future points are statistical estimates, not guaranteed outcomes.`;
      }

      const histSeries = ins.monthlySeries || [];
      const fcPoints = overallFc.forecasts || [];
      const allLabels = [...histSeries.map((h) => h.month), ...fcPoints.map((f) => `${f.month} (Est.)`)];
      const histData = [...histSeries.map((h) => h.count), ...fcPoints.map(() => null)];
      const estData = [
        ...histSeries.map((h, idx) => (idx === histSeries.length - 1 ? h.count : null)),
        ...fcPoints.map((f) => f.estimate),
      ];
      const upperData = [
        ...histSeries.map((h, idx) => (idx === histSeries.length - 1 ? h.count : null)),
        ...fcPoints.map((f) => f.upperBound),
      ];

      renderOrUpdateChart('chartHistoricalVsForecast', {
        type: 'line',
        data: {
          labels: allLabels.length ? allLabels : ['No Data'],
          datasets: [
            {
              label: 'Historical Complaints (Actual)',
              data: histData.length ? histData : [0],
              borderColor: '#3B82F6',
              backgroundColor: 'rgba(59, 130, 246, 0.16)',
              fill: true,
              tension: 0.3,
            },
            {
              label: 'Predicted Trend (Estimate)',
              data: estData,
              borderColor: '#A855F7',
              borderDash: [6, 4],
              tension: 0.3,
            },
            {
              label: 'Upper Uncertainty Bound',
              data: upperData,
              borderColor: 'rgba(168, 85, 247, 0.35)',
              borderDash: [2, 4],
              pointRadius: 0,
              tension: 0.3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });

      const catFc = ins.categoryForecasts || [];
      renderOrUpdateChart('chartCategoryForecast', {
        type: 'bar',
        data: {
          labels: catFc.map((c) => c.category.slice(0, 14)),
          datasets: [
            { label: 'Recent 14d (Actual)', data: catFc.map((c) => c.recentCount), backgroundColor: '#3B82F6', borderRadius: 4 },
            { label: 'Next-Month Estimate', data: catFc.map((c) => c.nextMonthEstimate), backgroundColor: '#A855F7', borderRadius: 4 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });

      const alertsEl = document.getElementById('emergingAlertsList');
      const alertsList = ins.emergingAlerts || [];
      if (alertsEl) {
        alertsEl.innerHTML = alertsList.length
          ? alertsList
              .map(
                (a) => `
              <div style="padding:10px 12px;border:1px solid #1E293B;border-radius:var(--radius-sm);margin-bottom:10px;background:#0F172A;">
                <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
                  <strong style="font-size:0.86rem;color:#F8FAFC;">${a.target}</strong>
                  <span class="badge ${a.severity === 'High' ? 'badge-high' : 'badge-medium'}">${a.severity}</span>
                </div>
                <div style="font-size:0.82rem;color:#CBD5E1;">${a.explanation}</div>
              </div>
            `
              )
              .join('')
          : '<p style="font-size:0.86rem;color:#94A3B8;">No unusual emerging spikes detected above baseline thresholds.</p>';
      }

      const insightsEl = document.getElementById('aiInsightsList');
      const insightsList = ins.insights || [];
      if (insightsEl) {
        insightsEl.innerHTML = insightsList.length
          ? insightsList
              .map(
                (item) => `
              <div style="padding:10px 12px;border:1px solid #1E293B;border-radius:var(--radius-sm);margin-bottom:10px;background:#0F172A;">
                <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
                  <strong style="font-size:0.86rem;color:#818CF8;">${item.title}</strong>
                  <span class="badge badge-progress">${item.metric}</span>
                </div>
                <div style="font-size:0.82rem;color:#CBD5E1;">${item.detail}</div>
              </div>
            `
              )
              .join('')
          : '<p style="font-size:0.86rem;color:#94A3B8;">No historical insights available yet.</p>';
      }

      const recsEl = document.getElementById('adminRecommendationsList');
      const recsList = ins.recommendations || [];
      if (recsEl) {
        recsEl.innerHTML = recsList.length
          ? recsList
              .map(
                (r) => `
              <div style="padding:12px;border:1px solid #1E293B;border-radius:var(--radius-sm);margin-bottom:10px;background:#0F172A;">
                <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
                  <strong style="font-size:0.88rem;color:#F8FAFC;">${r.target}</strong>
                  <span style="font-size:0.78rem;color:#818CF8;">${r.supportingData}</span>
                </div>
                <div style="font-size:0.82rem;color:#CBD5E1;margin-bottom:4px;"><strong>Reason:</strong> ${r.reason}</div>
                <div style="font-size:0.82rem;color:#10B981;margin-bottom:4px;"><strong>Suggested Action:</strong> ${r.suggestedAction}</div>
                <div style="font-size:0.76rem;color:#94A3B8;">${r.certaintyNote}</div>
              </div>
            `
              )
              .join('')
          : '<p style="font-size:0.86rem;color:#94A3B8;">No administrative recommendations triggered for the current dataset.</p>';
      }

      if (statusBanner) {
        statusBanner.style.display = 'none';
      }
    } catch (error) {
      if (statusBanner) {
        statusBanner.style.display = 'block';
        statusBanner.textContent = error.message || 'Unable to load analytics data.';
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (document.body.getAttribute('data-page-role') !== 'admin') return;
    if (!document.getElementById('chartStatusDist')) return;

    const refreshBtn = document.getElementById('refreshAnalyticsBtn');
    const startInput = document.getElementById('analyticsStartDate');
    const endInput = document.getElementById('analyticsEndDate');
    const categoryFilter = document.getElementById('categoryFilter');
    const statusFilter = document.getElementById('statusFilter');

    if (refreshBtn) refreshBtn.addEventListener('click', loadAdminAnalytics);
    if (startInput) startInput.addEventListener('change', loadAdminAnalytics);
    if (endInput) endInput.addEventListener('change', loadAdminAnalytics);
    if (categoryFilter) categoryFilter.addEventListener('change', loadAdminAnalytics);
    if (statusFilter) statusFilter.addEventListener('change', loadAdminAnalytics);

    loadAdminAnalytics();
  });

  window.CivicAnalytics = { loadAdminAnalytics };
})();
