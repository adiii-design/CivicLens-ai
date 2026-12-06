/**
 * CivicLens AI - Interactive Leaflet.js Map, Heatmap & Hotspot Detection (Phase 3)
 */
(function () {
  'use strict';

  const DEFAULT_CENTER = [28.6139, 77.209];
  const STATUS_COLORS = {
    Submitted: '#F59E0B',
    'Under Review': '#F59E0B',
    Assigned: '#6366F1',
    'In Progress': '#3B82F6',
    Resolved: '#10B981',
  };

  const HOTSPOT_COLORS = {
    'Critical activity': '#EF4444',
    'High activity': '#F59E0B',
    'Moderate activity': '#6366F1',
    'Low activity': '#38BDF8',
  };

  let mapInstance = null;
  let markersLayer = null;
  let hotspotsLayer = null;
  let trendsLayer = null;
  let heatLayer = null;

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }

  function initSidebarToggle() {
    const sidebar = document.getElementById('appSidebar');
    const toggleBtn = document.getElementById('sidebarToggle');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (!sidebar || !toggleBtn) return;

    const close = () => {
      sidebar.classList.remove('open');
      if (backdrop) backdrop.classList.remove('open');
    };
    toggleBtn.addEventListener('click', () => {
      const open = sidebar.classList.toggle('open');
      if (backdrop) backdrop.classList.toggle('open', open);
    });
    if (backdrop) backdrop.addEventListener('click', close);
  }

  function renderSelectedMarker(c) {
    const panel = document.getElementById('selectedMarkerPanel');
    if (!panel) return;
    panel.innerHTML = `
      <div class="detail-list">
        <div class="detail-row"><span class="detail-key">Complaint ID</span><span class="detail-val">${c.complaintId}</span></div>
        <div class="detail-row"><span class="detail-key">Title</span><span class="detail-val">${c.title}</span></div>
        <div class="detail-row"><span class="detail-key">Category</span><span class="detail-val">${c.category}</span></div>
        <div class="detail-row"><span class="detail-key">Status</span><span class="detail-val">${c.status}</span></div>
        <div class="detail-row"><span class="detail-key">Submitted</span><span class="detail-val">${formatDate(c.createdAt)}</span></div>
        <div class="detail-row"><span class="detail-key">Location</span><span class="detail-val">${c.location ? c.location.address : '—'}</span></div>
      </div>
    `;
  }

  async function renderSelectedHotspot(hotspot, filterParams) {
    const panel = document.getElementById('selectedMarkerPanel');
    if (!panel || !window.CivicAPI) return;

    const badgeClass =
      hotspot.level === 'Critical activity'
        ? 'badge-high'
        : hotspot.level === 'High activity'
        ? 'badge-medium'
        : hotspot.level === 'Moderate activity'
        ? 'badge-progress'
        : 'badge-low';

    panel.innerHTML = `
      <div class="detail-list">
        <div class="detail-row">
          <span class="detail-key">Hotspot Area</span>
          <span class="detail-val">${hotspot.areaName}</span>
        </div>
        <div class="detail-row">
          <span class="detail-key">Activity Level</span>
          <span class="detail-val"><span class="badge ${badgeClass}">${hotspot.level}</span></span>
        </div>
        <div class="detail-row"><span class="detail-key">Total Complaints</span><span class="detail-val">${hotspot.totalComplaints}</span></div>
        <div class="detail-row"><span class="detail-key">Top Category</span><span class="detail-val">${hotspot.topCategory}</span></div>
        <div class="detail-row"><span class="detail-key">Unresolved / Pending</span><span class="detail-val">${hotspot.unresolvedCount} (${hotspot.pendingCount} pending)</span></div>
        <div class="detail-row"><span class="detail-key">Resolved</span><span class="detail-val">${hotspot.resolvedCount}</span></div>
        <div class="detail-row"><span class="detail-key">Recent 7d Trend</span><span class="detail-val">${hotspot.isIncreasing ? 'Increasing' : 'Stable'} (${hotspot.recentCount} recent)</span></div>
      </div>
      <div style="margin-top:14px;padding-top:12px;border-top:1px solid #1E293B;">
        <div style="font-size:0.84rem;font-weight:700;color:#F8FAFC;margin-bottom:8px;">Related Complaints</div>
        <div id="hotspotRelatedList" style="font-size:0.84rem;color:#94A3B8;">Loading hotspot complaints...</div>
      </div>
    `;

    try {
      const res = await window.CivicAPI.getHotspotDetails(hotspot.hotspotId, {
        ...filterParams,
        limit: 6,
      });
      const listEl = document.getElementById('hotspotRelatedList');
      const items = (res.data && res.data.complaints) || [];
      if (!listEl) return;

      if (!items.length) {
        listEl.innerHTML = '<p>No matching records in this hotspot.</p>';
        return;
      }

      listEl.innerHTML = items
        .map(
          (c) => `
          <div style="padding:8px 0;border-bottom:1px solid #1E293B;">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <strong style="color:#818CF8;">${c.complaintId}</strong>
              <span>${c.status}</span>
            </div>
            <div style="color:#E2E8F0;font-weight:500;">${c.title}</div>
            <div style="font-size:0.76rem;color:#94A3B8;">${c.category} &bull; ${formatDate(c.createdAt)}</div>
          </div>
        `
        )
        .join('');
    } catch (err) {
      const listEl = document.getElementById('hotspotRelatedList');
      if (listEl) listEl.innerHTML = `<p style="color:#EF4444;">${err.message}</p>`;
    }
  }

  function renderUnmappedList(items) {
    const container = document.getElementById('unmappedList');
    const badge = document.getElementById('unmappedCountBadge');
    if (badge) badge.textContent = items.length;
    if (!container) return;

    if (!items.length) {
      container.innerHTML =
        '<p style="font-size:0.86rem;color:#94A3B8;">All matching complaints have valid coordinates.</p>';
      return;
    }

    container.innerHTML = items
      .map(
        (c) => `
      <div class="detail-row" style="flex-direction:column;align-items:flex-start;gap:3px;padding-bottom:10px;">
        <div style="display:flex;justify-content:space-between;width:100%;">
          <strong style="font-size:0.84rem;color:#818CF8;">${c.complaintId}</strong>
          <span style="font-size:0.78rem;color:#94A3B8;">${c.status}</span>
        </div>
        <div style="font-size:0.85rem;font-weight:600;color:#F8FAFC;">${c.title}</div>
        <div style="font-size:0.78rem;color:#94A3B8;">${c.location ? c.location.address : 'No address'}</div>
      </div>
    `
      )
      .join('');
  }

  async function initMapPage() {
    const mapEl = document.getElementById('civicMap');
    if (!mapEl || !window.CivicAPI || typeof L === 'undefined') return;

    initSidebarToggle();

    try {
      const meRes = await window.CivicAPI.getCurrentUser();
      const user = meRes.data && meRes.data.user;
      if (!user || user.role !== 'admin') {
        window.location.href = 'dashboard.html';
        return;
      }
    } catch (error) {
      if (error.status === 401) window.location.href = 'login.html';
      return;
    }

    mapInstance = L.map('civicMap', { zoomControl: true }).setView(DEFAULT_CENTER, 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(mapInstance);

    markersLayer = L.layerGroup().addTo(mapInstance);
    hotspotsLayer = L.layerGroup().addTo(mapInstance);
    trendsLayer = L.layerGroup().addTo(mapInstance);

    const layerModeEl = document.getElementById('mapLayerMode');
    const categoryFilter = document.getElementById('mapCategoryFilter');
    const statusFilter = document.getElementById('mapStatusFilter');
    const startDateEl = document.getElementById('mapStartDate');
    const endDateEl = document.getElementById('mapEndDate');
    const refreshBtn = document.getElementById('refreshMapBtn');
    const statusMsg = document.getElementById('mapStatusMessage');

    async function loadMapData() {
      if (statusMsg) statusMsg.textContent = 'Loading map markers and hotspot clusters...';
      const filterParams = {
        category: categoryFilter ? categoryFilter.value : 'all',
        status: statusFilter ? statusFilter.value : 'all',
        startDate: startDateEl ? startDateEl.value : '',
        endDate: endDateEl ? endDateEl.value : '',
      };
      const layerMode = layerModeEl ? layerModeEl.value : 'both';

      try {
        const [mapRes, hotspotRes, insightsRes] = await Promise.all([
          window.CivicAPI.getMapComplaints(filterParams),
          window.CivicAPI.getHotspots(filterParams),
          window.CivicAPI.getInsightsOverview(filterParams),
        ]);

        const { mappedComplaints, unmappedComplaints } = mapRes.data;
        const { hotspots, heatmapPoints, summary } = hotspotRes.data;
        const increasingAreas = (insightsRes.data && insightsRes.data.increasingAreasForMap) || [];

        markersLayer.clearLayers();
        hotspotsLayer.clearLayers();
        trendsLayer.clearLayers();
        if (heatLayer) {
          mapInstance.removeLayer(heatLayer);
          heatLayer = null;
        }

        const bounds = [];

        if (layerMode === 'both' || layerMode === 'markers') {
          mappedComplaints.forEach((c) => {
            const lat = c.location.latitude;
            const lng = c.location.longitude;
            const color = STATUS_COLORS[c.status] || '#6366F1';

            const marker = L.circleMarker([lat, lng], {
              radius: 7,
              fillColor: color,
              color: '#FFFFFF',
              weight: 1.5,
              opacity: 1,
              fillOpacity: 0.9,
            });

            marker.bindPopup(`
              <strong>${c.complaintId}</strong><br/>
              ${c.title}<br/>
              <span>Category: ${c.category}</span><br/>
              <span>Status: ${c.status}</span><br/>
              <span>Date: ${formatDate(c.createdAt)}</span>
            `);

            marker.on('click', () => renderSelectedMarker(c));
            marker.addTo(markersLayer);
            bounds.push([lat, lng]);
          });
        }

        if (layerMode === 'both' || layerMode === 'heatmap') {
          if (typeof L.heatLayer === 'function' && heatmapPoints.length > 0) {
            heatLayer = L.heatLayer(heatmapPoints, {
              radius: 28,
              blur: 20,
              maxZoom: 15,
            }).addTo(mapInstance);
          }

          hotspots.forEach((h) => {
            const color = HOTSPOT_COLORS[h.level] || '#6366F1';
            const radius = Math.min(28, 12 + h.totalComplaints * 2);

            const circle = L.circleMarker([h.centerLat, h.centerLng], {
              radius,
              fillColor: color,
              color: '#FFFFFF',
              weight: 2,
              opacity: 0.95,
              fillOpacity: 0.42,
            });

            circle.bindTooltip(
              `${h.areaName}: ${h.totalComplaints} report(s) [${h.level}]`,
              { direction: 'top' }
            );
            circle.on('click', () => renderSelectedHotspot(h, filterParams));
            circle.addTo(hotspotsLayer);
            bounds.push([h.centerLat, h.centerLng]);
          });
        }

        if (bounds.length > 0) {
          mapInstance.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
        }

        // Phase 6: Distinct dashed purple ring for areas with rising trend estimates (not confirmed incidents)
        increasingAreas.forEach((area) => {
          const trendRing = L.circleMarker([area.centerLat, area.centerLng], {
            radius: 18,
            color: '#A855F7',
            weight: 2.5,
            dashArray: '5, 5',
            fillColor: '#A855F7',
            fillOpacity: 0.1,
          });
          trendRing.bindTooltip(
            `Rising Trend (Estimate): ${area.area} (${area.recentCount} recent vs ${area.baselineCount} baseline)`,
            { direction: 'bottom' }
          );
          trendRing.addTo(trendsLayer);
        });

        renderUnmappedList(unmappedComplaints || []);
        if (statusMsg) {
          statusMsg.textContent = `Showing ${mappedComplaints.length} mapped complaint(s) across ${summary.totalHotspots} hotspot zone(s) (${summary.criticalCount} critical, ${summary.highCount} high). ${unmappedComplaints.length} unmapped.`;
        }
      } catch (error) {
        if (statusMsg) statusMsg.textContent = error.message || 'Failed to load map data.';
      }
    }

    if (layerModeEl) layerModeEl.addEventListener('change', loadMapData);
    if (categoryFilter) categoryFilter.addEventListener('change', loadMapData);
    if (statusFilter) statusFilter.addEventListener('change', loadMapData);
    if (startDateEl) startDateEl.addEventListener('change', loadMapData);
    if (endDateEl) endDateEl.addEventListener('change', loadMapData);
    if (refreshBtn) refreshBtn.addEventListener('click', loadMapData);

    loadMapData();
  }

  document.addEventListener('DOMContentLoaded', initMapPage);
})();
