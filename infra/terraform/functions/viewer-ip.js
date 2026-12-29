// CloudFront Function (viewer request) for pittman.dev/t/*, the Umami tracking paths (infra/analytics).
// Hands the visitor's address on as x-real-ip, which Umami reads (CLIENT_IP_HEADER in compose.yml) to
// work out the visitor's country and city, then discards. Without it Umami would only see CloudFront's
// address. Whatever the visitor sent as x-real-ip is replaced.
function handler(event) {
  var request = event.request
  request.headers['x-real-ip'] = { value: event.viewer.ip }
  return request
}
