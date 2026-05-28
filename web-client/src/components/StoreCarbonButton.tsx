import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../auth/AuthContext';
import { carbonAPI } from '../api/carbon';
import type { RouteResponse } from '../api/routing';

interface StoreCarbonButtonProps {
  routeData: RouteResponse | null;
  onOpenAuth: (callback?: () => void) => void;
  onSuccess?: () => void;
}

export const StoreCarbonButton: React.FC<StoreCarbonButtonProps> = ({
  routeData,
  onOpenAuth,
  onSuccess
}) => {
  const { isAuthenticated } = useAuth();
  const [loading, setLoading] = useState(false);
  const [isStored, setIsStored] = useState(false);

  const handleStoreCarbon = async () => {
    // Check if user is authenticated
    if (!isAuthenticated) {
      // Show auth modal with callback to store carbon after login
      onOpenAuth(handleStoreCarbon);
      return;
    }

    // Check if route data exists
    if (!routeData) {
      toast.error('No route data available. Please generate a route first.');
      return;
    }

    setLoading(true);

    try {
      // Extract credits and savings from route data
      const creditsEarned = routeData.rewards?.creditsEarned || 0;
      const distance = routeData.routes?.[0]?.summary?.distanceKm || 0;

      console.log('Reward data:', { creditsEarned, distance, rewards: routeData.rewards });

      // We now validate based on absolute credits earned, not just "saved" kg
      if (creditsEarned <= 0) {
        toast.error('No credits available for this route.');
        setLoading(false);
        return;
      }

      // Optimize route data to avoid PayloadTooLarge error
      const selectedRoute = routeData.routes?.find(r => r.id === routeData.ecoRouteId) || routeData.routes?.[0];
      
      const optimizedRoute = {
        id: selectedRoute?.id || 'route-' + Date.now(),
        type: selectedRoute?.type || 'eco',
        summary: selectedRoute?.summary || { distanceKm: distance, carbon: creditsEarned },
        optimizationTriggered: routeData.optimizationTriggered || false
      };

      console.log('📦 Storing optimized route data:', optimizedRoute);

      // Store credits (passing creditsEarned as the primary 'carbonSaved' value for DB consistency)
      const response = await carbonAPI.storeCarbonCredits(
        optimizedRoute,
        creditsEarned,
        distance
      );

      if (response.success) {
        toast.success(
          `🌍 Credits stored to your account!`,
          { duration: 4 }
        );
        setIsStored(true);
        onSuccess?.();
      } else {
        toast.error(response.error || 'Failed to store credits');
      }
    } catch (error: any) {
      console.error('Store carbon error:', error);
      
      // Handle Duplicate (409) specifically
      if (error.error === 'This route has already been saved to your account.') {
        toast('Already stored!', { icon: '✅' });
        setIsStored(true); // Don't allow clicking again
        return;
      }

      if (error.error === 'No token provided. Please login first.') {
        toast.error('Session expired. Please login again.');
        onOpenAuth();
      } else {
        toast.error(error.error || 'Failed to store credits');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleStoreCarbon}
      disabled={loading || !routeData || isStored}
      style={{
        padding: '12px 24px',
        backgroundColor: isAuthenticated ? '#22c55e' : '#fbbf24',
        color: 'white',
        border: 'none',
        borderRadius: '8px',
        fontSize: '14px',
        fontWeight: '600',
        cursor: loading ? 'not-allowed' : 'pointer',
        opacity: loading || !routeData ? 0.6 : 1,
        transition: 'all 0.2s',
        display: 'flex',
        alignItems: 'center',
        gap: '8px'
      }}
      title={!routeData ? 'Generate a route first' : ''}
    >
      {loading ? '⏳' : isAuthenticated ? '💾' : '🔐'}
      {loading 
        ? 'Storing...' 
        : isStored
          ? 'Credits Stored'
          : isAuthenticated 
            ? 'Store Credits' 
            : 'Login to Store Credits'
      }
    </button>
  );
};
