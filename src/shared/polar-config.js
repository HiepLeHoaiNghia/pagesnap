/**
 * Polar.sh public Customer Portal configuration for PageSnap Pro.
 *
 * Replace `organizationId` and `checkoutUrl` with your live Polar.sh values
 * before publishing. Never place any private Polar access token in client code;
 * all Customer Portal license endpoints are public and authenticate solely with
 * the public organization ID and the user-entered license key.
 */

export const POLAR_CONFIG = {
  apiBaseUrl: 'https://api.polar.sh/v1/customer-portal/license-keys',
  organizationId: 'ff7676fe-8935-4c58-9bba-6f2f7f9db307',
  checkoutUrl: 'https://buy.polar.sh/polar_cl_I0LKiAzQ89Y1QOmZmFCYnaaIMm7VumtkEMSYf0CtckG',
  storageKey: 'pagesnap_pro_license_v1',
  offlineGraceMs: 7 * 24 * 60 * 60 * 1000,
  defaultLabel: 'PageSnap Chrome Extension'
};
