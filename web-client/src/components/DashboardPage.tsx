import React, { useState } from "react";
import { LeafletMap } from "./LeafletMap";
import { Sidebar } from "./Sidebar";
import { AnalyticsView } from "./AnalyticsView";
import { calculateRoute, type RouteResponse } from "../api/routing";
import { runSimulation, type SimulationResult } from "../api/simulate";
import { Navbar } from "./Navbar";
import { DashboardPanel } from "./DashboardPanel";

/**
 * Modern dashboard with a structured layout: Navbar, Sidebar, Map, and Analytics Panel.
 */
import { type Location } from "./LocationSearchInput";

interface DashboardPageProps {
  onOpenAuth?: (callback?: () => void) => void;
}

const DashboardPage: React.FC<DashboardPageProps> = ({ onOpenAuth }) => {
  const [origin, setOrigin] = useState<Location | null>(null);
  const [destination, setDestination] = useState<Location | null>(null);
  const [routeData, setRouteData] = useState<RouteResponse | null>(null);
  const [selectedIntervention, setSelectedIntervention] = useState<string | null>(null);
  const [simulationResult, setSimulationResult] = useState<SimulationResult | null>(null);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleCalculateRoute = async () => {
    if (!origin || !destination) {
      alert("Please select both origin and destination");
      return;
    }
    setLoading(true);
    console.log('ORIGIN:', origin);
    console.log('DESTINATION:', destination);
    try {
      const data = await calculateRoute(
        { lat: origin.lat, lon: origin.lon },
        { lat: destination.lat, lon: destination.lon }
      );
      setRouteData(data);
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Failed to find route. Try nearby locations.");
    } finally {
      setLoading(false);
    }
  };

  const handleSimulate = async () => {
    if (!selectedIntervention || !origin) return;
    setLoading(true);
    try {
      const result = await runSimulation({
        blockId: 1,
        intervention: selectedIntervention,
        currentAQI: 85,
        lat: origin.lat,
        lon: origin.lon,
        buildingDensity: "high",
        areaType: "urban",
        treeDensity: "low",
        treeCount: 5,
        traffic: "heavy"
      });
      setSimulationResult(result);
      setShowAnalytics(true);
    } catch (err) {
      console.error(err);
      alert("Simulation failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ width: "100vw", height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden", backgroundColor: "#f8fafc" }}>
      <Navbar />

      <div style={{ flex: 1, display: "flex", overflow: "hidden", position: "relative" }}>
        <Sidebar
          onLocateMe={(lat, lon) => setOrigin({ name: "Current Location", lat, lon })}
          onSelectIntervention={setSelectedIntervention}
          onSimulate={handleSimulate}
          selectedIntervention={selectedIntervention}
          onSetOrigin={setOrigin}
          onSetDestination={setDestination}
          onCalculateRoute={handleCalculateRoute}
          origin={origin}
          destination={destination}
          loading={loading}
        />

        <main style={{ flex: 1, position: "relative", height: "100%" }}>
          <LeafletMap
            origin={origin}
            destination={destination}
            setOrigin={setOrigin}
            setDestination={setDestination}
            routeData={routeData}
            loading={loading}
          />

          {showAnalytics && simulationResult && (
            <AnalyticsView
              initialAQI={85}
              newAQI={simulationResult.newAQI}
              reductionAmount={simulationResult.reductionAmount}
              intervention={selectedIntervention || ""}
              estimatedCost={simulationResult.estimatedCost}
              traffic="heavy"
              buildingDensity="high"
              result={simulationResult}
              onClose={() => setShowAnalytics(false)}
            />
          )}
        </main>

        <DashboardPanel 
          routeData={routeData} 
          loading={loading}
          onOpenAuth={onOpenAuth}
          onCarbonStored={() => {
            // Refresh route data or similar actions
            console.log('Carbon credits stored successfully');
          }}
        />
      </div>
    </div>
  );
};

export default DashboardPage;