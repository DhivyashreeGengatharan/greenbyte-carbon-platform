import axios from "axios";

const API_URL = "http://127.0.0.1:5001/api/route";
const HEALTH_URL = "http://127.0.0.1:5001/test";

export interface RoutePoint {
  lat: number;
  lon: number;
  aqi: number;
}

export interface RouteSegment {
  start: [number, number];
  end: [number, number];
  aqi: number;
  length: number;
  score: number;
}

export interface RouteSummary {
  totalDistance: number;
  totalPollutionScore: number;
  totalCarbonScore: number;
  averageAQI: number;
  numSamplingPoints: number;
  validPoints: number;
  duration?: number;
}

export interface Route {
  id: string;
  type: 'shortest' | 'alternative' | 'optimized';
  geometry: {
    type: string;
    coordinates: [number, number][];
  };
  path: RoutePoint[];
  summary: RouteSummary;
  segments: RouteSegment[];
}

export interface InterventionZone {
  lat: number;
  lon: number;
  aqi: number;
  type: 'high' | 'moderate';
}

export interface RouteResponse {
  routes: Route[];
  shortestRouteId: string;
  ecoRouteId: string;
  shortestRouteIndex?: number;
  ecoRouteIndex?: number;
  similar?: boolean;
  message?: string;
  carbonSavedKg: number;
  creditsEarned: number;
  hotspotLocation?: { lat: number; lon: number } | null;
  optimizationTriggered: boolean;
  confidenceScore: number;
  processingTimeMs: number;
  comparison?: {
    percentageDifference: number;
    classification: "cleaner" | "similar" | "worse";
  };
  interventionZones?: InterventionZone[];
  noAlternativeRoute?: boolean;
  fallback?: boolean;
  error?: string;
}

export interface RouteRequest {
  origin: { lat: number; lon: number };
  destination: { lat: number; lon: number };
}

async function checkConnectivity() {
  console.log('[Frontend] Testing backend connectivity at:', HEALTH_URL);
  try {
    await axios.get(HEALTH_URL, { timeout: 5000 });
    console.log('[Frontend] Backend is reachable');
  } catch (err) {
    // Warn only – do not block route calculation
    console.warn('[Frontend] Connectivity pre-check failed (will attempt route anyway):', (err as any)?.message);
  }
}

export async function calculateRoute(
  origin: { lat: number; lon: number },
  destination: { lat: number; lon: number }
): Promise<RouteResponse> {
  // Pre-flight check
  await checkConnectivity();

  const payload = {
    origin,
    destination
  };

  console.log('[Frontend] Request payload:', JSON.stringify(payload, null, 2));
  console.log("Calling backend:", API_URL);
  console.log('[Frontend] Calling:', API_URL);

  try {
    const res = await axios.post<RouteResponse>(
      API_URL,
      payload,
      {
        timeout: 90000,
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    console.log('[Frontend] Full response:', JSON.stringify(res.data, null, 2));
    console.log('[Frontend] Response status:', res.status);

    if (!res.data || !res.data.routes || !Array.isArray(res.data.routes) || res.data.routes.length === 0) {
      const errorMsg = res.data?.error || 'Invalid response from server: missing routes array';
      console.error('[Frontend] Invalid response:', errorMsg);
      throw new Error(errorMsg);
    }

    if (!res.data.shortestRouteId || !res.data.ecoRouteId) {
      const errorMsg = 'Invalid response from server: missing route IDs';
      console.error('[Frontend] Invalid response:', errorMsg);
      throw new Error(errorMsg);
    }

    return res.data;
  } catch (err: any) {
    if (axios.isAxiosError(err)) {
      if (err.response) {
        const errorMsg = err.response.data?.error || err.response.data?.message || `HTTP ${err.response.status}: ${err.response.statusText || 'Server error'}`;
        console.error('[Frontend] Server error response:', errorMsg);
        throw new Error(errorMsg);
      } else if (err.request) {
        console.error('[Frontend] Network error: No response received');
        throw new Error('Network error: Could not reach server. Is the backend running on port 5001?');
      } else {
        console.error('[Frontend] Request setup error:', err.message);
        throw new Error(err.message);
      }
    } else if (err instanceof Error) {
      console.error('[Frontend] Error:', err.message);
      throw err;
    } else {
      console.error('[Frontend] Unknown error:', err);
      throw new Error('Unknown error occurred');
    }
  }
}
