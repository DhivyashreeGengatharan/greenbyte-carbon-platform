import LocationSearchInput, { type Location } from "./LocationSearchInput";

interface Props {
  onLocateMe: (lat: number, lon: number) => void
  onSelectIntervention: (value: string | null) => void;
  onSimulate: () => void;
  selectedIntervention: string | null;
  selectedBlockCount?: number;
  onSetOrigin: (location: Location | null) => void;
  onSetDestination: (location: Location | null) => void;
  onCalculateRoute: () => void;
  origin: Location | null;
  destination: Location | null;
  loading: boolean;
}

const interventions = [
  {
    id: "green-wall",
    name: "Green Wall",
    emoji: "🌿",
    description: "Vertical gardens reducing heat",
    cost: 12000,
    rate: "₹40 / sq.ft"
  },
  {
    id: "algae-panel",
    name: "Algae Panel",
    emoji: "🧪",
    description: "Bio-reactive air purification",
    cost: 25000,
    rate: "₹85 / sq.ft"
  },
  {
    id: "direct-air-capture",
    name: "Direct Air Capture",
    emoji: "🏭",
    description: "Industrial air filtration",
    cost: 80000,
    rate: "₹40,000 / unit"
  },
  {
    id: "retrofit",
    name: "Building Retrofit",
    emoji: "🏗️",
    description: "Insulation & Envelope upgrades",
    cost: 45000,
    rate: "₹15 / sq.ft"
  },
  {
    id: "biochar",
    name: "Biochar",
    emoji: "🪨",
    description: "Soil nutrient enrichment",
    cost: 8000,
    rate: "₹2 / sq.ft"
  },
  {
    id: "cool-roof",
    name: "Cool Roof + Solar",
    emoji: "☀️",
    description: "High albedo & Renewable energy",
    cost: 35000,
    rate: "₹12 / sq.ft"
  }
];

export const Sidebar: React.FC<Props> = ({
  onLocateMe,
  onSelectIntervention,
  onSimulate,
  selectedIntervention,
  onSetOrigin,
  onSetDestination,
  onCalculateRoute,
  origin,
  destination,
  loading,
}) => {
  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        onLocateMe(position.coords.latitude, position.coords.longitude);
      },
      (error) => {
        console.error(error);
        alert("Unable to retrieve your location");
      },
      { enableHighAccuracy: true }
    );
  };
  return (
    <aside className="sidebar-container" style={{
      width: "320px",
      height: "100%",
      background: "#ffffff",
      borderRight: "1px solid rgba(0,0,0,0.05)",
      display: "flex",
      flexDirection: "column",
      flexShrink: 0,
      zIndex: 1000,
      overflow: "hidden"
    }}>
      <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "24px", overflowY: "auto", flex: 1 }}>
        <div className="section-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ fontSize: "18px", fontWeight: "600", color: "#11181C", margin: 0 }}>📍 Navigation</h2>
            <p style={{ fontSize: "12px", color: "#64748b", margin: "4px 0 0 0" }}>Select points for your green route</p>
          </div>
          <button
            onClick={handleLocateMe}
            style={{ padding: "8px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "white", cursor: "pointer", fontSize: "16px" }}
            title="Locate Me"
          >
            🎯
          </button>
        </div>

        <div className="search-section" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="input-field">
            <label style={{ fontSize: "12px", fontWeight: "700", color: "#475569", marginBottom: "6px", display: "block", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              Origin
            </label>
            <LocationSearchInput
              placeholder="Search origin..."
              onSelect={onSetOrigin}
              icon="🎯"
            />
          </div>

          <div className="input-field">
            <label style={{ fontSize: "12px", fontWeight: "700", color: "#475569", marginBottom: "6px", display: "block", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              Destination
            </label>
            <LocationSearchInput
              placeholder="Search destination..."
              onSelect={onSetDestination}
              icon="🏁"
            />
          </div>

          <button
            onClick={onCalculateRoute}
            disabled={!origin || !destination || loading}
            style={{
              width: "100%",
              padding: "14px",
              borderRadius: "12px",
              border: "none",
              backgroundColor: (origin && destination && !loading) ? "#11181C" : "#e2e8f0",
              color: (origin && destination && !loading) ? "white" : "#94a3b8",
              fontSize: "14px",
              fontWeight: "700",
              cursor: (origin && destination && !loading) ? "pointer" : "not-allowed",
              transition: "all 0.2s",
              marginTop: "8px",
              boxShadow: (origin && destination && !loading) ? "0 4px 12px rgba(0,0,0,0.1)" : "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px"
            }}
          >
            {loading ? (
              <>
                <span className="loading-spinner" style={{
                  width: "16px",
                  height: "16px",
                  border: "2px solid rgba(255,255,255,0.3)",
                  borderTop: "2px solid white",
                  borderRadius: "50%",
                  animation: "spin 0.8s linear infinite"
                }}></span>
                Calculating...
              </>
            ) : (
              "Calculate Green Route"
            )}
          </button>
        </div>

        <div className="interventions-section" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: "700", color: "#475569", margin: "12px 0 4px 0", textTransform: "uppercase", letterSpacing: "0.5px" }}>🌿 Interventions</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {interventions.map((item) => (
              <button
                key={item.id}
                onClick={() => onSelectIntervention(item.name)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px",
                  borderRadius: "12px",
                  border: selectedIntervention === item.name ? "2px solid var(--brand-green)" : "1px solid #f1f5f9",
                  backgroundColor: selectedIntervention === item.name ? "rgba(34, 197, 94, 0.05)" : "#f8fafc",
                  textAlign: "left",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
              >
                <span style={{ fontSize: "24px" }}>{item.emoji}</span>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ fontSize: "14px", fontWeight: "600", color: "#11181C" }}>{item.name}</span>
                  <span style={{ fontSize: "11px", color: "#64748b" }}>{item.description}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ padding: "16px 24px", borderTop: "1px solid #f1f5f9" }}>
        <button
          className="simulate-btn"
          onClick={onSimulate}
          disabled={!selectedIntervention || loading}
          style={{
            width: "100%",
            padding: "14px",
            borderRadius: "12px",
            border: "none",
            backgroundColor: (selectedIntervention && !loading) ? "var(--brand-green)" : "#cbd5e1",
            color: "white",
            fontSize: "16px",
            fontWeight: "700",
            cursor: (selectedIntervention && !loading) ? "pointer" : "not-allowed",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px"
          }}
        >
          {loading ? (
            <>
              <span className="loading-spinner" style={{
                width: "18px",
                height: "18px",
                border: "2px solid rgba(255,255,255,0.3)",
                borderTop: "2px solid white",
                borderRadius: "50%",
                animation: "spin 0.8s linear infinite"
              }}></span>
              Processing...
            </>
          ) : (
            <><span>▶️</span> Run Simulation</>
          )}
        </button>
      </div>
    </aside>
  );
};