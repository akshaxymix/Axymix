const FEATURE_FORMATTERS = {
  max_vehicles: (v) => `${v === 'unlimited' ? 'Unlimited' : v} Vehicles`,
  max_drivers:  (v) => `${v === 'unlimited' ? 'Unlimited' : v} Drivers`,
  tracking:     (v) => `${v === 'real_time' ? 'Real-time' : capitalize(v)} Tracking`,
  reports:      (v) => `${capitalize(v)} Reports`,
  support:      (v) => `${v === '24/7' ? '24/7' : capitalize(v)} Support`,
  api_access:   (v) => v ? 'API Access' : null,
  dedicated_account_manager: (v) => v ? 'Dedicated Account Manager' : null,
};

const capitalize = (str) =>
  typeof str === 'string' ? str.charAt(0).toUpperCase() + str.slice(1) : String(str);

export const formatFeatures = (features) => {
  if (!features || typeof features !== 'object' || Array.isArray(features)) return [];
  return Object.entries(features)
    .map(([key, value]) => {
      const formatter = FEATURE_FORMATTERS[key];
      return formatter ? formatter(value) : null;
    })
    .filter(Boolean);
};
