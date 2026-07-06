export const environment = {
  production: true,
  apiUrl: '/api',                 // proxied by nginx — no hostname needed
  wsUrl: '',                      // resolved at runtime: see WebSocketService.connect()
  googleMapsKey: '',              // set via build arg: NG_APP_GMAPS_KEY=<key> ng build
};
