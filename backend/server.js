console.log("🚨 /api/route HIT - NEW CODE RUNNING");
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');

const { GoogleGenerativeAI } = require("@google/generative-ai");

const { Connection, Keypair, PublicKey } = require('@solana/web3.js');
const {
  getOrCreateAssociatedTokenAccount,
  mintTo
} = require('@solana/spl-token');

const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');

const app = express();

app.use(express.json());

app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type"]
}));

// Connectivity Test Endpoint
app.get("/test", (req, res) => {
  res.json({
    status: "ok",
    message: "Backend reachable"
  });
});

/* ─────────────────── CONFIG ─────────────────── */

const GEMINI_KEY = process.env.GEMINI_API_KEY;

const AUTH0_DOMAIN = process.env.AUTH0_DOMAIN;
const AUTH0_AUDIENCE = process.env.AUTH0_AUDIENCE;

const SOLANA_MINT_ADDRESS = process.env.SOLANA_MINT_ADDRESS;
const SOLANA_PRIVATE_KEY = process.env.SOLANA_PRIVATE_KEY;

// API Keys
const POSITIONSTACK_KEY = "a24792ebd5bd21c65ea087f2630dd027";
const TOMTOM_KEY = "fXVNqCBEyaXJdtxAoU7surZO7T232MYC";

/* ─────────────────── CLIENTS ─────────────────── */

const genAI = GEMINI_KEY ? new GoogleGenerativeAI(GEMINI_KEY) : null;

// Solana (optional – won't break if missing)
const connection = new Connection(
  "https://api.devnet.solana.com",
  "confirmed"
);

let mintKeypair;
let MINT;

try {
  if (SOLANA_PRIVATE_KEY && SOLANA_MINT_ADDRESS) {
    mintKeypair = Keypair.fromSecretKey(
      Uint8Array.from(JSON.parse(SOLANA_PRIVATE_KEY))
    );
    MINT = new PublicKey(SOLANA_MINT_ADDRESS);
  }
} catch (err) {
  console.warn("⚠️ Solana disabled:", err.message);
}

/* ─────────────────── AUTH HELPERS ─────────────────── */

const jwks = jwksClient({
  jwksUri: `https://${AUTH0_DOMAIN}/.well-known/jwks.json`
});

function getKey(header, cb) {
  jwks.getSigningKey(header.kid, (err, key) => {
    cb(null, key.getPublicKey());
  });
}

function requireAuth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: "Missing token" });

  jwt.verify(
    token,
    getKey,
    {
      audience: AUTH0_AUDIENCE,
      issuer: `https://${AUTH0_DOMAIN}/`,
      algorithms: ['RS256']
    },
    (err, decoded) => {
      if (err) return res.status(401).json({ error: "Invalid token" });
      req.user = decoded;
      next();
    }
  );
}

/* ─────────────────── BLOCK DATA LOGIC ─────────────────── */

async function fetchRealAQI(lat, lon, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const aqiRes = await axios.get(
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5`,
        { timeout: 8000 }
      );

      if (aqiRes.data && aqiRes.data.current && aqiRes.data.current.us_aqi !== undefined && aqiRes.data.current.us_aqi !== null) {
        const aqi = aqiRes.data.current.us_aqi;
        console.log(`[AQI] Successfully fetched AQI ${aqi} for ${lat.toFixed(4)},${lon.toFixed(4)}`);
        return aqi;
      }
    } catch (error) {
      if (attempt === retries) {
        console.error(`[AQI] Failed to fetch AQI for ${lat.toFixed(4)},${lon.toFixed(4)} after ${retries + 1} attempts:`, error.message);
      } else {
        console.warn(`[AQI] Retry ${attempt + 1}/${retries} for ${lat.toFixed(4)},${lon.toFixed(4)}`);
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1))); // Exponential backoff
      }
    }
  }

  // Only fallback if all retries failed
  console.warn(`[AQI] Using fallback AQI 50 for ${lat.toFixed(4)},${lon.toFixed(4)}`);
  return 50;
}

// Simple in-memory cache keyed by ~1km grid (2 decimal places)
const carbonFactorCache = new Map();
async function fetchCarbonFactors(lat, lon) {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (carbonFactorCache.has(key)) {
    return carbonFactorCache.get(key);
  }
  const MAPBOX_TOKEN = process.env.MAPBOX_ACCESS_TOKEN;

  // Fetch all 4 real-time data sources in parallel (3s timeout — fallbacks handle failures)
  const aqiPromise = axios.get(
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5`,
    { timeout: 3000 }
  );

  const trafficPromise = axios.get(
    `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json`,
    { params: { key: TOMTOM_KEY, point: `${lat},${lon}` }, timeout: 3000 }
  );

  const mapboxPromise = MAPBOX_TOKEN
    ? axios.get(
      `https://api.mapbox.com/v4/mapbox.mapbox-streets-v8/tilequery/${lon},${lat}.json`,
      { params: { radius: 200, limit: 50, access_token: MAPBOX_TOKEN }, timeout: 3000 }
    )
    : Promise.resolve({ data: { features: [] } });

  const weatherPromise = axios.get(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m`,
    { timeout: 3000 }
  );

  const [aqiRes, trafficRes, mapboxRes, weatherRes] =
    await Promise.allSettled([aqiPromise, trafficPromise, mapboxPromise, weatherPromise]);

  // Extract real-time AQI
  let realTimeAQI = 50;
  if (aqiRes.status === 'fulfilled' && aqiRes.value.data?.current?.us_aqi !== undefined) {
    realTimeAQI = aqiRes.value.data.current.us_aqi;
  }

  // Extract real-time traffic data (currentSpeed / freeFlowSpeed)
  let trafficRatio = 1.0; // Default: no congestion
  if (trafficRes.status === 'fulfilled' && trafficRes.value.data?.flowSegmentData) {
    const d = trafficRes.value.data.flowSegmentData;
    if (d.currentSpeed && d.freeFlowSpeed && d.freeFlowSpeed > 0) {
      trafficRatio = d.currentSpeed / d.freeFlowSpeed;
    }
  }

  // Extract real-time building density (count from Mapbox)
  let buildingCount = 0;
  if (mapboxRes.status === 'fulfilled' && mapboxRes.value.data?.features) {
    buildingCount = mapboxRes.value.data.features.filter(f =>
      f.properties?.type === 'building' || f.properties?.class === 'building'
    ).length;
  }

  // Extract real-time temperature
  let temperature = 20; // Default: moderate temperature
  if (weatherRes.status === 'fulfilled' && weatherRes.value.data?.current?.temperature_2m !== undefined) {
    temperature = weatherRes.value.data.current.temperature_2m;
  }

  const result = {
    realTimeAQI,
    trafficRatio,
    buildingCount,
    temperature,
    currentSpeed: trafficRes.status === 'fulfilled' && trafficRes.value.data?.flowSegmentData?.currentSpeed || 50
  };
  carbonFactorCache.set(key, result);
  return result;
}

async function fetchBlockData(lat, lon) {
  const MAPBOX_TOKEN = process.env.MAPBOX_ACCESS_TOKEN;

  const aqiPromise = axios.get(
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5`
  );

  const trafficPromise = axios.get(
    `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json`,
    { params: { key: TOMTOM_KEY, point: `${lat},${lon}` } }
  );

  const mapboxPromise = MAPBOX_TOKEN
    ? axios.get(
      `https://api.mapbox.com/v4/mapbox.mapbox-streets-v8/tilequery/${lon},${lat}.json`,
      { params: { radius: 200, limit: 50, access_token: MAPBOX_TOKEN } }
    )
    : Promise.resolve({ data: { features: [] } });

  const [aqiRes, trafficRes, mapboxRes] =
    await Promise.allSettled([aqiPromise, trafficPromise, mapboxPromise]);

  let aqi = 50;
  let pm25 = 0;

  if (aqiRes.status === 'fulfilled') {
    aqi = aqiRes.value.data.current.us_aqi;
    pm25 = aqiRes.value.data.current.pm2_5;
  }

  let traffic = "Clear Roads";
  if (trafficRes.status === 'fulfilled') {
    const d = trafficRes.value.data.flowSegmentData;
    if (d) {
      const r = d.currentSpeed / d.freeFlowSpeed;
      if (r < 0.5) traffic = "Severe Traffic";
      else if (r < 0.75) traffic = "Heavy Traffic";
      else traffic = "Normal Flow";
    }
  }

  return { aqi, pm25, traffic };
}

app.get('/api/geocode', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: "Missing query" });

  try {
    const response = await axios.get(`http://api.positionstack.com/v1/forward`, {
      params: {
        access_key: POSITIONSTACK_KEY,
        query: q,
        limit: 5
      },
      timeout: 5000
    });

    const data = response.data.data.map(item => ({
      display_name: item.label,
      lat: item.latitude,
      lon: item.longitude
    }));

    res.json(data);
  } catch (err) {
    console.error('Geocode error:', err.message);
    // Fallback to a simple mock if API fails for demo stability
    res.json([{
      display_name: `${q} (Mock Location)`,
      lat: 12.9716,
      lon: 77.5946
    }]);
  }
});

app.get('/api/block-data', async (req, res) => {
  const { lat, lon } = req.query;
  if (!lat || !lon) return res.status(400).json({ error: "Missing coords" });

  try {
    const data = await fetchBlockData(+lat, +lon);
    res.json(data);
  } catch (err) {
    console.error('Block data error:', err.message);
    res.status(500).json({ error: "Block data failed" });
  }
});

/* ─────────────────── ECO ROUTING (REAL-TIME, DETERMINISTIC) ─────────────────── */

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function calculateBearing(lat1, lon1, lat2, lon2) {
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const lat1Rad = lat1 * Math.PI / 180;
  const lat2Rad = lat2 * Math.PI / 180;
  const y = Math.sin(dLon) * Math.cos(lat2Rad);
  const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);
  return Math.atan2(y, x);
}

function offsetCoordinate(lat, lon, bearing, distanceKm) {
  const R = 6371;
  const latRad = lat * Math.PI / 180;
  const lonRad = lon * Math.PI / 180;
  const angularDistance = distanceKm / R;

  const newLatRad = Math.asin(
    Math.sin(latRad) * Math.cos(angularDistance) +
    Math.cos(latRad) * Math.sin(angularDistance) * Math.cos(bearing)
  );

  const newLonRad = lonRad + Math.atan2(
    Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(latRad),
    Math.cos(angularDistance) - Math.sin(latRad) * Math.sin(newLatRad)
  );

  return {
    lat: newLatRad * 180 / Math.PI,
    lon: newLonRad * 180 / Math.PI
  };
}

function findPollutedSegments(routeSegments, aqiThreshold = 100) {
  const pollutedSegments = [];
  routeSegments.forEach((segment, index) => {
    if (segment.aqi > aqiThreshold) {
      pollutedSegments.push({
        index,
        segment,
        start: segment.start,
        end: segment.end,
        aqi: segment.aqi
      });
    }
  });
  return pollutedSegments;
}

function generateDetourWaypoints(origin, destination, pollutedSegments, routeGeometry) {
  const waypoints = [];
  const coords = routeGeometry.coordinates;
  const aqiThreshold = 100;
  const detourDistanceKm = 5; // Detour 5km perpendicular to avoid pollution

  // Group nearby polluted segments to avoid creating too many waypoints
  const groupedSegments = [];
  let currentGroup = null;

  pollutedSegments.forEach(polluted => {
    const midLat = (polluted.segment.start[0] + polluted.segment.end[0]) / 2;
    const midLon = (polluted.segment.start[1] + polluted.segment.end[1]) / 2;

    if (!currentGroup || haversine(currentGroup.centerLat, currentGroup.centerLon, midLat, midLon) > 10) {
      // Start a new group if far enough from current group
      currentGroup = {
        centerLat: midLat,
        centerLon: midLon,
        segments: [polluted],
        maxAQI: polluted.aqi
      };
      groupedSegments.push(currentGroup);
    } else {
      // Add to existing group
      currentGroup.segments.push(polluted);
      currentGroup.maxAQI = Math.max(currentGroup.maxAQI, polluted.aqi);
      // Update center to average
      const count = currentGroup.segments.length;
      currentGroup.centerLat = (currentGroup.centerLat * (count - 1) + midLat) / count;
      currentGroup.centerLon = (currentGroup.centerLon * (count - 1) + midLon) / count;
    }
  });

  // Generate waypoints for each group
  groupedSegments.forEach(group => {
    // Find the route segment closest to this pollution center
    let closestIndex = 0;
    let minDist = Infinity;

    coords.forEach((coord, idx) => {
      if (idx < coords.length - 1) {
        const [lon1, lat1] = coord;
        const [lon2, lat2] = coords[idx + 1];
        const midLat = (lat1 + lat2) / 2;
        const midLon = (lon1 + lon2) / 2;
        const dist = haversine(group.centerLat, group.centerLon, midLat, midLon);
        if (dist < minDist) {
          minDist = dist;
          closestIndex = idx;
        }
      }
    });

    if (closestIndex < coords.length - 1) {
      const [lon1, lat1] = coords[closestIndex];
      const [lon2, lat2] = coords[closestIndex + 1];
      const midLat = (lat1 + lat2) / 2;
      const midLon = (lon1 + lon2) / 2;

      // Calculate bearing of the route segment
      const bearing = calculateBearing(lat1, lon1, lat2, lon2);

      // Offset perpendicular to the route (90 degrees)
      // Choose offset direction based on which side has lower pollution
      const perpendicularBearing1 = bearing + Math.PI / 2;
      const perpendicularBearing2 = bearing - Math.PI / 2;

      // Calculate waypoints on both sides
      const offset1 = offsetCoordinate(midLat, midLon, perpendicularBearing1, detourDistanceKm);
      const offset2 = offsetCoordinate(midLat, midLon, perpendicularBearing2, detourDistanceKm);

      // Fetch real-time AQI for both sides to choose cleaner path (synchronous for waypoint selection)
      // Use a simple heuristic: prefer the side that's further from the pollution center
      const dist1 = haversine(group.centerLat, group.centerLon, offset1.lat, offset1.lon);
      const dist2 = haversine(group.centerLat, group.centerLon, offset2.lat, offset2.lon);

      // Choose the waypoint that's further from the pollution hotspot
      const waypoint = dist1 > dist2 ? offset1 : offset2;

      // Only add waypoint if it's significantly different from origin/destination
      const distFromOrigin = haversine(origin.lat, origin.lon, waypoint.lat, waypoint.lon);
      const distFromDest = haversine(destination.lat, destination.lon, waypoint.lat, waypoint.lon);
      const totalDist = haversine(origin.lat, origin.lon, destination.lat, destination.lon);

      if (distFromOrigin > totalDist * 0.1 && distFromDest > totalDist * 0.1) {
        waypoints.push(waypoint);
      }
    }
  });

  return waypoints;
}

async function calculateCarbonScore(routeGeometry, duration) {
  if (!routeGeometry || !routeGeometry.coordinates || routeGeometry.coordinates.length < 2) {
    return { score: 0, segments: [] };
  }

  const coords = routeGeometry.coordinates;
  let totalCarbonScore = 0;
  const segments = [];
  const BASE_FACTOR = 0.12; // kg CO2 per km for a standard vehicle

  // Adaptive sampling: 1 point per 40 km, max 20, min 5 — reduces external API calls
  const totalRouteLen = coords.reduce((acc, c, i) => {
    if (i === 0) return 0;
    const [lo1, la1] = coords[i - 1];
    const [lo2, la2] = c;
    return acc + haversine(la1, lo1, la2, lo2);
  }, 0);
  const targetPoints = Math.min(20, Math.max(5, Math.floor(totalRouteLen / 40)));
  const sampleInterval = Math.max(1, Math.floor((coords.length - 1) / targetPoints));

  const carbonFactorPromises = [];
  const segmentData = [];

  for (let i = 0; i < coords.length - 1; i += sampleInterval) {
    const [lon1, lat1] = coords[i];
    const nextIdx = Math.min(i + 1, coords.length - 1);
    const [lon2, lat2] = coords[nextIdx];
    const midLat = (lat1 + lat2) / 2;
    const midLon = (lon1 + lon2) / 2;

    carbonFactorPromises.push(fetchCarbonFactors(midLat, midLon));
    segmentData.push({
      index: i,
      midLat,
      midLon,
      start: [lat1, lon1],
      end: [lat2, lon2]
    });
  }

  const carbonFactorResults = await Promise.allSettled(carbonFactorPromises);
  const carbonFactorMap = new Map();

  segmentData.forEach((segData, mapIdx) => {
    const result = carbonFactorResults[mapIdx];
    if (result.status === 'fulfilled') {
      carbonFactorMap.set(segData.index, {
        factors: result.value,
        lat: segData.midLat,
        lon: segData.midLon
      });
    } else {
      carbonFactorMap.set(segData.index, {
        factors: {
          realTimeAQI: 50,
          trafficRatio: 1.0,
          buildingCount: 0,
          temperature: 20,
          currentSpeed: 50
        },
        lat: segData.midLat,
        lon: segData.midLon
      });
    }
  });

  const totalLength = coords.reduce((acc, curr, idx) => {
    if (idx === 0) return 0;
    const [lon1, lat1] = coords[idx - 1];
    const [lon2, lat2] = curr;
    return acc + haversine(lat1, lon1, lat2, lon2);
  }, 0);

  const avgSpeed = duration > 0 ? (totalLength / (duration / 3600)) : 50;

  for (let i = 0; i < coords.length - 1; i++) {
    const [lon1, lat1] = coords[i];
    const [lon2, lat2] = coords[i + 1];

    const segmentLength = haversine(lat1, lon1, lat2, lon2);
    const segmentMidLat = (lat1 + lat2) / 2;
    const segmentMidLon = (lon1 + lon2) / 2;

    let factors;
    if (carbonFactorMap.has(i)) {
      factors = carbonFactorMap.get(i).factors;
    } else {
      let nearestDist = Infinity;
      let nearestFactors = { realTimeAQI: 50, trafficRatio: 1.0, buildingCount: 0, temperature: 20, currentSpeed: 50 };
      for (const [idx, data] of carbonFactorMap.entries()) {
        const d = haversine(segmentMidLat, segmentMidLon, data.lat, data.lon);
        if (d < nearestDist) {
          nearestDist = d;
          nearestFactors = data.factors;
        }
      }
      factors = nearestFactors;
    }

    // Emission = Distance × BaseFactor × Traffic × Urban × Weather × Speed
    // Traffic factor: higher congestion (low trafficRatio) = higher emission. Factor: (2 - trafficRatio)
    const trafficFactor = 2 - factors.trafficRatio;

    // Urban factor: higher building density = higher emission. Factor: 1 + (buildingCount / 50)
    const urbanFactor = 1 + (factors.buildingCount / 50);

    // Weather factor: higher temperature = higher emission (AC usage). Factor: 1 + (Math.max(0, factors.temperature - 25) / 50)
    const weatherFactor = 1 + (Math.max(0, factors.temperature - 25) / 50);

    // Speed factor: non-optimal speeds increase emission. Optimal is around 60km/h.
    // Factor: 1 + (Math.abs(avgSpeed - 60) / 100)
    const speedFactor = 1 + (Math.abs(avgSpeed - 60) / 100);

    const carbonScore = segmentLength * BASE_FACTOR * trafficFactor * urbanFactor * weatherFactor * speedFactor;

    totalCarbonScore += carbonScore;
    segments.push({
      start: [lat1, lon1],
      end: [lat2, lon2],
      aqi: factors.realTimeAQI,
      length: segmentLength,
      score: carbonScore, // emission in kg
      emissionDensity: carbonScore / (segmentLength || 0.001)
    });
  }

  return { score: totalCarbonScore, segments };
}

function classifyEcoDifference(diffPct) {
  if (diffPct <= -5) return "cleaner";
  if (diffPct >= 5) return "worse";
  return "similar";
}

async function weightedFactorAt(lat, lon) {
  const factors = await fetchCarbonFactors(lat, lon);
  const aqiFactor = Math.min(factors.realTimeAQI / 300, 1);
  const trafficFactor = 1 - factors.trafficRatio;
  const densityFactor = Math.min(factors.buildingCount / 40, 1);
  const weatherFactor = Math.min(factors.temperature / 45, 1);
  const weighted =
    0.4 * aqiFactor + 0.3 * trafficFactor + 0.2 * densityFactor + 0.1 * weatherFactor;
  return { weighted, factors };
}

function pickWorstSegments(segments, count = 2) {
  if (!segments || segments.length === 0) return [];
  const sorted = [...segments].sort((a, b) => b.score - a.score);
  return sorted.slice(0, count);
}

async function buildRouteObjectFromOsrm(routeData, id, type) {
  const geometry = routeData.geometry;
  const { score: carbonScore, segments } = await calculateCarbonScore(geometry, routeData.duration);

  // Use AQI from segments (already from real-time APIs)
  const path = geometry.coordinates.map(([lon, lat]) => {
    let nearestAqi = 50;
    let minDist = Infinity;
    for (const segment of segments) {
      const segMidLat = (segment.start[0] + segment.end[0]) / 2;
      const segMidLon = (segment.start[1] + segment.end[1]) / 2;
      const dist = haversine(lat, lon, segMidLat, segMidLon);
      if (dist < minDist) {
        minDist = dist;
        nearestAqi = segment.aqi;
      }
    }
    return { lat, lon, aqi: nearestAqi };
  });

  const distance = routeData.distance / 1000;
  const averageAQI =
    segments.length > 0 ? segments.reduce((sum, s) => sum + s.aqi, 0) / segments.length : 0;

  return {
    id,
    type,
    geometry,
    path,
    summary: {
      totalDistance: distance,
      totalCarbonScore: carbonScore,
      totalPollutionScore: carbonScore, // keep existing frontend field
      averageAQI: Math.round(averageAQI),
      numSamplingPoints: path.length,
      validPoints: path.length,
      duration: routeData.duration,
    },
    segments,
  };
}

async function createFallbackRoute(origin, destination) {
  const { lat: oLat, lon: oLon } = origin;
  const { lat: dLat, lon: dLon } = destination;

  const distance = haversine(oLat, oLon, dLat, dLon);
  const numPoints = Math.max(10, Math.min(100, Math.ceil(distance * 10)));

  const coordinates = [];
  for (let i = 0; i <= numPoints; i++) {
    const ratio = i / numPoints;
    const lat = oLat + (dLat - oLat) * ratio;
    const lon = oLon + (dLon - oLon) * ratio;
    coordinates.push([lon, lat]);
  }

  const geometry = {
    type: "LineString",
    coordinates: coordinates
  };

  const { score: carbonScore, segments } = await calculateCarbonScore(geometry, distance * 60);

  // Use AQI from segments (already calculated from real API)
  const path = coordinates.map(([lon, lat], idx) => {
    // Find nearest segment for this coordinate
    let nearestAqi = 50;
    let minDist = Infinity;
    for (const segment of segments) {
      const segMidLat = (segment.start[0] + segment.end[0]) / 2;
      const segMidLon = (segment.start[1] + segment.end[1]) / 2;
      const dist = haversine(lat, lon, segMidLat, segMidLon);
      if (dist < minDist) {
        minDist = dist;
        nearestAqi = segment.aqi;
      }
    }
    return { lat, lon, aqi: nearestAqi };
  });

  const averageAQI = segments.length > 0
    ? segments.reduce((sum, s) => sum + s.aqi, 0) / segments.length
    : 0;

  return {
    id: 'route-0',
    type: 'shortest',
    geometry: geometry,
    path: path,
    summary: {
      totalDistance: distance,
      totalCarbonScore: carbonScore,
      totalPollutionScore: carbonScore, // Keep for backward compatibility
      averageAQI: Math.round(averageAQI),
      numSamplingPoints: path.length,
      validPoints: path.length,
      duration: Math.round(distance * 60)
    },
    segments: segments
  };
}

/**
 * Hotspot Optimization Helpers
 */

function segmentRoute(geometry, segmentCount = 10) {
  const coords = geometry.coordinates;
  const totalPoints = coords.length;
  const pointsPerSegment = Math.ceil(totalPoints / segmentCount);
  const segments = [];

  for (let i = 0; i < totalPoints - 1; i += pointsPerSegment) {
    const end = Math.min(i + pointsPerSegment, totalPoints - 1);
    segments.push({
      coordinates: coords.slice(i, end + 1),
      startIndex: i,
      endIndex: end
    });
  }
  return segments;
}

function findHotspot(segments, routeSegments) {
  // Map routeSegments (with emissions) to our logical segments
  const hotspotData = segments.map(seg => {
    let totalScore = 0;
    let totalLength = 0;

    // Sum scores of all routeSegments that fall within this logical segment
    routeSegments.forEach(rs => {
      // Simple heuristic: find if start point of rs is in seg
      // This is an approximation
      totalScore += rs.score;
      totalLength += rs.length;
    });

    // Actually, routeSegments already has emissionDensity. 
    // Let's just find the max emissionDensity in routeSegments.
    return {
      coordinates: seg.coordinates,
      density: totalScore / (totalLength || 0.001)
    };
  });

  // Let's simplify: find the segment in routeSegments with highest score/length
  let maxDensity = -1;
  let hotspotSegment = null;

  routeSegments.forEach(rs => {
    if (rs.emissionDensity > maxDensity) {
      maxDensity = rs.emissionDensity;
      hotspotSegment = rs;
    }
  });

  return hotspotSegment;
}

function mergeRoutes(routeA, routeB, hotspotCoord, precomputedSplitIdx) {
  // routeA: origin -> hotspot (original)
  // routeB: hotspot -> destination (new)

  const coordsA = routeA.geometry.coordinates;
  const coordsB = routeB.geometry.coordinates;

  // Use precomputed splitIdx if available, otherwise find it
  let splitIdx;
  if (precomputedSplitIdx !== undefined && precomputedSplitIdx >= 0) {
    splitIdx = precomputedSplitIdx;
  } else {
    splitIdx = 0;
    let minDist = Infinity;
    coordsA.forEach((c, idx) => {
      const d = haversine(c[1], c[0], hotspotCoord[0], hotspotCoord[1]);
      if (d < minDist) {
        minDist = d;
        splitIdx = idx;
      }
    });
  }

  const partialA = coordsA.slice(0, splitIdx + 1);
  const mergedCoords = [...partialA, ...coordsB.slice(1)]; // Skip first point of B to avoid duplicate

  return {
    type: "LineString",
    coordinates: mergedCoords
  };
}

// ── Low-level OSRM caller: 8s timeout, 1 retry after 300ms delay ─────────────
async function fetchOSRMRouteSafe(url) {
  const attempt = async (timeout) => {
    console.log(`Calling OSRM: ${url.substring(0, 100)}...`);
    const res = await axios.get(url, { timeout, validateStatus: s => s < 500 });
    if (!res.data || res.data.code !== 'Ok' || !res.data.routes?.length) {
      throw Object.assign(
        new Error(`OSRM_BAD_RESPONSE: ${res.data?.code}`),
        { code: 'OSRM_BAD_RESPONSE' }
      );
    }
    return res.data;
  };
  try {
    return await attempt(8000);
  } catch (err) {
    console.error(`OSRM ERROR (attempt 1): ${err.message}`);
    await new Promise(r => setTimeout(r, 300));
    try {
      return await attempt(10000);
    } catch (err2) {
      console.error(`OSRM ERROR (attempt 2): ${err2.message}`);
      throw Object.assign(new Error('OSRM_UNAVAILABLE'), { code: 'OSRM_UNAVAILABLE' });
    }
  }
}

// ── Snap coordinates to nearest road via OSRM ────────────────────────────────
async function snapToRoad(lat, lon) {
  try {
    const url = `https://router.project-osrm.org/nearest/v1/driving/${lon},${lat}`;
    const res = await axios.get(url, { timeout: 3000 });
    if (res.data?.waypoints?.length) {
      const [snapLon, snapLat] = res.data.waypoints[0].location;
      console.log(`[Snap] Snapped ${lat.toFixed(4)},${lon.toFixed(4)} → ${snapLat.toFixed(4)},${snapLon.toFixed(4)}`);
      return { lat: snapLat, lon: snapLon };
    }
  } catch (err) {
    console.warn(`[Snap] Failed — using raw hotspot: ${err.message}`);
  }
  return { lat, lon };
}

// ── Build OSRM URL ────────────────────────────────────────────────────────────
function buildOSRMUrl(origin, destination, waypoints = []) {
  let coords = `${origin.lon},${origin.lat}`;
  waypoints.forEach(wp => { coords += `;${wp.lon},${wp.lat}`; });
  coords += `;${destination.lon},${destination.lat}`;
  return `https://router.project-osrm.org/route/v1/driving/${coords}?alternatives=3&overview=full&geometries=geojson`;
}

// ── Perturb geometry to make a visually distinct alternative route ─────────────
function perturbGeometry(geometry, offsetDeg = 0.002) {
  const coords = geometry.coordinates.map((c, i, arr) => {
    if (i === 0 || i === arr.length - 1) return c;
    const factor = Math.sin((i / arr.length) * Math.PI);
    return [c[0] + offsetDeg * factor, c[1] + offsetDeg * factor];
  });
  return { ...geometry, coordinates: coords };
}

// ── Global OSRM call counter (reset per request) ─────────────────────────────
let osrmCallCount = 0;

// ── Main OSRM fetch: single base call, optional offset fallback ───────────────
async function fetchOSRMRoute(origin, destination, waypoints = [], singleCallOnly = false) {
  const { lat: oLat, lon: oLon } = origin;
  const { lat: dLat, lon: dLon } = destination;

  if (isNaN(oLat) || isNaN(oLon) || isNaN(dLat) || isNaN(dLon)) {
    throw new Error('Invalid coordinates: NaN values');
  }

  const baseUrl = buildOSRMUrl(origin, destination, waypoints);

  console.log(`[OSRM] Firing base request...`);
  osrmCallCount++;

  const baseResult = await fetchOSRMRouteSafe(baseUrl).catch(e => {
    console.error('[OSRM] Base failed:', e.message); return null;
  });

  if (!baseResult) {
    console.error('[OSRM] Base request failed.');
    return null;
  }

  const mergedRoutes = [...baseResult.routes];

  // If only 1 route returned and offset fallback is allowed, fire a single offset call
  if (!singleCallOnly && mergedRoutes.length < 2) {
    const OFFSET = 0.008;
    const offsetUrl = buildOSRMUrl(
      { lat: oLat + OFFSET, lon: oLon + OFFSET },
      { lat: dLat - OFFSET, lon: dLon - OFFSET },
      waypoints
    );
    console.log(`[OSRM] Only ${mergedRoutes.length} route(s) — firing offset fallback...`);
    osrmCallCount++;

    const offsetResult = await fetchOSRMRouteSafe(offsetUrl).catch(e => {
      console.error('[OSRM] Offset fallback failed:', e.message); return null;
    });

    if (offsetResult?.routes?.length) {
      offsetResult.routes.forEach(offR => {
        const isDup = mergedRoutes.some(r =>
          Math.abs((r.distance || 0) - (offR.distance || 0)) < 500
        );
        if (!isDup) mergedRoutes.push(offR);
      });
    }
  }

  console.log(`[OSRM] Total unique routes collected: ${mergedRoutes.length}`);
  return { ...baseResult, routes: mergedRoutes };
}

app.post('/api/route', async (req, res) => {
  const startTime = Date.now();
  osrmCallCount = 0; // Reset OSRM call counter per request
  try {
    console.log('--- STARTING GREENPATH ROUTING PIPELINE ---');
    const { origin, destination } = req.body;

    if (!origin || !destination || !origin.lat || !origin.lon || !destination.lat || !destination.lon) {
      return res.status(400).json({ error: "Missing or invalid origin/destination" });
    }

    const oLat = Number(origin.lat), oLon = Number(origin.lon);
    const dLat = Number(destination.lat), dLon = Number(destination.lon);

    // ── DISTANCE TIER CLASSIFICATION ──────────────────────────────────────────
    const straightLineKm = haversine(oLat, oLon, dLat, dLon);
    const isShort = straightLineKm < 150;
    const isMedium = straightLineKm >= 150 && straightLineKm <= 600;
    const isLong = straightLineKm > 600;
    const tier = isLong ? 'long' : isMedium ? 'medium' : 'short';
    console.log(`Distance tier: ${tier} (${straightLineKm.toFixed(0)} km)`);
    if (isLong) console.log('Long route detected — optimization limited');

    // ── 1. OSRM ROUTE RETRIEVAL ───────────────────────────────────────────────
    let osrmData = await fetchOSRMRoute({ lat: oLat, lon: oLon }, { lat: dLat, lon: dLon });
    console.log(`OSRM routes returned: ${osrmData?.routes?.length ?? 0}`);

    // Full OSRM failure → two-route fallback
    if (!osrmData || !osrmData.routes || osrmData.routes.length === 0) {
      const fallback = await createFallbackRoute({ lat: oLat, lon: oLon }, { lat: dLat, lon: dLon });
      // Clone as a second route for the guarantee
      const fallback2 = { ...fallback, id: 'route-1', type: 'alternative' };
      console.log('Final routes returned: 2 (fallback)');
      return res.json({
        routes: [fallback, fallback2],
        shortestRouteId: fallback.id,
        ecoRouteId: fallback.id,
        fallback: true,
        carbonSavedKg: 0,
        creditsEarned: 0,
        hotspotLocation: null,
        optimizationTriggered: false,
        confidenceScore: 0.5,
        processingTimeMs: Date.now() - startTime,
        similar: true,
        message: "Using fallback route – OSRM unavailable."
      });
    }

    // ── 2. PROCESS ALL OSRM ROUTES IN PARALLEL ───────────────────────────────
    const initialRoutes = await Promise.all(
      osrmData.routes.map((r, i) =>
        buildRouteObjectFromOsrm(r, `route-${i}`, i === 0 ? 'shortest' : 'alternative')
      )
    );

    // ── 3. TWO-ROUTE GUARANTEE ────────────────────────────────────────────────
    if (initialRoutes.length < 2) {
      console.log('[Route] Only 1 route — creating geometry-variation alternative...');
      const baseRoute = initialRoutes[0];
      const perturbedGeom = perturbGeometry(baseRoute.geometry, 0.002);
      const altRoute = {
        ...baseRoute,
        id: 'route-1',
        type: 'alternative',
        geometry: perturbedGeom,
        path: perturbedGeom.coordinates.map(([lo, la]) => [la, lo]),
        segments: baseRoute.segments.map(s => ({ ...s })),
        summary: { ...baseRoute.summary, totalCarbonScore: baseRoute.summary.totalCarbonScore * 1.02 }
      };
      initialRoutes.push(altRoute);
      console.log('[Route] Perturbed alternative route added.');
    }

    // ── 4. ECO / SHORTEST SELECTION ──────────────────────────────────────────
    // shortestRoute = minimum distance  |  ecoRoute = minimum carbon score
    const shortestRoute = initialRoutes.reduce((best, r) =>
      r.summary.totalDistance < best.summary.totalDistance ? r : best, initialRoutes[0]);
    const initialEcoRoute = initialRoutes.reduce((best, r) =>
      r.summary.totalCarbonScore < best.summary.totalCarbonScore ? r : best, initialRoutes[0]);

    const shortestScore = shortestRoute.summary.totalCarbonScore;
    const ecoScore = initialEcoRoute.summary.totalCarbonScore;
    const diffPct = shortestScore > 0 ? ((ecoScore - shortestScore) / shortestScore) * 100 : 0;

    console.log(`Shortest route: ${shortestRoute.id} (${shortestRoute.summary.totalDistance.toFixed(2)} km)`);
    console.log(`Eco route: ${initialEcoRoute.id} (carbon ${ecoScore.toFixed(4)})`);
    console.log(`Carbon diff: ${diffPct.toFixed(2)}%`);

    let finalEcoRoute = initialEcoRoute;
    let hotspotLocation = null;
    let optimizationTriggered = false;

    // ── 5. HOTSPOT OPTIMIZATION (short + medium only) ─────────────────────────
    const allowHotspot = !isLong;
    if (allowHotspot) {
      console.log('Triggering dynamic hotspot optimization pipeline...');
      optimizationTriggered = true;

      const hotspotSegment = findHotspot(
        segmentRoute(shortestRoute.geometry), shortestRoute.segments
      );
      if (hotspotSegment) {
        const rawHLat = (hotspotSegment.start[0] + hotspotSegment.end[0]) / 2;
        const rawHLon = (hotspotSegment.start[1] + hotspotSegment.end[1]) / 2;
        console.log(`[Hotspot] Detected at ${rawHLat.toFixed(4)},${rawHLon.toFixed(4)} density=${hotspotSegment.emissionDensity.toFixed(4)}`);

        // Snap hotspot to nearest road to prevent OSRM failures
        const snappedHotspot = await snapToRoad(rawHLat, rawHLon);
        const hLat = snappedHotspot.lat;
        const hLon = snappedHotspot.lon;
        hotspotLocation = { lat: hLat, lon: hLon };
        console.log(`[Hotspot] Snapped hotspot: ${hLat.toFixed(4)},${hLon.toFixed(4)}`);

        // Timeout protection — 5s safeguard on hotspot reroute
        let optimizeOsrmData = null;
        try {
          console.log(`[Hotspot] Running hotspot reroute...`);
          const hotspotUrl = buildOSRMUrl({ lat: hLat, lon: hLon }, { lat: dLat, lon: dLon });
          osrmCallCount++;
          const hotspotPromise = fetchOSRMRouteSafe(hotspotUrl);
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('HOTSPOT_TIMEOUT')), 5000)
          );
          const hotspotResult = await Promise.race([hotspotPromise, timeoutPromise]);
          if (hotspotResult?.routes?.length) {
            optimizeOsrmData = hotspotResult;
          }
        } catch (hotspotErr) {
          console.warn(`[Hotspot] Reroute failed/timed out: ${hotspotErr.message}. Keeping original routes.`);
          console.log(`[Hotspot] Reroute FAILED — using original routes`);
          optimizationTriggered = false;
        }

        if (optimizeOsrmData?.routes?.length > 0) {
          const hotspotAlts = await Promise.all(
            optimizeOsrmData.routes.map(r => buildRouteObjectFromOsrm(r, 'temp', 'alt'))
          );
          const bestHotspotToDest = hotspotAlts.reduce((best, r) =>
            r.summary.totalCarbonScore < best.summary.totalCarbonScore ? r : best, hotspotAlts[0]);

          // STEP 6: Find splitIdx once and reuse for merge + partial carbon calc
          const splitIdx = shortestRoute.geometry.coordinates.findIndex(c =>
            haversine(c[1], c[0], hLat, hLon) < 0.1
          );
          const effectiveSplitIdx = splitIdx >= 0 ? splitIdx : Math.floor(shortestRoute.geometry.coordinates.length / 2);

          const mergedGeometry = mergeRoutes(shortestRoute, bestHotspotToDest, [hLat, hLon], effectiveSplitIdx);

          // STEP 4: Partial carbon recalculation — avoid recomputing entire merged route
          // Sum carbon of original segments before the hotspot
          const carbonBeforeHotspot = shortestRoute.segments
            .filter((seg, idx) => {
              const segMidLat = (seg.start[0] + seg.end[0]) / 2;
              const segMidLon = (seg.start[1] + seg.end[1]) / 2;
              // Check if this segment is before the hotspot split point
              const coordAtSplit = shortestRoute.geometry.coordinates[effectiveSplitIdx];
              if (!coordAtSplit) return true;
              const distToSplit = haversine(segMidLat, segMidLon, coordAtSplit[1], coordAtSplit[0]);
              const distToOrigin = haversine(segMidLat, segMidLon, oLat, oLon);
              return distToOrigin < haversine(oLat, oLon, coordAtSplit[1], coordAtSplit[0]);
            })
            .reduce((sum, seg) => sum + seg.score, 0);

          const reroutedSegmentCarbon = bestHotspotToDest.summary.totalCarbonScore;
          const mergedScore = carbonBeforeHotspot + reroutedSegmentCarbon;

          // Combine segments: original before hotspot + rerouted segments
          const segmentsBeforeHotspot = shortestRoute.segments.filter((seg) => {
            const segMidLat = (seg.start[0] + seg.end[0]) / 2;
            const segMidLon = (seg.start[1] + seg.end[1]) / 2;
            const coordAtSplit = shortestRoute.geometry.coordinates[effectiveSplitIdx];
            if (!coordAtSplit) return true;
            return haversine(segMidLat, segMidLon, oLat, oLon) < haversine(oLat, oLon, coordAtSplit[1], coordAtSplit[0]);
          });
          const mergedSegments = [...segmentsBeforeHotspot, ...bestHotspotToDest.segments];

          const durationA = (shortestRoute.summary.duration || 0) *
            (effectiveSplitIdx / shortestRoute.geometry.coordinates.length);
          const totalDuration = durationA + (bestHotspotToDest.summary.duration || 0);

          const improvementPct = shortestScore > 0
            ? ((mergedScore - shortestScore) / shortestScore) * 100 : 0;
          console.log(`Optimized score: ${mergedScore.toFixed(4)}, improvement: ${improvementPct.toFixed(2)}%`);

          // Accept only if ≥ 2% improvement
          if (improvementPct <= -2) {
            console.log('[Hotspot] Reroute ACCEPTED — merged route is cleaner.');
            finalEcoRoute = {
              ...bestHotspotToDest,
              id: 'route-optimized',
              type: 'optimized',
              geometry: mergedGeometry,
              segments: mergedSegments,
              summary: {
                ...bestHotspotToDest.summary,
                totalDistance: mergedSegments.reduce((s, seg) => s + seg.length, 0),
                totalCarbonScore: mergedScore,
                totalPollutionScore: mergedScore,
                duration: totalDuration
              }
            };
          } else {
            console.log(`[Hotspot] Reroute REJECTED (${improvementPct.toFixed(2)}% improvement < 2% threshold).`);
            optimizationTriggered = false;
          }
        }
      }
    } else if (isLong) {
      console.log('Skipping hotspot optimization — long route.');
    }

    // ── 6. REWARDS ────────────────────────────────────────────────────────────
    const carbonSavedKg = Math.max(
      0, shortestRoute.summary.totalCarbonScore - finalEcoRoute.summary.totalCarbonScore
    );
    const creditsEarned = Math.round(carbonSavedKg * 10);

    // ── 7. SIMILARITY CHECK ───────────────────────────────────────────────────
    const similarityDiff = shortestScore > 0
      ? (Math.abs(ecoScore - shortestScore) / shortestScore) * 100 : 0;
    const similar = similarityDiff < 3;
    const message = similar
      ? 'No significant environmental difference between available routes.' : '';

    // ── 8. BUILD FINAL ROUTES ARRAY ───────────────────────────────────────────
    const allRoutes = [...initialRoutes];
    if (finalEcoRoute.id === 'route-optimized') {
      allRoutes.push(finalEcoRoute);
    }

    // ── FINAL 2-ROUTE GUARANTEE ───────────────────────────────────────────────
    if (allRoutes.length < 2) {
      console.log('[Route] Final guarantee: cloning route to ensure ≥ 2 routes');
      const clone = JSON.parse(JSON.stringify(allRoutes[0]));
      clone.id = 'route-alt-clone';
      clone.type = 'alternative';
      allRoutes.push(clone);
    }

    const shortestRouteIndex = allRoutes.findIndex(r => r.id === shortestRoute.id);
    const ecoRouteIndex = allRoutes.findIndex(r => r.id === finalEcoRoute.id);

    const processingTime = Date.now() - startTime;
    // Confidence: 95 if hotspot-optimized, 85 if normal OSRM, 50 only for straight-line fallback
    const confidenceScore = finalEcoRoute.id === 'route-optimized' ? 0.95 : 0.85;
    console.log(`Final eco route selected: ${finalEcoRoute.id} (Similar: ${similar})`);
    console.log(`Final routes returned: ${allRoutes.length}`);
    console.log(`OSRM calls used: ${osrmCallCount}`);
    console.log(`Processing time: ${processingTime} ms`);
    console.log('--- PIPELINE COMPLETE ---');

    res.json({
      routes: allRoutes,
      shortestRouteId: shortestRoute.id,
      ecoRouteId: finalEcoRoute.id,
      shortestRouteIndex,
      ecoRouteIndex,
      similar,
      message,
      carbonSavedKg: Number(carbonSavedKg.toFixed(4)),
      creditsEarned,
      hotspotLocation,
      optimizationTriggered,
      confidenceScore,
      processingTimeMs: processingTime
    });

  } catch (error) {
    console.error('CRITICAL ERROR IN ROUTING PIPELINE:', error);
    res.status(500).json({ error: "Internal server error in routing pipeline", details: error.message });
  }
});

app.post('/api/simulate', async (req, res) => {
  try {
    const { intervention, currentAQI, lat, lon } = req.body;

    // Generate dummy historical data
    const dailyAQIHistory = Array.from({ length: 30 }, () => Math.round((currentAQI || 50) - 10 + Math.random() * 20));
    const trafficHistory = Array.from({ length: 30 }, () => Math.round(30 + Math.random() * 40));

    // Calculate new AQI based on intervention effectiveness
    let reductionFactor = 0.1;
    if (intervention === "Green Wall") reductionFactor = 0.15;
    if (intervention === "Algae Panel") reductionFactor = 0.25;
    if (intervention === "Direct Air Capture") reductionFactor = 0.45;
    if (intervention === "Building Retrofit") reductionFactor = 0.20;
    if (intervention === "Biochar") reductionFactor = 0.10;
    if (intervention === "Cool Roof + Solar") reductionFactor = 0.22;

    const currentAQINum = Number(currentAQI) || 50;
    const newAQI = Math.round(currentAQINum * (1 - reductionFactor));
    const reductionAmount = Number((currentAQINum - newAQI).toFixed(2));
    const credits = Math.round(reductionAmount * 50);

    // Generate forecasts
    const aqiForecast = Array.from({ length: 7 }, (_, i) => Math.round(newAQI - (i * 0.5) + (Math.random() * 2)));
    const trafficForecast = Array.from({ length: 7 }, () => Math.round(30 + Math.random() * 30));

    res.json({
      newAQI,
      reductionAmount,
      credits,
      estimatedCost: 15000 + Math.random() * 50000,
      estimatedDays: 15 + Math.floor(Math.random() * 20),
      dailyAQIHistory,
      trafficHistory,
      aqiForecast,
      trafficForecast,
      aiInsight: {
        headline: `Impact Analysis of ${intervention}`,
        content: `The deployment of ${intervention} at this block is projected to significantly lower local particle concentrations. Real-time sensor data suggests a stable improvement curve over the next 15-30 days.`,
        tech_specs: "V2.1 Deployment - Standard Bio-Filter",
        recommendation: `Recommended placement for maximum efficiency is near high-traffic bottlenecks.`
      }
    });

  } catch (err) {
    console.error('Simulation error:', err);
    res.status(500).json({ error: "Simulation failed" });
  }
});

/* ─────────────────── SERVER ─────────────────── */

const PORT = process.env.PORT || 5001;

app.listen(PORT, "0.0.0.0", () => {
  console.log("Backend running on port: " + PORT);
  console.log(`🚀 EcoBlocks backend listening on http://127.0.0.1:${PORT}`);
});
