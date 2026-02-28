import React from "react";
import type { RouteResponse } from "../api/routing";

interface DashboardPanelProps {
  routeData: RouteResponse | null;
  loading: boolean;
}

export const DashboardPanel: React.FC<DashboardPanelProps> = ({ routeData, loading }) => {
  if (!routeData && !loading) return null;

  return (
    <div className="dashboard-panel" style={{
      width: "350px",
      height: "100%",
      background: "rgba(255, 255, 255, 0.8)",
      backdropFilter: "blur(12px)",
      WebkitBackdropFilter: "blur(12px)",
      borderLeft: "1px solid rgba(255, 255, 255, 0.4)",
      boxShadow: "-4px 0 15px rgba(0, 0, 0, 0.05)",
      padding: "24px",
      display: "flex",
      flexDirection: "column",
      gap: "24px",
      overflowY: "auto",
      zIndex: 1000
    }}>
      {loading && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: "16px" }}>
          <div className="spinner" style={{
            width: "40px",
            height: "40px",
            border: "3px solid #f3f3f3",
            borderTop: "3px solid var(--brand-green)",
            borderRadius: "50%",
            animation: "spin 1s linear infinite"
          }}></div>
          <p style={{ color: "#64748b", fontSize: "14px", fontWeight: "500" }}>Optimizing GreenPath...</p>
          <style>{`
            @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
          `}</style>
        </div>
      )}

      {routeData && (
        <>
          <div className="panel-header">
            <h2 style={{ fontSize: "20px", fontWeight: "700", color: "#11181C", margin: 0 }}>🌱 Route Report</h2>
            <p style={{ fontSize: "12px", color: "#64748b", margin: "4px 0 0 0" }}>Analysis for your eco-friendly journey</p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div style={{ background: "rgba(34, 197, 94, 0.1)", padding: "16px", borderRadius: "16px", textAlign: "center", border: "1px solid rgba(34, 197, 94, 0.2)" }}>
              <div style={{ fontSize: "24px", marginBottom: "4px" }}>🍃</div>
              <div style={{ fontSize: "18px", fontWeight: "800", color: "#16a34a" }}>{(routeData.carbonSavedKg ?? 0).toFixed(2)}kg</div>
              <div style={{ fontSize: "11px", color: "#166534", fontWeight: "600", textTransform: "uppercase" }}>CO₂ Saved</div>
            </div>
            <div style={{ background: "rgba(245, 158, 11, 0.1)", padding: "16px", borderRadius: "16px", textAlign: "center", border: "1px solid rgba(245, 158, 11, 0.2)" }}>
              <div style={{ fontSize: "24px", marginBottom: "4px" }}>🪙</div>
              <div style={{ fontSize: "18px", fontWeight: "800", color: "#d97706" }}>{routeData.creditsEarned ?? 0}</div>
              <div style={{ fontSize: "11px", color: "#92400e", fontWeight: "600", textTransform: "uppercase" }}>Credits</div>
            </div>
          </div>

          {routeData.message && (
            <div style={{
              background: "rgba(34, 197, 94, 0.05)",
              borderLeft: "4px solid var(--brand-green)",
              padding: "12px",
              borderRadius: "0 8px 8px 0",
              fontSize: "13px",
              color: "#166534",
              fontWeight: "500"
            }}>
              ℹ️ {routeData.message}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "14px", fontWeight: "600", color: "#475569" }}>Route Confidence</span>
              <span style={{ fontSize: "14px", fontWeight: "700", color: "var(--brand-green)" }}>{Math.round((routeData.confidenceScore ?? 0) * 100)}%</span>
            </div>
            <div style={{ width: "100%", height: "8px", background: "#f1f5f9", borderRadius: "4px", overflow: "hidden" }}>
              <div style={{
                width: `${(routeData.confidenceScore ?? 0) * 100}%`,
                height: "100%",
                background: "linear-gradient(90deg, var(--brand-green-light), var(--brand-green))",
                borderRadius: "4px"
              }} />
            </div>
          </div>

          {routeData.optimizationTriggered && (
            <div style={{
              background: "rgba(239, 68, 68, 0.05)",
              borderLeft: "4px solid #ef4444",
              padding: "12px",
              borderRadius: "0 8px 8px 0"
            }}>
              <b style={{ fontSize: "13px", color: "#ef4444", display: "block", marginBottom: "2px" }}>Dynamic Optimization Active</b>
              <p style={{ fontSize: "12px", color: "#7f1d1d", margin: 0 }}>Rerouted around high-emission hotspots nearby.</p>
            </div>
          )}

          <div style={{
            marginTop: "auto",
            padding: "16px",
            backgroundColor: "#f8fafc",
            borderRadius: "16px",
            border: "1px solid #e2e8f0",
            display: "flex",
            flexDirection: "column",
            gap: "8px"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
              <span style={{ color: "#64748b" }}>Total Distance</span>
              <b style={{ color: "#1e293b" }}>{routeData.routes.find(r => r.id === (routeData.ecoRouteId || routeData.shortestRouteId))?.summary.totalDistance.toFixed(2)} km</b>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
              <span style={{ color: "#64748b" }}>Processing Time</span>
              <b style={{ color: "#1e293b" }}>{routeData.processingTimeMs ?? 0}ms</b>
            </div>
            {routeData.hotspotLocation && (
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                <span style={{ color: "#64748b" }}>Hotspot Detected</span>
                <b style={{ color: "#ef4444" }}>Yes</b>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
