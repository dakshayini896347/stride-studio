import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase/client';

const StoreConfigContext = createContext(null);

const FALLBACK_CONFIG = {
  store_name: 'STRIDE STUDIO',
  tagline: 'Step in Style',
  support_email: null,
  support_phone: null,
  currency: 'INR',
  announcement_text: null,
  tax_configured: false,
  demo_tax_mode: false,
  shipping_configured: false,
  cod_enabled: false,
  razorpay_enabled: false,
  registered_state: null,
  shipping_rates: [],
};

export function StoreConfigProvider({ children }) {
  const [config, setConfig] = useState(FALLBACK_CONFIG);
  const [configLoaded, setConfigLoaded] = useState(false);

  const reloadConfig = useCallback(async () => {
    if (!supabase) {
      setConfigLoaded(true);
      return;
    }
    try {
      const { data, error } = await supabase.rpc('get_public_store_config');
      if (!error && data) {
        setConfig({ ...FALLBACK_CONFIG, ...data });
      }
    } catch {
      // Safe fallback when Phase 2 migration is not yet executed
    } finally {
      setConfigLoaded(true);
    }
  }, []);

  useEffect(() => {
    reloadConfig();
  }, [reloadConfig]);

  return (
    <StoreConfigContext.Provider value={{ config, configLoaded, reloadConfig }}>
      {children}
    </StoreConfigContext.Provider>
  );
}

export function useStoreConfig() {
  const ctx = useContext(StoreConfigContext);
  if (!ctx) throw new Error('useStoreConfig must be used within StoreConfigProvider');
  return ctx;
}
