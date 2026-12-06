/**
 * CivicLens AI - Public Transparency Dashboard Controller (Phase 5)
 */
(function () {
  'use strict';

  const chartInstances = {};
  let pubMap = null;
  let pubMarkersLayer = null;
  let pubHeatLayer = null;
  let recentPage = 1;

  function renderOrUpdateChart(canvasId, config) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;
    if (chartInstances[canvasId]) {
      chartInstances[canvasId].destroy();
    }
    chartInstances[canvasId] = new Chart(canvas.getContext('2d'), config);
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }

  function getFilters() {
    return {
      startDate: document.getElementById('pubStartDate')?.value || '',
      category: document.getElementById('pubCategoryFilter')?.value || 'all',
      area: document.getElementById('pubAreaFilter')?.value || 'all',
      status: document.getElementById('pubStatusFilter')?.value || 'all',
    };
  }

  async function loadPublicDashboard() {
    if (!window.CivicAPI) return;

    const banner = document.getElementById('pubStatusBanner');
    const params = getFilters();

    if (typeof Chart !== 'undefined') {
      Chart.defaults.color = '#CBD5E1';
      Chart.defaults.borderColor = 'rgba(148, 163, 184, 0.14)';
    }

    if (banner) {
      banner.style.display = 'block';
      banner.textContent = 'Loading public civic statistics...';
    }

    try {
      const [ovRes, areaRes, catRes, trendRes, mapRes, recentRes] =
        await Promise.all([
          window.CivicAPI.getPublicOverview(params),
          window.CivicAPI.getPublicAreas(params),
          window.CivicAPI.getPublicCategories(params),
          window.CivicAPI.getPublicTrends(params),
          window.CivicAPI.getPublicMap(params),
          window.CivicAPI.getPublicRecent({ ...params, page: recentPage, limit: 8 }),
        ]);

      const ov = ovRes.data || {};
      const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };

      setText('pubTotal', ov.total ?? 0);
      setText('pubResolved', ov.resolved ?? 0);
      setText('pubPending', ov.pending ?? 0);
      setText('pubActive', (ov.underReview ?? 0) + (ov.inProgress ?? 0));
      setText('pubUnderReviewSub', `${ov.underReview ?? 0} under review • ${ov.inProgress ?? 0} in progress`);
      setText('pubResRate', `${ov.resolutionPercentage ?? 0}%`);
      setText(
        'pubAvgTime',
        ov.avgResolutionHours !== null && ov.avgResolutionHours !== undefined
          ? `${ov.avgResolutionHours} hrs`
          : 'N/A'
      );

      // Category Chart
      const cats = (catRes.data && catRes.data.categories) || [];
      renderOrUpdateChart('pubChartCategories', {
        type: 'bar',
        data: {
          labels: cats.map((c) => c.category.slice(0, 14)),
          datasets: [
            { label: 'Resolved', data: cats.map((c) => c.resolved), backgroundColor: '#10B981', borderRadius: 4 },
            { label: 'Pending / Active', data: cats.map((c) => c.pending), backgroundColor: '#6366F1', borderRadius: 4 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } },
        },
      });

      // Trends Chart
      const trends = (trendRes.data && trendRes.data.trends) || [];
      renderOrUpdateChart('pubChartTrends', {
        type: 'line',
        data: {
          labels: trends.length ? trends.map((t) => t.month) : ['No Data'],
          datasets: [
            {
              label: 'Total Reported',
              data: trends.length ? trends.map((t) => t.total) : [0],
              borderColor: '#6366F1',
              backgroundColor: 'rgba(99, 102, 241, 0.16)',
              fill: true,
              tension: 0.3,
            },
            {
              label: 'Resolved',
              data: trends.length ? trends.map((t) => t.resolved) : [0],
              borderColor: '#10B981',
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

      // Areas Table + Dropdown
      const areas = (areaRes.data && areaRes.data.areas) || [];
      const areaSelect = document.getElementById('pubAreaFilter');
      if (areaSelect && areaSelect.options.length <= 1 && areas.length > 0) {
        areas.forEach((a) => {
          const opt = document.createElement('option');
          opt.value = a.area;
          opt.textContent = a.area;
          areaSelect.appendChild(opt);
        });
      }

      const areasBody = document.getElementById('pubAreasBody');
      if (areasBody) {
        areasBody.innerHTML = areas.length
          ? areas
              .map(
                (a) => `
              <tr>
                <td style="font-weight:600;color:#F8FAFC;">${a.area}</td>
                <td>${a.total}</td>
                <td style="color:#10B981;">${a.resolved}</td>
                <td style="color:#F59E0B;">${a.pending}</td>
                <td>${a.topCategory}</td>
                <td><strong>${a.resolutionPercentage}%</strong></td>
              </tr>
            `
              )
              .join('')
          : '<tr><td colspan="6" class="empty-state">No area records available for the selected filters.</td></tr>';
      }

      // Public Map
      if (typeof L !== 'undefined' && document.getElementById('pubCivicMap')) {
        if (!pubMap) {
          pubMap = L.map('pubCivicMap', { zoomControl: true }).setView([28.6139, 77.209], 11);
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 18,
            attribution: '&copy; OpenStreetMap contributors',
          }).addTo(pubMap);
          pubMarkersLayer = L.layerGroup().addTo(pubMap);
        }

        const mapData = mapRes.data || {};
        const markers = mapData.markers || [];
        const heatPts = mapData.heatmapPoints || [];

        pubMarkersLayer.clearLayers();
        if (pubHeatLayer) {
          pubMap.removeLayer(pubHeatLayer);
          pubHeatLayer = null;
        }

        if (typeof L.heatLayer === 'function' && heatPts.length > 0) {
          pubHeatLayer = L.heatLayer(heatPts, { radius: 26, blur: 18 }).addTo(pubMap);
        }

        const bounds = [];
        markers.forEach((m) => {
          if (!m.location) return;
          const color = m.status === 'Resolved' ? '#10B981' : '#F59E0B';
          const circle = L.circleMarker([m.location.latitude, m.location.longitude], {
            radius: 7,
            fillColor: color,
            color: '#FFFFFF',
            weight: 1.5,
            fillOpacity: 0.85,
          });

          circle.bindPopup(`
            <strong>${m.complaintId}</strong><br/>
            <span>Category: ${m.category}</span><br/>
            <span>Area: ${m.area}</span><br/>
            <span>Status: ${m.status}</span><br/>
            <span>Date: ${formatDate(m.createdAt)}</span><br/>
            <small>${m.shortDescription}</small>
          `);
          circle.addTo(pubMarkersLayer);
          bounds.push([m.location.latitude, m.location.longitude]);
        });

        if (bounds.length > 0) {
          pubMap.fitBounds(bounds, { padding: [32, 32], maxZoom: 13 });
        }

        const mapNote = document.getElementById('pubMapNote');
        if (mapNote) {
          mapNote.textContent = `Displaying ${markers.length} generalized area marker(s) across ${(mapData.summary && mapData.summary.totalHotspots) || 0} hotspot zone(s).`;
        }
      }

      // Recent Public Complaints + Pagination
      const recentData = recentRes.data || {};
      const recentItems = recentData.complaints || [];
      const recentBody = document.getElementById('pubRecentBody');
      if (recentBody) {
        recentBody.innerHTML = recentItems.length
          ? recentItems
              .map(
                (c) => `
              <tr>
                <td class="table-id">${c.complaintId}</td>
                <td>${c.category}</td>
                <td>${c.area}</td>
                <td>${c.shortDescription}</td>
                <td><span class="badge ${c.status === 'Resolved' ? 'badge-resolved' : 'badge-pending'}">${c.status}</span></td>
                <td>${formatDate(c.createdAt)}</td>
              </tr>
            `
              )
              .join('')
          : '<tr><td colspan="6" class="empty-state">No public reports match the selected filters.</td></tr>';
      }

      const pag = recentData.pagination;
      const pagEl = document.getElementById('pubPagination');
      if (pagEl && pag) {
        pagEl.innerHTML = `
          <span style="font-size:0.85rem;color:#94A3B8;">Page ${pag.page} of ${pag.totalPages} (${pag.total} records)</span>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-outline btn-sm" id="pubPrevBtn" ${pag.page <= 1 ? 'disabled' : ''}>Previous</button>
            <button type="button" class="btn btn-outline btn-sm" id="pubNextBtn" ${pag.page >= pag.totalPages ? 'disabled' : ''}>Next</button>
          </div>
        `;
        document.getElementById('pubPrevBtn')?.addEventListener('click', () => {
          recentPage = pag.page - 1;
          loadPublicDashboard();
        });
        document.getElementById('pubNextBtn')?.addEventListener('click', () => {
          recentPage = pag.page + 1;
          loadPublicDashboard();
        });
      }

      if (banner) banner.style.display = 'none';
    } catch (error) {
      if (banner) {
        banner.style.display = 'block';
        banner.textContent = error.message || 'Unable to load public transparency data.';
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    ['pubStartDate', 'pubCategoryFilter', 'pubAreaFilter', 'pubStatusFilter'].forEach(
      (id) => {
        document.getElementById(id)?.addEventListener('change', () => {
          recentPage = 1;
          loadPublicDashboard();
        });
      }
    );

    document.getElementById('pubRefreshBtn')?.addEventListener('click', loadPublicDashboard);

    loadPublicDashboard();
  });
})();
