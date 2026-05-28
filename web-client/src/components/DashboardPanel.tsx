import React, { useState } from "react";
import type { RouteResponse, Route } from "../api/routing";
import { StoreCarbonButton } from "./StoreCarbonButton";

interface DashboardPanelProps {
  routeData: RouteResponse | null;
  loading: boolean;
  onOpenAuth?: (callback?: () => void) => void;
  onCarbonStored?: () => void;
}

export const DashboardPanel: React.FC<DashboardPanelProps> = ({ 
  routeData, 
  loading,
  onOpenAuth,
  onCarbonStored
}) => {
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);

  if (!routeData && !loading) return null;

  // Auto-select eco route if not already selected
  const activeRouteId = selectedRouteId || routeData?.ecoRouteId || routeData?.routes?.[0]?.id;
  const selectedRoute = routeData?.routes?.find(r => r.id === activeRouteId);

  const isEcoRoute = selectedRoute?.id === routeData?.ecoRouteId;
  const isShortest = selectedRoute?.id === routeData?.shortestRouteId;
  const isAlternative = !isEcoRoute && !isShortest;

  const getRouteTypeLabel = (route: Route) => {
    if (route.id === routeData?.ecoRouteId) return "🟢 Eco (Recommended)";
    if (route.id === routeData?.shortestRouteId) return "🔵 Shortest Distance";
    return "⚪ Alternative";
  };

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
            <p style={{ fontSize: "12px", color: "#64748b", margin: "4px 0 0 0" }}>
              {routeData.routes?.length || 1} route(s) available
            </p>
          </div>

          {/* Route Selector - Show all routes */}
          {routeData.routes && routeData.routes.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <label style={{ fontSize: "12px", fontWeight: "700", color: "#475569", textTransform: "uppercase" }}>
                Select Route
              </label>
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {routeData.routes.map((route) => {
                  const isSelected = route.id === activeRouteId;
                  const isBest = route.id === routeData.ecoRouteId;
                  return (
                    <button
                      key={route.id}
                      onClick={() => setSelectedRouteId(route.id)}
                      style={{
                        padding: "12px",
                        borderRadius: "12px",
                        border: isSelected 
                          ? isBest 
                            ? "2px solid #22c55e"
                            : "2px solid #3b82f6"
                          : "1px solid #e2e8f0",
                        background: isSelected
                          ? isBest
                            ? "rgba(34, 197, 94, 0.1)"
                            : "rgba(59, 130, 246, 0.1)"
                          : "#f8fafc",
                        cursor: "pointer",
                        textAlign: "left",
                        transition: "all 0.2s ease",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div>
                        <div style={{
                          fontSize: "13px",
                          fontWeight: "600",
                          color: "#1e293b",
                          marginBottom: "2px"
                        }}>
                          {getRouteTypeLabel(route)}
                        </div>
                        <div style={{
                          fontSize: "11px",
                          color: "#64748b",
                          marginTop: "2px"
                        }}>
                          {route.summary.distanceKm.toFixed(1)} km • {route.summary.durationMin} min
                        </div>
                      </div>
                      <div style={{
                        fontSize: "14px",
                        fontWeight: "700",
                        color: route.summary.carbon >= 80 ? "#22c55e" : route.summary.carbon >= 50 ? "#f59e0b" : "#ef4444"
                      }}>
                        {route.summary.carbon}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Stats for selected route */}
          {selectedRoute && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div style={{ background: "rgba(34, 197, 94, 0.1)", padding: "16px", borderRadius: "16px", textAlign: "center", border: "1px solid rgba(34, 197, 94, 0.2)" }}>
                  <div style={{ fontSize: "24px", marginBottom: "4px" }}>📏</div>
                  <div style={{ fontSize: "18px", fontWeight: "800", color: "#16a34a" }}>{selectedRoute.summary.distanceKm.toFixed(1)}</div>
                  <div style={{ fontSize: "11px", color: "#166534", fontWeight: "600", textTransform: "uppercase" }}>km Distance</div>
                </div>
                <div style={{ 
                  background: selectedRoute.summary.carbon >= 80 ? "rgba(34, 197, 94, 0.1)" : "rgba(245, 158, 11, 0.1)", 
                  padding: "16px", 
                  borderRadius: "16px", 
                  textAlign: "center", 
                  border: selectedRoute.summary.carbon >= 80 ? "1px solid rgba(34, 197, 94, 0.2)" : "1px solid rgba(245, 158, 11, 0.2)" 
                }}>
                  <div style={{ fontSize: "24px", marginBottom: "4px" }}>⭐</div>
                  <div style={{ fontSize: "18px", fontWeight: "800", color: selectedRoute.summary.carbon >= 80 ? "#16a34a" : "#d97706" }}>{selectedRoute.summary.carbon}</div>
                  <div style={{ fontSize: "11px", color: selectedRoute.summary.carbon >= 80 ? "#166534" : "#92400e", fontWeight: "600", textTransform: "uppercase" }}>Credit Score</div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div style={{ background: "rgba(59, 130, 246, 0.1)", padding: "16px", borderRadius: "16px", textAlign: "center", border: "1px solid rgba(59, 130, 246, 0.2)" }}>
                  <div style={{ fontSize: "24px", marginBottom: "4px" }}>⏱️</div>
                  <div style={{ fontSize: "18px", fontWeight: "800", color: "#1e40af" }}>{selectedRoute.summary.durationMin}</div>
                  <div style={{ fontSize: "11px", color: "#172554", fontWeight: "600", textTransform: "uppercase" }}>Minutes</div>
                </div>
                <div style={{ background: "rgba(34, 197, 94, 0.1)", padding: "16px", borderRadius: "16px", textAlign: "center", border: "1px solid rgba(34, 197, 94, 0.2)" }}>
                  <div style={{ fontSize: "24px", marginBottom: "4px" }}>💨</div>
                  <div style={{ fontSize: "18px", fontWeight: "800", color: "#16a34a" }}>{selectedRoute.summary.averageAQI}</div>
                  <div style={{ fontSize: "11px", color: "#166534", fontWeight: "600", textTransform: "uppercase" }}>Avg AQI</div>
                </div>
              </div>
            </>
          )}

          {/* Rewards Summary */}
          <div style={{
            padding: "16px",
            backgroundColor: "#f0fdf4",
            borderRadius: "16px",
            border: "1px solid rgba(34, 197, 94, 0.3)",
            display: "flex",
            flexDirection: "column",
            gap: "8px"
          }}>

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
              <span style={{ color: "#166534", fontWeight: "600" }}>🪙 Credits Earned</span>
              <b style={{ color: "#16a34a" }}>
                {routeData.rewards?.creditsEarned ?? 0}
              </b>
            </div>
          </div>

          {/* Relative Comparison */}
          {routeData.routes && routeData.routes.length > 1 && (
            <div style={{
              background: isEcoRoute 
                ? "rgba(34, 197, 94, 0.05)"
                : "rgba(59, 130, 246, 0.05)",
              borderLeft: isEcoRoute ? "4px solid #22c55e" : "4px solid #3b82f6",
              padding: "12px",
              borderRadius: "0 8px 8px 0",
              fontSize: "13px",
              color: isEcoRoute ? "#166534" : "#172554",
              fontWeight: "500"
            }}>
              {isEcoRoute 
                ? "✨ This eco-friendly route optimizes travel while keeping reasonable travel time"
                : isShortest
                ? "⚡ This is the fastest route by distance"
                : "🛣️ This is an alternative route option"
              }
            </div>
          )}

          {routeData.optimizationTriggered && (
            <div style={{
              background: "rgba(239, 68, 68, 0.05)",
              borderLeft: "4px solid #ef4444",
              padding: "12px",
              borderRadius: "0 8px 8px 0"
            }}>
              <b style={{ fontSize: "13px", color: "#ef4444", display: "block", marginBottom: "2px" }}>🚨 Dynamic Optimization Active</b>
              <p style={{ fontSize: "12px", color: "#7f1d1d", margin: 0 }}>Route adjusted to avoid high-risk hotspots.</p>
            </div>
          )}

          <div style={{ marginTop: "auto" }}>
            <StoreCarbonButton 
              routeData={routeData}
              onOpenAuth={onOpenAuth || (() => {})}
              onSuccess={onCarbonStored}
            />
          </div>
        </>
      )}
    </div>
  );
};
