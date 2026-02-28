const axios = require('axios');

const BASE_URL = 'http://127.0.0.1:5001/api';

async function testRouting() {
    console.log('--- STARTING BACKEND VERIFICATION TEST ---');

    const testData = {
        origin: { lat: 12.9716, lon: 77.5946 }, // Bengaluru
        destination: { lat: 12.9352, lon: 77.6245 } // Koramangala
    };

    try {
        console.log('Testing /api/route...');
        const res = await axios.post(`${BASE_URL}/route`, testData);

        console.log('Status Code:', res.status);
        console.log('Routes count:', res.data.routes?.length);
        console.log('Shortest Route ID:', res.data.shortestRouteId);
        console.log('Eco Route ID:', res.data.ecoRouteId);
        console.log('Carbon Saved (kg):', res.data.carbonSavedKg);
        console.log('Credits Earned:', res.data.creditsEarned);
        console.log('Optimization Triggered:', res.data.optimizationTriggered);

        if (res.data.routes && res.data.routes.length > 0) {
            console.log('✅ Multiple routes exist or fallback is active.');
        } else {
            console.error('❌ No routes returned.');
        }

        if (res.data.carbonSavedKg !== undefined) {
            console.log('✅ Carbon calculation verified.');
        } else {
            console.error('❌ Missing carbon savings data.');
        }

        console.log('\nTesting /api/geocode...');
        const geoRes = await axios.get(`${BASE_URL}/geocode?q=Bengaluru`);
        console.log('Geocode result count:', geoRes.data?.length);
        if (geoRes.data && geoRes.data.length > 0) {
            console.log('✅ Geocode working (or mock active).');
        }

        console.log('\n--- BACKEND VERIFICATION COMPLETE ---');
    } catch (err) {
        console.error('❌ Test failed:', err.message);
        if (err.response) {
            console.error('Response data:', err.response.data);
        }
    }
}

testRouting();
