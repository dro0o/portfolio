// CloudFront Function (viewer request) for pittman.dev/t/*, the Umami tracking paths (infra/analytics).
// Hands the visitor's address on as x-viewer-ip, which Umami reads (CLIENT_IP_HEADER in compose.yml) to
// work out the visitor's country and city, then discards. Without it Umami would only see CloudFront's
// address. Whatever the visitor sent as x-viewer-ip is replaced. (Not x-real-ip: CloudFront doesn't let
// functions set that one, and answers every request with a 502 if one tries.)
function handler(event) {
  var request = event.request
  request.headers['x-viewer-ip'] = { value: event.viewer.ip }
  return request
}
