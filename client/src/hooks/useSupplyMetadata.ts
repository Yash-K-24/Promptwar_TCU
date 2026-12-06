import { useEffect, useState } from 'react';
import { apiClient } from '../services/apiClient';
import type { Facility, Medicine } from '../types/api';

/**
 * Shared hook to load facility and medicine catalogs once per scenario refresh,
 * avoiding duplicate metadata fetching logic across pages.
 */
export function useSupplyMetadata(refreshSignal: number) {
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);

  useEffect(() => {
    let active = true;
    void Promise.all([apiClient.getFacilities(), apiClient.getMedicines()])
      .then(([facRes, medRes]) => {
        if (!active) return;
        setFacilities(facRes.items);
        setMedicines(medRes.items);
      })
      .catch(() => {
        // Primary data hooks surface connectivity errors with retry controls
      });

    return () => {
      active = false;
    };
  }, [refreshSignal]);

  return { facilities, medicines };
}
